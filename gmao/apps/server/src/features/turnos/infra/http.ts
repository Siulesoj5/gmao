import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { flag, isoDate, oneOf, optionalId, optionalInteger, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { leerTramos, type Tramo } from '../../calendario/domain/calendario.ts';
import { comprobarPersona } from '../../mejora/infra/http.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { sumarDias } from '../../preventivo/domain/vencimiento.ts';
import { leerSemanas, semanaDelTurno } from '../domain/jornada.ts';
import { jornadas } from './consultas.ts';
import { descansos, leerLlamadas } from './descansos.ts';
import { importarTurnos } from './importar.ts';

/** Los turnos, quién tiene cuál, los cambios de un día y las guardias. Se monta en /api/turnos. */
export const turnos = new Hono<AppEnv>();
turnos.route('/importar', importarTurnos);
turnos.route('/', descansos);

const hoy = () => new Date().toISOString().slice(0, 10);
type R = OpResponse<'getTurnos'>;

turnos.get('/', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const dia = hoy();
  const [ts, personas, cambios, guardias] = await db.batch<Record<string, unknown>>([
    db
      .prepare('SELECT id, nombre, semanas, pausa_min, festivos FROM turnos WHERE organizacion_id = ? ORDER BY nombre')
      .bind(org),
    db
      .prepare(
        `SELECT u.id, u.nombre, u.horas_semana, x.turno_id, x.desde, x.semana FROM usuarios u
         JOIN relaciones r ON r.usuario_id = u.id
         LEFT JOIN turno_personas x ON x.id = (SELECT y.id FROM turno_personas y WHERE y.organizacion_id = ?1
           AND y.usuario_id = u.id AND (y.hasta IS NULL OR y.hasta >= ?2) ORDER BY y.desde DESC LIMIT 1)
         WHERE u.activo = 1 AND u.tecnica = 0 AND r.organizacion_id = ?1 AND r.estado = 'activa'
           AND (r.hasta IS NULL OR r.hasta > datetime('now')) ORDER BY u.nombre LIMIT 2000`,
      )
      .bind(org, dia),
    db
      .prepare(
        `SELECT x.id, x.usuario_id, u.nombre AS persona, x.dia, x.tramos, x.nota FROM turno_cambios x
         JOIN usuarios u ON u.id = x.usuario_id WHERE x.organizacion_id = ? AND x.dia >= ? ORDER BY x.dia, u.nombre LIMIT 1000`,
      )
      .bind(org, dia),
    db
      .prepare(
        `SELECT x.id, x.usuario_id, u.nombre AS persona, x.desde, x.hasta, x.tipo FROM guardias x
         JOIN usuarios u ON u.id = x.usuario_id WHERE x.organizacion_id = ? AND x.hasta >= ?
         ORDER BY x.desde, u.nombre LIMIT 1000`,
      )
      .bind(org, dia),
  ]);
  const lista = (
    ts!.results as unknown as (Omit<R['turnos'][number], 'semanas' | 'festivos'> & {
      semanas: string;
      festivos: 0 | 1;
    })[]
  ).map((t) => ({ ...t, semanas: JSON.parse(t.semanas) as Tramo[][][], festivos: t.festivos === 1 }));
  type P = Omit<R['personas'][number], 'semana_ahora'>;
  return reply<'getTurnos'>(c, {
    turnos: lista,
    personas: (personas!.results as unknown as P[]).map((p) => {
      const t = lista.find((x) => x.id === p.turno_id);
      const desde = p.desde ?? dia;
      return {
        ...p,
        semana_ahora: t
          ? semanaDelTurno({ semanas: t.semanas, desde, semana: p.semana ?? 0 }, desde > dia ? desde : dia)
          : null,
      };
    }),
    cambios: (cambios!.results as unknown as (Omit<R['cambios'][number], 'tramos'> & { tramos: string })[]).map(
      (x) => ({
        ...x,
        tramos: JSON.parse(x.tramos) as Tramo[],
      }),
    ),
    guardias: guardias!.results as unknown as R['guardias'],
  });
});

/** Mis próximas dos semanas. Sin turno, cambios ni guardias no hay nada que enseñar. */
turnos.get('/mio', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const dia = hoy();
  const hasta = sumarDias(dia, 13);
  const p = (await db
    .prepare(
      `SELECT horas_semana, EXISTS (SELECT 1 FROM turno_personas WHERE usuario_id = ?1 AND organizacion_id = ?2
           AND (hasta IS NULL OR hasta >= ?3) AND desde <= ?4)
         OR EXISTS (SELECT 1 FROM turno_cambios WHERE usuario_id = ?1 AND organizacion_id = ?2 AND dia BETWEEN ?3 AND ?4)
         AS tiene FROM usuarios WHERE id = ?1`,
    )
    .bind(u.id, org, dia, hasta)
    .first<{ horas_semana: number; tiene: 0 | 1 }>())!;
  const { results: guardias } = await db
    .prepare(
      `SELECT id, desde, hasta, tipo FROM guardias WHERE usuario_id = ? AND organizacion_id = ? AND hasta >= ?
       ORDER BY desde LIMIT 50`,
    )
    // Las de la última semana también, para poder apuntar cuándo le llamaron.
    .bind(u.id, org, sumarDias(dia, -7))
    .all<Omit<OpResponse<'getTurnosMio'>['guardias'][number], 'llamadas'>>();
  const llamadas = guardias.length
    ? await leerLlamadas(
        db,
        'g.usuario_id = ? AND g.organizacion_id = ? AND g.hasta >= ?',
        u.id,
        org,
        sumarDias(dia, -7),
      )
    : [];
  const dias = p.tiene ? (await jornadas(db, org, [{ id: u.id, ...p }], dia, hasta)).get(u.id)! : [];
  return reply<'getTurnosMio'>(c, {
    dias,
    guardias: guardias.map((g) => ({ ...g, llamadas: llamadas.filter((l) => l.guardia_id === g.id) })),
  });
});

async function campos(c: Context<AppEnv>) {
  const b = await readOpBody<'postTurnos'>(c);
  return [
    text(b.nombre, 'el nombre', 80),
    JSON.stringify(leerSemanas(b.semanas)),
    optionalInteger(b.pausa_min, 'Descanso', 0, 240) ?? 0,
    flag(b.festivos, true),
  ];
}
const apuntar = (c: Context<AppEnv>, accion: string, objeto: string, detalle: string) =>
  auditar(c, { organizacion_id: orgDe(c.get('user')), accion, objeto, detalle });

turnos.post('/', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const f = await campos(c);
  const [r] = await c.env.DB.batch<{ id: number }>([
    c.env.DB.prepare(
      'INSERT INTO turnos (organizacion_id, nombre, semanas, pausa_min, festivos) VALUES (?, ?, ?, ?, ?) RETURNING id',
    ).bind(orgDe(c.get('user')), ...f),
    apuntar(c, 'turno.cambio', 'turnos', `Alta: ${f[0]}`),
  ]);
  return reply<'postTurnos'>(c, { id: r!.results[0]!.id }, 201);
});

const buscar = async (c: Context<AppEnv>, id: number): Promise<{ id: number; nombre: string; n: number }> =>
  (await c.env.DB.prepare(
    `SELECT id, nombre, json_array_length(semanas) AS n FROM turnos WHERE id = ? AND organizacion_id = ?`,
  )
    .bind(id, orgDe(c.get('user')))
    .first<{ id: number; nombre: string; n: number }>()) ?? fail(404, 'Ese turno no existe');

// ─── Quién tiene cuál ───

/** Desde ese día tiene este turno, o ninguno. Lo que tenía acaba el día de antes; lo que tuviera previsto se quita. */
turnos.put('/personas/:id', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const persona = param(c);
  const b = await readOpBody<'putTurnosPersonasById'>(c);
  await comprobarPersona(db, persona, org);
  const desde = isoDate(b.desde) ?? fail(400, 'Pon desde qué día');
  if (desde < hoy()) fail(400, 'Un turno se cambia desde hoy o más adelante');
  const id = optionalId(b.turno_id, 'Turno');
  const t = id === null ? null : await buscar(c, id);
  const semana = (optionalInteger(b.semana, 'Semana', 1, 12) ?? 1) - 1;
  if (t && semana >= t.n) fail(400, `Ese turno tiene ${t.n} ${t.n === 1 ? 'semana' : 'semanas'}`);
  await db.batch([
    db
      .prepare('DELETE FROM turno_personas WHERE organizacion_id = ? AND usuario_id = ? AND desde >= ?')
      .bind(org, persona, desde),
    db
      .prepare(
        `UPDATE turno_personas SET hasta = ? WHERE organizacion_id = ? AND usuario_id = ? AND (hasta IS NULL OR hasta >= ?)`,
      )
      .bind(sumarDias(desde, -1), org, persona, desde),
    ...(t
      ? [
          db
            .prepare(
              'INSERT INTO turno_personas (organizacion_id, turno_id, usuario_id, desde, semana) VALUES (?, ?, ?, ?, ?)',
            )
            .bind(org, t.id, persona, desde, semana),
        ]
      : []),
    ...sentenciasNotificar(db, {
      ...{ para: [persona], tipo: 'plan', salvo: c.get('user').id, enlace: '/cuenta' },
      texto: t ? `Desde el ${desde} tienes el turno «${t.nombre}»` : `Desde el ${desde} no tienes turno puesto`,
    }),
    apuntar(c, 'turno.persona', `usuario:${persona}`, `${t?.nombre ?? 'Sin turno'}, desde el ${desde}`),
  ]);
  return reply<'putTurnosPersonasById'>(c, { ok: true });
});

// ─── Cambios de un día ───

turnos.post('/cambios', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const b = await readOpBody<'postTurnosCambios'>(c);
  const persona = optionalId(b.usuario_id, 'Persona') ?? fail(400, 'Elige a quién');
  await comprobarPersona(db, persona, org);
  const dia = isoDate(b.dia) ?? fail(400, 'Pon el día');
  if (dia < hoy()) fail(400, 'Ese día ya ha pasado');
  const tramos = leerTramos(b.tramos, 'Ese día');
  const nota = optionalText(b.nota, 200);
  await db.batch([
    db
      .prepare(
        `INSERT INTO turno_cambios (organizacion_id, usuario_id, dia, tramos, nota, creado_por_id) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (organizacion_id, usuario_id, dia) DO UPDATE SET tramos = excluded.tramos, nota = excluded.nota,
           creado_por_id = excluded.creado_por_id, creado = datetime('now')`,
      )
      .bind(org, persona, dia, JSON.stringify(tramos), nota, u.id),
    ...sentenciasNotificar(db, {
      ...{ para: [persona], tipo: 'plan', salvo: u.id, enlace: '/cuenta' },
      texto: `El ${dia} ${tramos.length ? `trabajas de ${tramos.map((t) => `${t.de} a ${t.a}`).join(' y de ')}` : 'libras'}`,
    }),
    apuntar(c, 'turno.dia', `usuario:${persona}`, dia),
  ]);
  return reply<'postTurnosCambios'>(c, { ok: true }, 201);
});

// ─── Guardias ───

turnos.post('/guardias', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const b = await readOpBody<'postTurnosGuardias'>(c);
  const persona = optionalId(b.usuario_id, 'Persona') ?? fail(400, 'Elige quién');
  await comprobarPersona(db, persona, org);
  const desde = isoDate(b.desde) ?? fail(400, 'Pon el primer día');
  const hasta = isoDate(b.hasta) ?? fail(400, 'Pon el último día');
  if (hasta < desde) fail(400, 'El último día es anterior al primero');
  if (hasta < hoy()) fail(400, 'Esos días ya han pasado');
  const tipo = oneOf(b.tipo, ['presencia', 'localizable'] as const, 'Tipo de guardia');
  const libre = (tabla: 'guardias' | 'ausencias') =>
    `NOT EXISTS (SELECT 1 FROM ${tabla} WHERE organizacion_id = ? AND usuario_id = ? AND desde <= ? AND hasta >= ?)`;
  const datos = [org, persona, hasta, desde] as const;
  const x = (await db
    .prepare(`SELECT ${libre('guardias')} AS sin_guardia, ${libre('ausencias')} AS esta`)
    .bind(...datos, ...datos)
    .first<{ sin_guardia: 0 | 1; esta: 0 | 1 }>())!;
  if (!x.esta) fail(409, 'Esa persona no está alguno de esos días');
  if (!x.sin_guardia) fail(409, 'Ya tiene guardia alguno de esos días');
  await db.batch([
    exigir(db, libre('guardias'), ...datos),
    db
      .prepare(
        'INSERT INTO guardias (organizacion_id, usuario_id, desde, hasta, tipo, creado_por_id) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .bind(org, persona, desde, hasta, tipo, u.id),
    ...sentenciasNotificar(db, {
      ...{ para: [persona], tipo: 'plan', salvo: u.id, enlace: '/cuenta' },
      texto: `Tienes guardia del ${desde} al ${hasta}`,
    }),
    apuntar(c, 'guardia.alta', `usuario:${persona}`, `Del ${desde} al ${hasta}`),
  ]);
  return reply<'postTurnosGuardias'>(c, { ok: true }, 201);
});

/** Quita un cambio de un día o una guardia, y se lo dice a la persona. */
const quitar =
  (tabla: 'turno_cambios' | 'guardias', dicho: (dia: string) => string, accion: string) =>
  async (c: Context<AppEnv>) => {
    requirePermiso(c, 'ordenes.planificar');
    const db = c.env.DB;
    const org = orgDe(c.get('user'));
    const dia = tabla === 'guardias' ? 'desde' : 'dia';
    const x =
      (await db
        .prepare(`SELECT usuario_id, ${dia} AS dia FROM ${tabla} WHERE id = ? AND organizacion_id = ?`)
        .bind(param(c), org)
        .first<{ usuario_id: number; dia: string }>()) ?? fail(404, 'Eso ya no está');
    await db.batch([
      db.prepare(`DELETE FROM ${tabla} WHERE id = ? AND organizacion_id = ?`).bind(param(c), org),
      ...sentenciasNotificar(db, {
        ...{ para: [x.usuario_id], tipo: 'plan', salvo: c.get('user').id, enlace: '/cuenta' },
        texto: dicho(x.dia),
      }),
      apuntar(c, accion, `usuario:${x.usuario_id}`, x.dia),
    ]);
  };
const quitarCambio = quitar('turno_cambios', (d) => `El ${d} vuelves a tu turno de siempre`, 'turno.dia');
const quitarGuardia = quitar('guardias', (d) => `Ya no tienes la guardia que empezaba el ${d}`, 'guardia.baja');
turnos.delete('/cambios/:id', async (c) => {
  await quitarCambio(c);
  return reply<'deleteTurnosCambiosById'>(c, { ok: true });
});
turnos.delete('/guardias/:id', async (c) => {
  await quitarGuardia(c);
  return reply<'deleteTurnosGuardiasById'>(c, { ok: true });
});

// ─── Cambiar o quitar un turno ───

turnos.put('/:id', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const t = await buscar(c, param(c));
  const f = await campos(c);
  const cuantas = (JSON.parse(String(f[1])) as unknown[]).length;
  // Quien empezó en una semana que ya no está empieza en la primera.
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE turnos SET nombre = ?, semanas = ?, pausa_min = ?, festivos = ? WHERE id = ?').bind(
      ...f,
      t.id,
    ),
    c.env.DB.prepare('UPDATE turno_personas SET semana = 0 WHERE turno_id = ? AND semana >= ?').bind(t.id, cuantas),
    apuntar(c, 'turno.cambio', `turno:${t.id}`, `Cambio: ${String(f[0])}`),
  ]);
  return reply<'putTurnosById'>(c, { ok: true });
});

turnos.delete('/:id', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const t = await buscar(c, param(c));
  const libre =
    "NOT EXISTS (SELECT 1 FROM turno_personas WHERE turno_id = ? AND (hasta IS NULL OR hasta >= date('now')))";
  if (!(await db.prepare(`SELECT ${libre} AS si`).bind(t.id).first<number>('si')))
    fail(409, 'Alguien tiene ese turno: ponle otro antes');
  await db.batch([
    exigir(db, libre, t.id),
    db.prepare('DELETE FROM turno_personas WHERE turno_id = ?').bind(t.id),
    db.prepare('DELETE FROM turnos WHERE id = ?').bind(t.id),
    apuntar(c, 'turno.cambio', `turno:${t.id}`, `Baja: ${t.nombre}`),
  ]);
  return reply<'deleteTurnosById'>(c, { ok: true });
});
