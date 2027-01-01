import { sqlSinonimos } from '../../maestros/infra/fichas.ts';
import type { Context } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { ApiException, fail } from '../../../shared/errors.ts';
import { nowStamp, optionalNumber } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { normalizar } from '../../maestros/domain/normalizar.ts';
import { camposPlan } from '../../preventivo/domain/vencimiento.ts';
import { avisarPropuesta, conAprobacion, sentenciaProponerNuevos } from '../../preventivo/infra/versiones.ts';
import { leerDia } from '../../turnos/domain/importar.ts';
import { numeroCelda, type Opcion, siNo } from '../domain/filas.ts';
import { leerFrecuencia } from '../domain/frecuencia.ts';
import { filasDe, nombreArchivo, opcion, terminar, validarFilas } from './carga.ts';

type Maquina = { id: number; codigo: string; nombre: string; estado: string; horas_uso: number };

const COLUMNAS = [
  'activo_id',
  'titulo',
  'instrucciones',
  'especialidad',
  'frecuencia_tipo',
  'frecuencia_valor',
  'ultima_fecha',
  'ultimas_horas',
  'gama_id',
  'tipo_inspeccion',
  'proveedor_id',
  'cada_horas',
  'fija',
  'dia_mes',
  'antelacion_dias',
  'margen_dias',
  'origen',
  'evita',
  'coste_servicio',
] as const;

const vacia = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && !v.trim());
/** Una celda vacía es como si la columna no viniera: se queda lo de siempre. */
const si = <T>(v: unknown, leer: (v: unknown) => T): T | undefined => (vacia(v) ? undefined : leer(v));
const palabras = (v: unknown) => (typeof v === 'number' ? String(v) : v);

/**
 * Cargar planes de mantenimiento: una fila por plan. Cada uno se comprueba con las reglas de la ficha del plan. La
 * máquina, la gama, la especialidad, la inspección obligatoria y el proveedor tienen que existir ya. Un plan con el
 * mismo título en la misma máquina es un duplicado. Si los cambios de los planes se aprueban, entran parados y a la
 * espera, igual que hechos a mano (ADR 0173).
 */
export async function cargarPlanes(c: Context<AppEnv>) {
  requirePermiso(c, 'preventivo.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const b = await readOpBody<'postImportarPlanes'>(c);
  const { filas, correspondencia } = await filasDe(c, 'planes', b);
  const [maquinas, alias, gamas, especialidades, tipos, proveedores, existentes, aprobar] = await Promise.all([
    db
      .prepare(`SELECT a.id, a.codigo, a.nombre, a.estado, a.horas_uso FROM activos a WHERE ${filtroActivos(u)}`)
      .all<Maquina>(),
    db
      .prepare(
        `SELECT a.id, l.codigo, '' AS nombre FROM activo_alias l JOIN activos a ON a.id = l.activo_id
          WHERE ${filtroActivos(u)}`,
      )
      .all<Opcion>(),
    db.prepare('SELECT id, codigo, nombre FROM gamas WHERE activo = 1').all<Opcion>(),
    db
      .prepare(
        `SELECT codigo AS id, codigo, nombre, ${sqlSinonimos('especialidades', 'especialidades.codigo')} AS otros FROM especialidades WHERE activo = 1`,
      )
      .all<Opcion>(),
    db
      .prepare(
        `SELECT codigo AS id, codigo, nombre, ${sqlSinonimos('inspecciones', 'tipos_inspeccion.codigo')} AS otros FROM tipos_inspeccion WHERE activo = 1`,
      )
      .all<Opcion>(),
    db.prepare('SELECT id, codigo, nombre FROM proveedores WHERE activo = 1').all<Opcion>(),
    db
      .prepare(
        `SELECT p.activo_id, p.titulo FROM planes p JOIN activos a ON a.id = p.activo_id WHERE ${filtroActivos(u)}`,
      )
      .all<{ activo_id: number; titulo: string }>(),
    conAprobacion(db, org),
  ]);
  const porId = new Map(maquinas.results.map((m) => [m.id, m]));
  const nombradas = [...maquinas.results, ...alias.results];
  const clave = (activo: number, titulo: string) => `${String(activo)}/${titulo.toUpperCase()}`;
  const ocupados = new Set(existentes.results.map((p) => clave(p.activo_id, p.titulo)));
  const conCostes = tiene(u, 'costes.ver');
  const hoy = nowStamp().slice(0, 10);

  const leer = (f: Record<string, unknown>) => {
    const id = opcion(f.maquina, nombradas, 'máquina') ?? fail(400, 'Falta la máquina');
    const m = porId.get(Number(id))!;
    if (m.estado === 'baja') fail(400, `La máquina ${m.codigo} está de baja: no se le ponen planes`);
    const p = camposPlan({
      titulo: palabras(f.titulo),
      instrucciones: palabras(f.instrucciones) ?? '',
      ...leerFrecuencia(f.cada, f.unidad),
      ultima_fecha: si(f.ultima_fecha, leerDia),
      ultimas_horas: numeroCelda(f.ultimas_horas),
      cada_horas: numeroCelda(f.cada_horas),
      fija: si(f.fija, siNo),
      antelacion_dias: numeroCelda(f.antelacion_dias),
      margen_dias: numeroCelda(f.margen_dias),
      origen: si(f.origen, (v) => (typeof v === 'string' ? normalizar(v) : v)),
      evita: si(f.evita, palabras),
    });
    if (ocupados.has(clave(m.id, p.titulo)))
      throw new ApiException(409, `La máquina ${m.codigo} ya tiene un plan «${p.titulo}»`);
    const proveedor = opcion(f.proveedor, proveedores.results, 'proveedor');
    const coste = optionalNumber(numeroCelda(f.coste_servicio), 'Lo que cobra cada vez', 0, 10_000_000);
    if (coste !== null && !conCostes) fail(400, 'No puedes poner costes: deja vacío coste_servicio');
    if (coste !== null && !proveedor) fail(400, 'Con coste_servicio hay que decir el proveedor que lo hace');
    const ultima = p.ultima_fecha ?? hoy;
    return {
      codigo: `${m.codigo} · ${p.titulo}`,
      activo_id: m.id,
      titulo: p.titulo,
      instrucciones: p.instrucciones,
      especialidad: opcion(f.especialidad, especialidades.results, 'especialidad') ?? '',
      frecuencia_tipo: p.frecuencia_tipo,
      frecuencia_valor: p.frecuencia_valor,
      ultima_fecha: ultima,
      ultimas_horas: p.ultimas_horas ?? m.horas_uso,
      gama_id: opcion(f.gama, gamas.results, 'gama'),
      tipo_inspeccion: opcion(f.tipo_inspeccion, tipos.results, 'inspección obligatoria'),
      proveedor_id: proveedor,
      cada_horas: p.cada_horas ?? null,
      fija: p.fija ?? 0,
      dia_mes: Number(ultima.slice(8)),
      antelacion_dias: p.antelacion_dias ?? 0,
      margen_dias: p.margen_dias ?? 0,
      origen: p.origen ?? '',
      evita: p.evita ?? '',
      coste_servicio: coste,
    };
  };
  const { buenas, errores } = validarFilas(filas, leer, (p) => p.codigo, 'El plan');

  const lote = JSON.stringify(buenas.map(({ x }) => x));
  const ESTOS = `json_each(?) j JOIN planes p ON p.activo_id = j.value ->> 'activo_id' AND p.titulo = j.value ->> 'titulo'`;
  const r = await terminar(c, {
    tipo: 'planes',
    buscar: () =>
      db
        .prepare(`SELECT a.codigo || ' · ' || p.titulo AS codigo FROM ${ESTOS} JOIN activos a ON a.id = p.activo_id`)
        .bind(lote),
    validar: b.validar === true,
    archivo: nombreArchivo(b.archivo),
    total: filas.length,
    buenas: buenas.map(({ fila, x }) => ({ fila, codigo: x.codigo })),
    errores,
    correspondencia,
    sentencias: () => [
      // Nadie ha puesto uno de estos planes mientras se revisaba la hoja.
      exigir(db, `NOT EXISTS (SELECT 1 FROM ${ESTOS})`, lote),
      db
        .prepare(
          `INSERT INTO planes (${COLUMNAS.join(', ')}, activo, version)
           SELECT ${COLUMNAS.map((k) => `value ->> '${k}'`).join(', ')}, ${aprobar ? '0, 0' : '1, 1'} FROM json_each(?)`,
        )
        .bind(lote),
      db
        .prepare(
          `INSERT INTO plan_cambios (plan_id, que, detalle, usuario_id)
           SELECT p.id, 'creado', 'Desde una hoja de cálculo', ? FROM ${ESTOS}`,
        )
        .bind(u.id, lote),
      ...(aprobar
        ? [
            sentenciaProponerNuevos(
              db,
              `SELECT x.id FROM json_each(?) j JOIN planes x ON x.activo_id = j.value ->> 'activo_id'
                 AND x.titulo = j.value ->> 'titulo'`,
              u.id,
              lote,
            ),
            ...avisarPropuesta(
              db,
              org,
              u.id,
              buenas.length === 1 ? 'Un plan nuevo por aprobar' : `${String(buenas.length)} planes nuevos por aprobar`,
              '/preventivo',
            ),
          ]
        : []),
    ],
  });
  return reply<'postImportarPlanes'>(c, r);
}
