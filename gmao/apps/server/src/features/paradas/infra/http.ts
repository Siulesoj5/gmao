import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, filtroActivos, orgDe } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import {
  flag,
  isoDate,
  nowStamp,
  oneOf,
  optionalId,
  optionalNumber,
  optionalText,
  param,
  text,
} from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { comprobarPersona } from '../../mejora/infra/http.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { buscarParada, type Fila, leerFicha, leerRed, programa } from './consultas.ts';
import { trabajos } from './trabajos.ts';

/**
 * Paradas programadas: qué máquinas paran, qué se hace en cada fase, qué va antes de qué y si se cumple lo acordado
 * (ADR 0090). Se monta en /api/paradas.
 */
export const paradas = new Hono<AppEnv>();
paradas.use('*', conPermiso('ordenes.planificar'));
paradas.route('/', trabajos);

const ultima = '(SELECT MAX(id) FROM paradas)';
export const apuntar = (c: Context<AppEnv>, id: number | null, detalle: string, motivo = '') =>
  auditar(c, {
    ...{ organizacion_id: orgDe(c.get('user')), accion: 'parada.cambio', detalle, motivo },
    objeto: id === null ? 'paradas' : `paradas:${id}`,
  });

paradas.get('/', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT x.id, x.nombre, x.desde, x.hasta, x.estado, r.nombre AS responsable,
       (SELECT group_concat(a.codigo, ', ') FROM parada_activos y JOIN activos a ON a.id = y.activo_id
         WHERE y.parada_id = x.id) AS maquinas,
       (SELECT COUNT(*) FROM parada_trabajos t WHERE t.parada_id = x.id) AS trabajos,
       (SELECT COUNT(*) FROM parada_trabajos t LEFT JOIN ordenes o ON o.id = t.orden_id WHERE t.parada_id = x.id
         AND (o.estado IN ('terminada', 'cerrada') OR (t.orden_id IS NULL AND t.hecho IS NOT NULL))) AS hechos
     FROM paradas x LEFT JOIN usuarios r ON r.id = x.responsable_id WHERE x.organizacion_id = ?
     ORDER BY x.estado IN ('propuesta', 'acordada') DESC, x.desde DESC LIMIT 300`,
  )
    .bind(orgDe(c.get('user')))
    .all<OpResponse<'getParadas'>[number]>();
  return reply<'getParadas'>(c, results);
});

async function leer(c: Context<AppEnv>) {
  const b = await readOpBody<'postParadas'>(c);
  const db = c.env.DB;
  const u = c.get('user');
  const desde = isoDate(b.desde) ?? fail(400, 'Pon cuándo empieza');
  const hasta = isoDate(b.hasta) ?? fail(400, 'Pon cuándo acaba');
  if (hasta < desde) fail(400, 'No puede acabar antes de empezar');
  if (Date.parse(hasta) - Date.parse(desde) > 366 * 86_400_000) fail(400, 'Una parada dura como mucho un año');
  const hora = String(b.hora ?? '08:00');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) fail(400, 'La hora de empezar no es válida');
  const responsable = optionalId(b.responsable_id, 'Responsable');
  await comprobarPersona(db, responsable, orgDe(u));
  const activos = Array.isArray(b.activos) ? [...new Set(b.activos.map(Number))] : [];
  if (!activos.length) fail(400, 'Elige al menos una máquina');
  if (activos.length > 100 || activos.some((n) => !Number.isInteger(n))) fail(400, 'Máquinas no válidas');
  const { results } = await db
    .prepare(
      `SELECT a.id FROM activos a WHERE a.id IN (SELECT value FROM json_each(?)) AND a.estado <> 'baja'
       AND ${filtroActivos(u)}`,
    )
    .bind(JSON.stringify(activos))
    .all();
  if (results.length !== activos.length) fail(400, 'Alguna máquina no existe o está de baja');
  const horas = optionalNumber(b.horas_dia, 'Horas al día', 0.5, 24) ?? 8;
  return {
    ...{ b, desde, hasta, activos: JSON.stringify(activos), nombre: text(b.nombre, 'el nombre', 160) },
    campos: [
      ...[text(b.nombre, 'el nombre', 160), optionalText(b.objetivo, 1000), optionalText(b.contingencia, 2000)],
      ...[responsable, desde, hasta, hora, horas, flag(b.fines_de_semana, false)],
    ],
  };
}
const ponerActivos = (db: D1Database, de: string, activos: string) =>
  db.prepare(`INSERT INTO parada_activos (parada_id, activo_id) SELECT ${de}, value FROM json_each(?)`).bind(activos);

/** La parada acordada sale en el plan semanal como ventana de cada una de sus máquinas. */
const ponerVentanas = (db: D1Database, id: number) => [
  db.prepare('DELETE FROM ventanas_parada WHERE parada_id = ?').bind(id),
  db
    .prepare(
      `INSERT INTO ventanas_parada (activo_id, desde, hasta, motivo, organizacion_id, parada_id)
       SELECT y.activo_id, x.desde, x.hasta, x.nombre, x.organizacion_id, x.id
       FROM paradas x JOIN parada_activos y ON y.parada_id = x.id WHERE x.id = ? AND x.estado = 'acordada'`,
    )
    .bind(id),
];

paradas.post('/', async (c) => {
  const x = await leer(c);
  const db = c.env.DB;
  const u = c.get('user');
  const copiar = optionalId(x.b.copiar_de, 'De qué parada se copia');
  if (
    copiar !== null &&
    !(await db.prepare('SELECT 1 FROM paradas WHERE id = ? AND organizacion_id = ?').bind(copiar, orgDe(u)).first())
  )
    fail(400, 'La parada que quieres copiar no existe');
  const [r] = await db.batch<{ id: number }>([
    db
      .prepare(
        `INSERT INTO paradas (nombre, objetivo, contingencia, responsable_id, desde, hasta, hora, horas_dia,
           fines_de_semana, organizacion_id, creado_por_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      )
      .bind(...x.campos, orgDe(u), u.id),
    ponerActivos(db, ultima, x.activos),
    apuntar(c, null, `Alta: ${x.nombre}`),
  ]);
  const id = r!.results[0]!.id;
  if (copiar !== null) await copiarTrabajos(db, copiar, id);
  return reply<'postParadas'>(c, { id }, 201);
});

/** Se copian los trabajos y lo que va antes de cada uno. No las órdenes, ni lo hecho. */
async function copiarTrabajos(db: D1Database, de: number, a: number): Promise<void> {
  // Se insertan en el mismo orden: el número de orden de cada uno empareja el viejo con el nuevo.
  const numerados = (cual: string) =>
    `SELECT id, ROW_NUMBER() OVER (ORDER BY id) AS n FROM parada_trabajos WHERE parada_id = ${cual}`;
  await db.batch([
    db
      .prepare(
        `INSERT INTO parada_trabajos (parada_id, fase, nombre, horas, optimista, pesimista, no_antes)
         SELECT ?, fase, nombre, horas, optimista, pesimista, no_antes FROM parada_trabajos WHERE parada_id = ?
         ORDER BY id`,
      )
      .bind(a, de),
    db
      .prepare(
        `WITH v AS (${numerados('?1')}), w AS (${numerados('?2')})
         INSERT INTO parada_dependencias (antes_id, despues_id, tipo, desfase, obligatoria)
         SELECT wa.id, wd.id, d.tipo, d.desfase, d.obligatoria FROM parada_dependencias d
         JOIN v va ON va.id = d.antes_id JOIN w wa ON wa.n = va.n
         JOIN v vd ON vd.id = d.despues_id JOIN w wd ON wd.n = vd.n`,
      )
      .bind(de, a),
  ]);
}

paradas.get('/:id', async (c) => reply<'getParadasById'>(c, await leerFicha(c)));

const abierta = (p: Fila) => {
  if (p.estado === 'terminada' || p.estado === 'cancelada') fail(409, 'La parada ya está acabada');
};

paradas.put('/:id', async (c) => {
  const p = await buscarParada(c);
  abierta(p);
  const x = await leer(c);
  const db = c.env.DB;
  const mueve = p.estado === 'acordada' && (x.desde !== p.desde || x.hasta !== p.hasta);
  const motivo = optionalText(x.b.motivo, 300);
  if (mueve && !motivo) fail(400, 'Estas fechas ya estaban acordadas: di por qué cambian');
  const fuera = await db
    .prepare(
      `SELECT o.id FROM parada_trabajos t JOIN ordenes o ON o.id = t.orden_id
       WHERE t.parada_id = ? AND o.activo_id NOT IN (SELECT value FROM json_each(?)) LIMIT 1`,
    )
    .bind(p.id, x.activos)
    .first<{ id: number }>();
  if (fuera) fail(409, `La orden ${fuera.id} es de una máquina que quieres quitar: quita antes ese trabajo`);
  await db.batch([
    exigir(db, '(SELECT estado FROM paradas WHERE id = ?) = ?', p.id, p.estado),
    db
      .prepare(
        `UPDATE paradas SET nombre = ?, objetivo = ?, contingencia = ?, responsable_id = ?, desde = ?, hasta = ?,
           hora = ?, horas_dia = ?, fines_de_semana = ? WHERE id = ?`,
      )
      .bind(...x.campos, p.id),
    db.prepare('DELETE FROM parada_activos WHERE parada_id = ?').bind(p.id),
    ponerActivos(db, String(p.id), x.activos),
    ...ponerVentanas(db, p.id),
    apuntar(c, p.id, mueve ? `Del ${p.desde}/${p.hasta} al ${x.desde}/${x.hasta}` : x.nombre, motivo),
  ]);
  return reply<'putParadasById'>(c, { ok: true });
});

/** Guarda cuándo toca cada trabajo ahora mismo. */
async function guardarBase(c: Context<AppEnv>, p: Fila, motivo: string): Promise<D1PreparedStatement[]> {
  const db = c.env.DB;
  const { trabajos: ts, deps } = await leerRed(db, p.id);
  if (!ts.length) fail(409, 'La parada no tiene trabajos todavía');
  const filas = programa(p, ts, deps).trabajos.map((t) => ({
    ...{ id: t.id, nombre: t.nombre, inicio: t.desde, fin: t.hasta, horas: t.fin - t.inicio },
  }));
  return [
    db
      .prepare('INSERT INTO parada_bases (parada_id, motivo, creado_por_id) VALUES (?, ?, ?)')
      .bind(p.id, motivo, c.get('user').id),
    db
      .prepare(
        `INSERT INTO parada_base_trabajos (base_id, trabajo_id, nombre, inicio, fin, horas)
         SELECT (SELECT MAX(id) FROM parada_bases), value ->> 'id', value ->> 'nombre', value ->> 'inicio',
           value ->> 'fin', value ->> 'horas' FROM json_each(?)`,
      )
      .bind(JSON.stringify(filas)),
  ];
}

paradas.post('/:id/bases', async (c) => {
  const p = await buscarParada(c);
  if (p.estado !== 'acordada') fail(409, 'Se guardan fechas nuevas en una parada acordada');
  const motivo = text((await readOpBody<'postParadasByIdBases'>(c)).motivo, 'por qué cambia el plan', 300);
  await c.env.DB.batch([...(await guardarBase(c, p, motivo)), apuntar(c, p.id, 'Fechas nuevas', motivo)]);
  return reply<'postParadasByIdBases'>(c, { ok: true }, 201);
});

paradas.post('/:id/estado', async (c) => {
  const p = await buscarParada(c);
  abierta(p);
  const db = c.env.DB;
  const u = c.get('user');
  const b = await readOpBody<'postParadasByIdEstado'>(c);
  const estado = oneOf(b.estado, ['acordada', 'propuesta', 'terminada', 'cancelada'] as const, 'Estado');
  if (estado === p.estado) fail(409, 'Ya está así');
  const nota = optionalText(b.nota, 1000);
  const stmts: D1PreparedStatement[] = [exigir(db, '(SELECT estado FROM paradas WHERE id = ?) = ?', p.id, p.estado)];
  if (estado === 'acordada') {
    if (!nota) fail(400, 'Di con quién se ha acordado');
    stmts.push(
      ...(await guardarBase(c, p, 'Al acordarla')),
      db
        .prepare(
          "UPDATE paradas SET estado = 'acordada', acordada_con = ?, acordada = ?, acordada_por_id = ? WHERE id = ?",
        )
        .bind(nota.slice(0, 200), nowStamp(), u.id, p.id),
      ...(p.responsable_id === null
        ? []
        : sentenciasNotificar(db, {
            ...{ para: [p.responsable_id], organizacion: orgDe(u), tipo: 'plan', salvo: u.id },
            ...{ texto: `Parada acordada del ${p.desde} al ${p.hasta}: «${p.nombre}»`, enlace: `/paradas/${p.id}` },
          })),
    );
  } else if (estado === 'terminada') {
    if (p.estado !== 'acordada') fail(409, 'Solo se termina una parada acordada');
    const desde = isoDate(b.real_desde) ?? fail(400, 'Pon qué día empezó de verdad');
    const hasta = isoDate(b.real_hasta) ?? fail(400, 'Pon qué día acabó de verdad');
    if (hasta < desde) fail(400, 'No puede acabar antes de empezar');
    const { trabajos: ts } = await leerRed(db, p.id);
    if (ts.some((t) => !t.real_fin) && !nota) fail(400, 'Quedan trabajos sin hacer: explica qué se hace con ellos');
    stmts.push(
      db
        .prepare("UPDATE paradas SET estado = 'terminada', real_desde = ?, real_hasta = ?, conclusion = ? WHERE id = ?")
        .bind(desde, hasta, nota, p.id),
    );
  } else {
    if (!nota) fail(400, 'Explica por qué');
    stmts.push(db.prepare('UPDATE paradas SET estado = ? WHERE id = ?').bind(estado, p.id));
  }
  await db.batch([...stmts, ...ponerVentanas(db, p.id), apuntar(c, p.id, `De ${p.estado} a ${estado}`, nota)]);
  return reply<'postParadasByIdEstado'>(c, { ok: true });
});

/** Pone en cada orden sin empezar el día que le toca en la parada. */
paradas.post('/:id/programar', async (c) => {
  const p = await buscarParada(c);
  if (p.estado !== 'acordada') fail(409, 'Primero hay que acordar la parada');
  const db = c.env.DB;
  const { trabajos: ts, deps } = await leerRed(db, p.id);
  const dias = programa(p, ts, deps)
    .trabajos.filter((t) => t.orden_id !== null && ['pendiente', 'asignada'].includes(t.orden_estado ?? ''))
    .map((t) => ({ id: t.orden_id, dia: t.desde.slice(0, 10) }));
  await db.batch([
    db
      .prepare(
        `INSERT INTO orden_fechas (orden_id, de, a, de_persona_id, a_persona_id, motivo, nota, usuario_id)
         SELECT o.id, o.fecha_programada, x.value ->> 'dia', o.asignado_id, o.asignado_id, 'PAR', ?2, ?3
         FROM json_each(?1) x JOIN ordenes o ON o.id = x.value ->> 'id'
         WHERE o.estado IN ('pendiente', 'asignada') AND o.fecha_programada IS NOT x.value ->> 'dia'`,
      )
      .bind(JSON.stringify(dias), p.nombre, c.get('user').id),
    db
      .prepare(
        `UPDATE ordenes SET fecha_programada = (SELECT value ->> 'dia' FROM json_each(?1) WHERE value ->> 'id' = ordenes.id)
         WHERE id IN (SELECT value ->> 'id' FROM json_each(?1)) AND estado IN ('pendiente', 'asignada')`,
      )
      .bind(JSON.stringify(dias)),
    apuntar(c, p.id, `Fechas llevadas a ${dias.length} órdenes`),
  ]);
  return reply<'postParadasByIdProgramar'>(c, { ordenes: dias.length });
});

paradas.delete('/:id', async (c) => {
  const p = await buscarParada(c);
  if (p.estado !== 'propuesta' || p.acordada) fail(409, 'Una parada que se acordó no se borra: cancélala');
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM paradas WHERE id = ?').bind(param(c)),
    apuntar(c, p.id, `Borrada: ${p.nombre}`),
  ]);
  return reply<'deleteParadasById'>(c, { ok: true });
});
