import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { ApiException, fail } from '../../../shared/errors.ts';
import { flag, optionalText } from '../../../shared/http.ts';
import { leerFilas } from '../../importar/domain/filas.ts';
import { normalizar } from '../../maestros/domain/normalizar.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { leerDia, leerHoras, type TurnoConNombre } from '../domain/importar.ts';

/**
 * Traer los turnos de una hoja: una fila por persona y día, con sus horas. Con `validar` solo se comprueba. O entran
 * todas las filas o ninguna. Volver a cargar la misma hoja no hace nada; si un día ya tiene otras horas, se dice, y solo
 * se cambian si se pide. Se monta en /api/turnos/importar.
 */
export const importarTurnos = new Hono<AppEnv>();

type Resultado = OpResponse<'postTurnosImportar'>;
class ErrorReferencia extends ApiException {}

async function contexto(c: Context<AppEnv>, org: number, hoy: string) {
  const [ps, ts, cs] = await c.env.DB.batch<Record<string, unknown>>([
    c.env.DB.prepare(
      `SELECT u.id, u.nombre, u.email FROM usuarios u JOIN relaciones r ON r.usuario_id = u.id
       WHERE u.activo = 1 AND u.tecnica = 0 AND r.organizacion_id = ? AND r.estado = 'activa'
         AND (r.hasta IS NULL OR r.hasta > datetime('now')) LIMIT 5000`,
    ).bind(org),
    c.env.DB.prepare('SELECT nombre, semanas FROM turnos WHERE organizacion_id = ?').bind(org),
    c.env.DB.prepare(
      'SELECT usuario_id, dia, tramos, nota FROM turno_cambios WHERE organizacion_id = ? AND dia >= ? LIMIT 100000',
    ).bind(org, hoy),
  ]);
  return {
    personas: ps!.results as { id: number; nombre: string; email: string }[],
    turnos: (ts!.results as { nombre: string; semanas: string }[]).map((t): TurnoConNombre => ({
      nombre: t.nombre,
      semanas: JSON.parse(t.semanas) as TurnoConNombre['semanas'],
    })),
    puestos: new Map(
      (cs!.results as { usuario_id: number; dia: string; tramos: string; nota: string }[]).map((x) => [
        `${x.usuario_id}/${x.dia}`,
        x,
      ]),
    ),
  };
}

importarTurnos.post('/', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const b = await readOpBody<'postTurnosImportar'>(c);
  const filas = leerFilas(b.filas);
  const cambiar = flag(b.cambiar, false);
  const hoy = new Date().toISOString().slice(0, 10);
  const x = await contexto(c, org, hoy);

  const quien = (v: unknown) => {
    const t = typeof v === 'string' ? v.trim() : '';
    if (!t) fail(400, 'Falta la persona');
    const iguales = x.personas.filter(
      (p) => normalizar(p.nombre) === normalizar(t) || p.email.toLowerCase() === t.toLowerCase(),
    );
    if (iguales.length > 1)
      throw new ErrorReferencia(400, `Hay varias personas que se llaman «${t}»: escribe su correo`);
    return iguales[0] ?? fallo(`«${t}» no está entre las personas de aquí`);
  };
  const vistos = new Map<string, number>();
  const nuevas: { usuario_id: number; dia: string; tramos: string; nota: string }[] = [];
  const errores: Resultado['errores'] = [];
  let iguales = 0;
  let cambiadas = 0;
  for (const [i, f] of filas.entries()) {
    const fila = i + 2;
    try {
      const p = quien(f.persona);
      const dia = leerDia(f.dia);
      if (dia < hoy) fail(400, `El ${dia} ya ha pasado`);
      const tramos = JSON.stringify(leerHoras(f.horas, dia, x.turnos));
      const nota = optionalText(typeof f.nota === 'number' ? String(f.nota) : f.nota, 200);
      const k = `${p.id}/${dia}`;
      const antes = vistos.get(k);
      if (antes !== undefined) fail(409, `${p.nombre} ya tiene ese día en la fila ${antes}`);
      vistos.set(k, fila);
      const ya = x.puestos.get(k);
      if (ya?.tramos === tramos && ya.nota === nota) {
        iguales++;
        continue;
      }
      if (ya && !cambiar) fail(409, `${p.nombre} ya tiene otras horas puestas el ${dia}`);
      if (ya) cambiadas++;
      nuevas.push({ usuario_id: p.id, dia, tramos, nota });
    } catch (e) {
      if (!(e instanceof ApiException)) throw e;
      const tipo = e instanceof ErrorReferencia ? 'referencia' : e.status === 409 ? 'duplicado' : 'dato';
      errores.push({ fila, tipo, error: e.message });
    }
  }
  const puestas = !flag(b.validar, false) && !errores.length ? nuevas.length : 0;
  if (puestas) {
    const dias = nuevas.map((n) => n.dia).sort();
    const [desde, hasta] = [dias[0]!, dias.at(-1)!];
    await db.batch([
      db
        .prepare(
          `INSERT INTO turno_cambios (organizacion_id, usuario_id, dia, tramos, nota, creado_por_id)
           SELECT ?1, value ->> 'usuario_id', value ->> 'dia', value ->> 'tramos', value ->> 'nota', ?2 FROM json_each(?3)
           WHERE true
           ON CONFLICT (organizacion_id, usuario_id, dia) DO UPDATE SET tramos = excluded.tramos, nota = excluded.nota,
             creado_por_id = excluded.creado_por_id, creado = datetime('now')`,
        )
        .bind(org, u.id, JSON.stringify(nuevas)),
      ...sentenciasNotificar(db, {
        ...{ para: [...new Set(nuevas.map((n) => n.usuario_id))], tipo: 'plan', salvo: u.id, enlace: '/cuenta' },
        texto: `Ya están tus horas ${desde === hasta ? `del ${desde}` : `entre el ${desde} y el ${hasta}`}`,
      }),
      auditar(c, {
        ...{ organizacion_id: org, accion: 'turno.importado', objeto: 'turnos' },
        detalle: `${puestas} días, del ${desde} al ${hasta}`,
      }),
    ]);
  }
  return reply<'postTurnosImportar'>(c, {
    ...{ total: filas.length, nuevas: nuevas.length - cambiadas, cambiadas, iguales, puestas, errores },
  });
});

function fallo(mensaje: string): never {
  throw new ErrorReferencia(400, mensaje);
}
