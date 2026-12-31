import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { ApiException, fail } from '../../../shared/errors.ts';
import { flag, nowStamp, optionalText, text } from '../../../shared/http.ts';
import { conTope } from '../../atencion/domain/politica.ts';
import { politicaDe } from '../../atencion/infra/http.ts';
import { vencimientosLaborales } from '../../atencion/infra/plazos.ts';
import { buscarOpcion, leerFilas, type Opcion, siNo } from '../../importar/domain/filas.ts';
import { normalizar } from '../../maestros/domain/normalizar.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { leerDia } from '../../turnos/domain/importar.ts';
import { modalidadPara } from '../domain/cierre.ts';
import { leerPrioridad } from '../domain/importar.ts';
import { type NuevaOrden, sentenciasCrearOrden } from './crear.ts';

/**
 * Traer avisos de avería de una hoja: una fila por aviso. Entran sin aprobar, como los que manda un operario. Con
 * `validar` solo se comprueba. O entran todas las filas o ninguna (ADR 0100). Se monta en /api/ordenes/importar.
 */
export const importarAvisos = new Hono<AppEnv>();

const MAXIMO = 100;
type Errores = OpResponse<'postOrdenesImportar'>['errores'];
class ErrorReferencia extends ApiException {}

const celda = (v: unknown) => (typeof v === 'number' ? String(v) : v);

importarAvisos.post('/', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const b = await readOpBody<'postOrdenesImportar'>(c);
  const filas = leerFilas(b.filas);
  if (filas.length > MAXIMO) fail(400, `Como mucho ${MAXIMO} avisos de una vez`);
  const [maquinas, abiertas] = await db.batch<Record<string, unknown>>([
    db.prepare(`SELECT a.id, a.codigo, a.nombre, a.estado, a.criticidad FROM activos a WHERE ${filtroActivos(u)}`),
    db.prepare(
      `SELECT o.id, o.activo_id, o.titulo FROM ordenes o JOIN activos a ON a.id = o.activo_id
       WHERE o.tipo = 'correctiva' AND o.estado NOT IN ('terminada', 'cerrada', 'cancelada') AND ${filtroActivos(u)}`,
    ),
  ]);
  const opciones = maquinas!.results as unknown as (Opcion & { id: number; estado: string; criticidad: string })[];
  const clave = (activo: number, titulo: string) => `${activo}/${normalizar(titulo)}`;
  const vistos = new Map(
    (abiertas!.results as { id: number; activo_id: number; titulo: string }[]).map((o) => [
      clave(o.activo_id, o.titulo),
      `en la orden ${o.id}`,
    ]),
  );
  const tope = (await politicaDe(db, org))?.tope_a ?? null;
  // La fecha es la de quien carga la hoja, que puede ir un día por delante de la del servidor (UTC).
  const manana = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

  const leer = (f: Record<string, unknown>): NuevaOrden => {
    const m = buscarOpcion(f.maquina, opciones, 'máquina');
    if (m.error) throw new ErrorReferencia(400, m.error);
    const maquina = opciones.find((x) => x.id === m.id) ?? fail(400, 'Falta la máquina');
    if (maquina.estado === 'baja') throw new ErrorReferencia(400, `La máquina ${maquina.codigo} está de baja`);
    const titulo = text(celda(f.que_pasa), 'qué pasa', 160);
    const detectada = f.desde ? leerDia(f.desde) : null;
    if (detectada && detectada > manana) fail(400, 'Desde cuándo: no puede ser más adelante');
    const parada = siNo(f.parada);
    const riesgo = siNo(f.peligro);
    const puesta = riesgo || parada ? 1 : (leerPrioridad(f.prioridad) ?? 3);
    const prioridad = conTope(puesta, maquina.criticidad === 'A' ? tope : null);
    return {
      ...{ activo_id: maquina.id, tipo: 'correctiva', estado: 'aviso', titulo, prioridad, riesgo, detectada },
      ...{ descripcion: optionalText(celda(f.detalles), 4000), solicitante_id: u.id, maquina_parada: parada },
      estado_observado: parada ? 'parada' : '',
      modalidad: modalidadPara('correctiva', undefined, prioridad),
      comentario: 'Traído de una hoja',
    };
  };
  const nuevas: NuevaOrden[] = [];
  const errores: Errores = [];
  for (const [i, f] of filas.entries()) {
    const fila = i + 2;
    try {
      const o = leer(f);
      const k = clave(o.activo_id, o.titulo);
      const donde = vistos.get(k);
      if (donde) fail(409, `Ese aviso ya está ${donde}`);
      vistos.set(k, `en la fila ${fila}`);
      nuevas.push(o);
    } catch (e) {
      if (!(e instanceof ApiException)) throw e;
      const tipo = e instanceof ErrorReferencia ? 'referencia' : e.status === 409 ? 'duplicado' : 'dato';
      errores.push({ fila, tipo, error: e.message });
    }
  }
  const puestas = !flag(b.validar, false) && !errores.length ? nuevas.length : 0;
  if (puestas) {
    // Los plazos dependen de la organización y no de la máquina: valen los mismos para todas las filas.
    const laborales = await vencimientosLaborales(db, nuevas[0]!.activo_id, nowStamp());
    const urgentes = nuevas.filter((o) => o.prioridad === 1).length;
    await db.batch([
      ...nuevas.flatMap((o) => sentenciasCrearOrden(db, o, laborales)),
      ...sentenciasNotificar(db, {
        ...{ para: 'ordenes.planificar', organizacion: org, salvo: u.id, enlace: '/ordenes?estado=aviso' },
        tipo: urgentes ? 'averia_urgente' : 'accion',
        texto: `Han entrado ${puestas === 1 ? '1 aviso' : `${puestas} avisos`} desde una hoja${urgentes ? `, ${urgentes === 1 ? '1 urgente' : `${urgentes} urgentes`}` : ''}`,
      }),
      auditar(c, {
        ...{ organizacion_id: org, accion: 'ordenes.importar', modulo: 'ordenes', objeto: 'ordenes' },
        detalle: `${puestas} avisos`,
      }),
    ]);
  }
  return reply<'postOrdenesImportar'>(c, { total: filas.length, nuevas: nuevas.length, puestas, errores });
});
