import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { isoDate, optionalId, optionalNumber, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { leerTramos } from '../../calendario/domain/calendario.ts';
import { sumarDias } from '../../preventivo/domain/vencimiento.ts';
import { DE_LA_LEY, pegas, type Reglas } from '../domain/descansos.ts';
import { jornadas } from './consultas.ts';

/** Descansos entre turnos y veces que se llama a quien está de guardia. Cuelga de /api/turnos. */
export const descansos = new Hono<AppEnv>();

const hoy = () => new Date().toISOString().slice(0, 10);
type R = OpResponse<'getTurnosDescansos'>;

const leerReglas = async (db: D1Database, org: number): Promise<Reglas> =>
  (await db
    .prepare(
      'SELECT descanso_h, dia_h, semana_h, descanso_semana_h, fuente FROM jornada_reglas WHERE organizacion_id = ?',
    )
    .bind(org)
    .first<Reglas>()) ?? DE_LA_LEY;

/** Las llamadas de las guardias que cumplen una condición sobre `g` y `x` (SQL fijo), las últimas primero. */
export const leerLlamadas = async (db: D1Database, cond: string, ...datos: (string | number)[]) =>
  (
    await db
      .prepare(
        `SELECT x.id, x.guardia_id, g.usuario_id, u.nombre AS persona, x.dia, x.de, x.a, x.motivo, x.orden_id
         FROM guardias g JOIN guardia_llamadas x ON x.guardia_id = g.id JOIN usuarios u ON u.id = g.usuario_id
         WHERE ${cond} ORDER BY x.dia DESC, x.de DESC LIMIT 1000`,
      )
      .bind(...datos)
      .all<R['llamadas'][number]>()
  ).results;

/** Lo que no cumple en esta semana y las tres siguientes. */
descansos.get('/descansos', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const lunes = sumarDias(hoy(), -((new Date(hoy()).getUTCDay() + 6) % 7));
  const [reglas, { results: personas }, llamadas] = await Promise.all([
    leerReglas(db, org),
    db
      .prepare(
        `SELECT u.id, u.nombre, u.horas_semana FROM usuarios u JOIN relaciones r ON r.usuario_id = u.id
         WHERE u.activo = 1 AND u.tecnica = 0 AND r.organizacion_id = ?1 AND r.estado = 'activa'
           AND (r.hasta IS NULL OR r.hasta > datetime('now')) AND (
             EXISTS (SELECT 1 FROM turno_personas x WHERE x.usuario_id = u.id AND x.organizacion_id = ?1
               AND (x.hasta IS NULL OR x.hasta >= ?2))
             OR EXISTS (SELECT 1 FROM turno_cambios x WHERE x.usuario_id = u.id AND x.organizacion_id = ?1 AND x.dia >= ?2)
             OR EXISTS (SELECT 1 FROM guardias x WHERE x.usuario_id = u.id AND x.organizacion_id = ?1 AND x.hasta >= ?2))
         ORDER BY u.nombre LIMIT 1000`,
      )
      .bind(org, lunes)
      .all<{ id: number; nombre: string; horas_semana: number }>(),
    leerLlamadas(db, 'g.organizacion_id = ? AND x.dia >= ?', org, sumarDias(hoy(), -60)),
  ]);
  // Una semana más por cada lado: para saber cuánto se descansa antes de la primera y después de la última.
  const dias = await jornadas(db, org, personas, sumarDias(lunes, -7), sumarDias(lunes, 34));
  const hasta = sumarDias(lunes, 28);
  const avisos = personas.flatMap((p) =>
    pegas(
      dias.get(p.id)!,
      llamadas.filter((l) => l.usuario_id === p.id),
      reglas,
    )
      .filter((x) => x.dia >= lunes && x.dia < hasta)
      .map((x) => ({ persona_id: p.id, persona: p.nombre, ...x })),
  );
  return reply<'getTurnosDescansos'>(c, {
    reglas,
    avisos: avisos.sort((x, y) => x.dia.localeCompare(y.dia)).slice(0, 500),
    llamadas,
  });
});

descansos.put('/reglas', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const org = orgDe(c.get('user'));
  const b = await readOpBody<'putTurnosReglas'>(c);
  const horas = (v: unknown, que: string, min: number, max: number) =>
    optionalNumber(v, que, min, max) ?? fail(400, `Falta: ${que.toLowerCase()}`);
  const f = [
    horas(b.descanso_h, 'Descanso entre turnos', 0, 24),
    horas(b.dia_h, 'Horas al día', 1, 24),
    horas(b.semana_h, 'Horas a la semana', 1, 168),
    horas(b.descanso_semana_h, 'Descanso a la semana', 0, 72),
    text(b.fuente, 'de dónde sale', 200),
  ];
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO jornada_reglas (organizacion_id, descanso_h, dia_h, semana_h, descanso_semana_h, fuente)
       VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (organizacion_id) DO UPDATE SET descanso_h = excluded.descanso_h,
         dia_h = excluded.dia_h, semana_h = excluded.semana_h, descanso_semana_h = excluded.descanso_semana_h,
         fuente = excluded.fuente`,
    ).bind(org, ...f),
    auditar(c, {
      ...{ organizacion_id: org, accion: 'turno.reglas', objeto: 'turnos' },
      detalle: `${f[0]} h entre turnos, ${f[1]} al día, ${f[2]} a la semana, ${f[3]} de descanso semanal. ${f[4]}`,
    }),
  ]);
  return reply<'putTurnosReglas'>(c, { ok: true });
});

type Guardia = { id: number; usuario_id: number; desde: string; hasta: string };
/** Lo apunta quien estaba de guardia o quien planifica. */
function permitido(c: Context<AppEnv>, de: number | undefined) {
  if (de === undefined || (de !== c.get('user').id && !tiene(c.get('user'), 'ordenes.planificar')))
    fail(404, 'Esa guardia no existe');
}

descansos.post('/guardias/:id/llamadas', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const g = await db
    .prepare('SELECT id, usuario_id, desde, hasta FROM guardias WHERE id = ? AND organizacion_id = ?')
    .bind(param(c), org)
    .first<Guardia>();
  permitido(c, g?.usuario_id);
  const b = await readOpBody<'postTurnosGuardiasByIdLlamadas'>(c);
  const dia = isoDate(b.dia) ?? fail(400, 'Pon el día');
  // La última noche de guardia acaba al día siguiente.
  if (dia < g!.desde || dia > sumarDias(g!.hasta, 1)) fail(400, 'Ese día no estaba de guardia');
  if (dia > hoy()) fail(400, 'Ese día todavía no ha llegado');
  const [t] = leerTramos([{ de: b.de, a: b.a }], 'La llamada');
  const motivo = text(b.motivo, 'para qué fue', 300);
  const orden = optionalId(b.orden_id, 'Orden');
  if (
    orden !== null &&
    !(await db
      .prepare(`SELECT 1 FROM ordenes o JOIN activos a ON a.id = o.activo_id WHERE o.id = ? AND ${filtroActivos(u)}`)
      .bind(orden)
      .first())
  )
    fail(400, 'Esa orden no existe');
  // Dos llamadas de la misma guardia no se pueden pisar, tampoco las que pasan de medianoche.
  const fin = `CASE WHEN a > de THEN dia ELSE date(dia, '+1 day') END || a`;
  const acaba = `${t!.a > t!.de ? dia : sumarDias(dia, 1)}${t!.a}`;
  const libre = `NOT EXISTS (SELECT 1 FROM guardia_llamadas WHERE guardia_id = ? AND dia || de < ? AND ${fin} > ?)`;
  const datos = [g!.id, acaba, `${dia}${t!.de}`] as const;
  if (
    !(await db
      .prepare(`SELECT ${libre} AS si`)
      .bind(...datos)
      .first<number>('si'))
  )
    fail(409, 'A esas horas ya hay una llamada apuntada');
  await db.batch([
    exigir(db, libre, ...datos),
    db
      .prepare(
        'INSERT INTO guardia_llamadas (guardia_id, dia, de, a, motivo, orden_id, apuntado_por) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(g!.id, dia, t!.de, t!.a, motivo, orden, u.id),
    auditar(c, {
      ...{ organizacion_id: org, accion: 'guardia.llamada', objeto: `usuario:${g!.usuario_id}` },
      detalle: `${dia}, de ${t!.de} a ${t!.a}`,
    }),
  ]);
  return reply<'postTurnosGuardiasByIdLlamadas'>(c, { ok: true }, 201);
});

descansos.delete('/llamadas/:id', async (c) => {
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const [x] = await leerLlamadas(db, 'x.id = ? AND g.organizacion_id = ?', param(c), org);
  permitido(c, x?.usuario_id);
  await db.batch([
    db.prepare('DELETE FROM guardia_llamadas WHERE id = ?').bind(x!.id),
    auditar(c, {
      ...{ organizacion_id: org, accion: 'guardia.llamada', objeto: `usuario:${x!.usuario_id}` },
      detalle: `Quitada la del ${x!.dia}, de ${x!.de} a ${x!.a}`,
    }),
  ]);
  return reply<'deleteTurnosLlamadasById'>(c, { ok: true });
});
