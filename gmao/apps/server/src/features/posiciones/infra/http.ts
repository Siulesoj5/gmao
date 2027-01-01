import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, filtroActivos, filtroOrg, orgDe, requireModulo, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { flag, momento, nowStamp, oneOf, optionalId, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { buscarActivo, nombresDe, ubicacionExiste } from '../../activos/infra/d1-repo.ts';
import { sentenciaEvento } from '../../activos/infra/vida.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { comprobarCuando, DECISIONES, horasDesde } from '../domain/puesto.ts';

/**
 * Puestos de máquina: el sitio que una máquina ocupa en la producción, aparte de la máquina y de dónde está. Se monta en
 * /api/posiciones.
 */
export const posiciones = new Hono<AppEnv>();
posiciones.use('*', conPermiso('activos.ver'));

type Posicion = OpResponse<'getPosiciones'>[number];
type Ficha = OpResponse<'getPosicionesById'>;

/** La máquina que hay ahora solo la ve quien la puede ver; el puesto, toda la organización. */
const lista = (c: Context<AppEnv>, donde: string, ...v: unknown[]) =>
  c.env.DB.prepare(
    `SELECT p.id, p.codigo, p.nombre, p.ubicacion_id, ub.nombre AS ubicacion, p.funcion, p.requisitos, p.activo,
       x.id IS NOT NULL AS ocupado, x.desde, a.id AS activo_id, a.codigo AS activo_codigo, a.nombre AS activo_nombre,
       (SELECT COUNT(*) FROM planes q WHERE q.posicion_id = p.id) AS planes,
       (SELECT COUNT(*) FROM planes q JOIN plan_sustituciones s ON s.plan_id = q.id AND s.decision = ''
         WHERE q.posicion_id = p.id) AS por_revisar
     FROM posiciones p LEFT JOIN ubicaciones ub ON ub.id = p.ubicacion_id
       LEFT JOIN posicion_ocupaciones x ON x.posicion_id = p.id AND x.hasta IS NULL
       LEFT JOIN activos a ON a.id = x.activo_id AND ${filtroActivos(c.get('user'))}
     WHERE ${filtroOrg(c.get('user'), 'p')} AND ${donde} ORDER BY p.activo DESC, p.codigo`,
  )
    .bind(...v)
    .all<Posicion>();

const buscar = async (c: Context<AppEnv>, id: number): Promise<Posicion> =>
  (await lista(c, 'p.id = ?', id)).results[0] ?? fail(404, 'Ese puesto no existe');

async function campos(c: Context<AppEnv>, b: Record<string, unknown>, id: number) {
  const f = {
    codigo: text(b.codigo, 'el código', 40),
    nombre: text(b.nombre, 'el nombre', 120),
    ubicacion_id: optionalId(b.ubicacion_id, 'Ubicación'),
    funcion: optionalText(b.funcion, 300),
    requisitos: optionalText(b.requisitos, 1000),
  };
  await ubicacionExiste(c.env.DB, f.ubicacion_id, c.get('user'));
  const otro = await c.env.DB.prepare('SELECT 1 FROM posiciones WHERE organizacion_id = ? AND codigo = ? AND id <> ?')
    .bind(orgDe(c.get('user')), f.codigo, id)
    .first();
  if (otro) fail(409, `Ya hay un puesto con el código ${f.codigo}`);
  return f;
}

posiciones.get('/', async (c) => reply<'getPosiciones'>(c, (await lista(c, '1 = 1')).results));

posiciones.post('/', async (c) => {
  requirePermiso(c, 'activos.editar');
  const f = await campos(c, await readOpBody<'postPosiciones'>(c), 0);
  const [fila] = await c.env.DB.batch<{ id: number }>([
    c.env.DB.prepare(
      `INSERT INTO posiciones (organizacion_id, codigo, nombre, ubicacion_id, funcion, requisitos, creado_por)
       VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id`,
    ).bind(...[orgDe(c.get('user')), f.codigo, f.nombre, f.ubicacion_id, f.funcion, f.requisitos, c.get('user').id]),
    auditar(c, { accion: 'puesto.alta', modulo: 'activos', detalle: `${f.codigo} · ${f.nombre}` }),
  ]);
  return reply<'postPosiciones'>(c, { id: fila!.results[0]!.id }, 201);
});

/** En qué puesto está una máquina y en cuáles ha estado. */
posiciones.get('/maquina/:id', async (c) => {
  const a = await buscarActivo(c.env.DB, param(c), c.get('user'));
  const { results } = await c.env.DB.prepare(
    `SELECT p.id, p.codigo, p.nombre, x.desde, x.hasta FROM posicion_ocupaciones x
       JOIN posiciones p ON p.id = x.posicion_id
     WHERE x.activo_id = ? ORDER BY x.desde DESC LIMIT 50`,
  )
    .bind(a.id)
    .all<OpResponse<'getPosicionesMaquinaById'>[number]>();
  return reply<'getPosicionesMaquinaById'>(c, results);
});

/** El puesto, las máquinas que ha tenido, lo que les pasó mientras estaban en él y los planes que se quedan. */
posiciones.get('/:id', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const p = await buscar(c, param(c));
  const [ocupaciones, ordenes, planes] = await Promise.all([
    db
      .prepare(
        `SELECT x.id, x.activo_id, a.codigo AS activo_codigo, a.nombre AS activo_nombre, x.desde, x.hasta, x.motivo,
           x.motivo_salida, x.orden_id, w.nombre AS persona
         FROM posicion_ocupaciones x JOIN activos a ON a.id = x.activo_id LEFT JOIN usuarios w ON w.id = x.puesta_por
         WHERE x.posicion_id = ? AND ${filtroActivos(u)} ORDER BY x.desde DESC LIMIT 100`,
      )
      .bind(p.id)
      .all<Ficha['ocupaciones'][number]>(),
    u.permisos.includes('ordenes.ver_todas')
      ? db
          .prepare(
            `SELECT o.id, o.titulo, o.tipo, o.estado, o.creada, a.codigo AS activo_codigo
             FROM posicion_ocupaciones x JOIN activos a ON a.id = x.activo_id JOIN ordenes o ON o.activo_id = a.id
               AND o.creada >= x.desde AND (x.hasta IS NULL OR o.creada < x.hasta)
             WHERE x.posicion_id = ? AND ${filtroActivos(u)} ORDER BY o.creada DESC, o.id DESC LIMIT 100`,
          )
          .bind(p.id)
          .all<Ficha['ordenes'][number]>()
      : { results: [] },
    u.permisos.includes('preventivo.ver')
      ? db
          .prepare(
            `SELECT q.id, q.titulo, q.activo, s.id IS NOT NULL AS por_revisar, d.codigo AS anterior,
               round(s.de_horas - q.ultimas_horas, 2) AS horas_llevaba, q.ultima_fecha, q.frecuencia_tipo,
               q.cada_horas
             FROM planes q JOIN activos a ON a.id = q.activo_id
               LEFT JOIN plan_sustituciones s ON s.plan_id = q.id AND s.decision = ''
               LEFT JOIN activos d ON d.id = s.de_activo_id
             WHERE q.posicion_id = ? AND ${filtroActivos(u)} ORDER BY q.titulo`,
          )
          .bind(p.id)
          .all<Ficha['planes'][number]>()
      : { results: [] },
  ]);
  return reply<'getPosicionesById'>(c, {
    ...{ puesto: p, ocupaciones: ocupaciones.results, ordenes: ordenes.results, planes: planes.results },
  });
});

posiciones.put('/:id', async (c) => {
  requirePermiso(c, 'activos.editar');
  const p = await buscar(c, param(c));
  const b = await readOpBody<'putPosicionesById'>(c);
  const f = await campos(c, b, p.id);
  const activo = flag(b.activo, p.activo === 1);
  if (!activo && p.ocupado) fail(409, 'Saca antes la máquina que hay en el puesto');
  await c.env.DB.batch([
    c.env.DB.prepare(
      'UPDATE posiciones SET codigo = ?, nombre = ?, ubicacion_id = ?, funcion = ?, requisitos = ?, activo = ? WHERE id = ?',
    ).bind(f.codigo, f.nombre, f.ubicacion_id, f.funcion, f.requisitos, activo, p.id),
    auditar(c, {
      ...{ accion: 'puesto.cambio', modulo: 'activos', objeto: `puesto:${p.id}` },
      detalle: `${f.codigo} · ${f.nombre}${activo === p.activo ? '' : activo ? '. En uso' : '. Sin usar'}`,
    }),
  ]);
  return reply<'putPosicionesById'>(c, { ok: true });
});

/**
 * Poner una máquina en el puesto, cambiarla por otra o dejarlo vacío. Los planes del puesto pasan a la nueva con su
 * vencimiento, pero no crean órdenes hasta que alguien mira si valen para ella. Las órdenes y las averías no se mueven:
 * son de la máquina a la que le pasaron.
 */
posiciones.post('/:id/cambio', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const u = c.get('user');
  const p = await buscar(c, param(c));
  const b = await readOpBody<'postPosicionesByIdCambio'>(c);
  const entra =
    b.activo_id === null ? null : await buscarActivo(db, Number(b.activo_id) || fail(400, 'Elige la máquina'), u);
  const motivo = text(b.motivo, 'por qué se cambia', 300);
  const ahora = nowStamp();
  const cuando = momento(b.cuando, 'Cuándo') ?? ahora;
  if (p.ocupado && p.activo_id === null) fail(403, 'No puedes cambiar la máquina que hay en este puesto');
  if (!entra && !p.ocupado) fail(409, 'El puesto ya está vacío');
  comprobarCuando(cuando, ahora, p.desde);
  if (entra) {
    if (!p.activo) fail(409, 'Ese puesto ya no se usa');
    if (entra.estado === 'baja') fail(409, 'Esa máquina está de baja');
    if (entra.id === p.activo_id) fail(409, 'Esa máquina ya está en el puesto');
    if (p.requisitos && b.cumple !== true) fail(400, 'Comprueba que cumple lo que pide el puesto');
    const otro = await db
      .prepare(
        `SELECT p.codigo, x.hasta FROM posicion_ocupaciones x JOIN posiciones p ON p.id = x.posicion_id
         WHERE x.activo_id = ? AND (x.hasta IS NULL OR x.hasta > ?) LIMIT 1`,
      )
      .bind(entra.id, cuando)
      .first<{ codigo: string; hasta: string | null }>();
    if (otro)
      fail(409, `Esa máquina ${otro.hasta ? 'estaba entonces' : 'está'} en el puesto ${otro.codigo}: sácala antes`);
  }
  const ultima = await db
    .prepare('SELECT MAX(hasta) AS hasta FROM posicion_ocupaciones WHERE posicion_id = ?')
    .bind(p.id)
    .first<string | null>('hasta');
  if (ultima && cuando < ultima) fail(400, 'En esa fecha había otra máquina en el puesto');
  const orden = optionalId(b.orden_id, 'Orden');
  if (
    orden &&
    !(await db
      .prepare(`SELECT 1 FROM ordenes o JOIN activos a ON a.id = o.activo_id WHERE o.id = ? AND ${filtroActivos(u)}`)
      .bind(orden)
      .first())
  )
    fail(400, 'Esa orden no existe');
  const ABIERTAS = `SELECT o.id FROM ordenes o JOIN planes q ON q.id = o.plan_id
    WHERE q.posicion_id = ? AND o.estado NOT IN ('cerrada', 'cancelada')`;
  const abierta = await db.prepare(`${ABIERTAS} LIMIT 1`).bind(p.id).first<number>('id');
  if (abierta) fail(409, `La orden ${abierta} es de un plan del puesto: ciérrala o cancélala antes`);

  const stmts: D1PreparedStatement[] = [
    exigir(
      db,
      '(SELECT activo_id FROM posicion_ocupaciones WHERE posicion_id = ? AND hasta IS NULL) IS ?',
      p.id,
      p.activo_id,
    ),
    exigir(db, `NOT EXISTS (${ABIERTAS})`, p.id),
  ];
  if (p.ocupado)
    stmts.push(
      db
        .prepare(
          `UPDATE posicion_ocupaciones SET hasta = ?, motivo_salida = ?, quitada_por = ?
           WHERE posicion_id = ? AND hasta IS NULL`,
        )
        .bind(cuando, motivo, u.id, p.id),
      // Lo que llevaba cada plan en la que sale. Si ya esperaba una revisión, sigue contando desde la primera.
      db
        .prepare(
          `INSERT INTO plan_sustituciones (plan_id, de_activo_id, de_horas)
           SELECT q.id, a.id, a.horas_uso FROM planes q JOIN activos a ON a.id = q.activo_id
           WHERE q.posicion_id = ? AND NOT EXISTS (SELECT 1 FROM plan_sustituciones s
             WHERE s.plan_id = q.id AND s.decision = '')`,
        )
        .bind(p.id),
      db
        .prepare(
          `UPDATE plan_sustituciones SET a_activo_id = NULL
           WHERE decision = '' AND plan_id IN (SELECT id FROM planes WHERE posicion_id = ?)`,
        )
        .bind(p.id),
    );
  if (entra)
    stmts.push(
      db
        .prepare(
          `INSERT INTO posicion_ocupaciones (posicion_id, activo_id, desde, motivo, orden_id, puesta_por)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(p.id, entra.id, cuando, motivo, orden, u.id),
      // Vuelve la misma: no hay nada que revisar.
      db
        .prepare(
          `UPDATE plan_sustituciones SET a_activo_id = ?1, decision = CASE WHEN de_activo_id = ?1 THEN 'vuelve' ELSE '' END,
             decidida = CASE WHEN de_activo_id = ?1 THEN datetime('now') END
           WHERE decision = '' AND plan_id IN (SELECT id FROM planes WHERE posicion_id = ?2)`,
        )
        .bind(entra.id, p.id),
      db.prepare('UPDATE planes SET activo_id = ? WHERE posicion_id = ?').bind(entra.id, p.id),
      ...(p.planes
        ? sentenciasNotificar(db, {
            ...{ para: 'preventivo.gestionar', organizacion: orgDe(u), tipo: 'plan', salvo: u.id },
            texto: `${entra.codigo} entra en el puesto ${p.codigo}: revisa si sus planes valen para ella`,
            enlace: `/activos/puestos/${p.id}`,
          })
        : []),
    );
  // La máquina que entra pasa a estar donde está el puesto.
  if (entra && p.ubicacion_id !== null && p.ubicacion_id !== entra.ubicacion_id) {
    const { ubicacion } = await nombresDe(db, p.ubicacion_id, null);
    stmts.push(
      db
        .prepare('UPDATE activos SET ubicacion_id = ?, version = version + 1 WHERE id = ?')
        .bind(p.ubicacion_id, entra.id),
      sentenciaEvento(c, entra.id, {
        ...{ tipo: 'traslado', fecha: cuando.slice(0, 10), antes: entra.ubicacion, despues: ubicacion, motivo },
      }),
    );
  }
  stmts.push(
    auditar(c, {
      ...{ accion: 'puesto.maquina', modulo: 'activos', objeto: `puesto:${p.id}`, motivo },
      detalle: `${p.codigo}: ${p.activo_codigo ?? 'vacío'} por ${entra?.codigo ?? 'vacío'}`,
    }),
  );
  await db.batch(stmts);
  return reply<'postPosicionesByIdCambio'>(c, { ok: true });
});

/** Mirar si un plan del puesto vale para la máquina nueva, y desde cuándo cuenta. */
posiciones.post('/:id/planes/:plan', async (c) => {
  requireModulo(c, 'preventivo');
  requirePermiso(c, 'preventivo.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const p = await buscar(c, param(c));
  const b = await readOpBody<'postPosicionesByIdPlanesByPlan'>(c);
  const s =
    (await db
      .prepare(
        `SELECT s.id, s.de_horas, s.a_activo_id, q.id AS plan_id, q.titulo, q.ultimas_horas, a.horas_uso, a.codigo
         FROM planes q JOIN plan_sustituciones s ON s.plan_id = q.id AND s.decision = ''
           JOIN activos a ON a.id = q.activo_id
         WHERE q.id = ? AND q.posicion_id = ? AND ${filtroActivos(u)}`,
      )
      .bind(param(c, 'plan'), p.id)
      .first<{
        id: number;
        de_horas: number;
        a_activo_id: number | null;
        plan_id: number;
        titulo: string;
        ultimas_horas: number;
        horas_uso: number;
        codigo: string;
      }>()) ?? fail(404, 'Ese plan no espera ninguna revisión');
  if (s.a_activo_id === null) fail(409, 'El puesto está vacío: revísalo cuando haya otra máquina');
  const decision = oneOf(b.decision, DECISIONES, 'Qué se hace con el plan');
  const comentario = decision === 'sigue' ? optionalText(b.comentario, 300) : text(b.comentario, 'por qué', 300);
  const QUE = {
    sigue: `Vale para ${s.codigo} y sigue contando donde iba`,
    empieza: `Vale para ${s.codigo} y empieza a contar hoy`,
    no_vale: `No vale para ${s.codigo}: se para`,
  } as const;
  await db.batch([
    exigir(db, "(SELECT decision FROM plan_sustituciones WHERE id = ?) = ''", s.id),
    db
      .prepare(
        `UPDATE plan_sustituciones SET decision = ?, comentario = ?, decidida = datetime('now'), decidida_por = ?
         WHERE id = ?`,
      )
      .bind(decision, comentario, u.id, s.id),
    decision === 'no_vale'
      ? db.prepare('UPDATE planes SET activo = 0 WHERE id = ?').bind(s.plan_id)
      : db
          .prepare('UPDATE planes SET ultimas_horas = ?, ultima_fecha = COALESCE(?, ultima_fecha) WHERE id = ?')
          .bind(
            horasDesde(decision, { ultimas: s.ultimas_horas, horasAnterior: s.de_horas, horasNueva: s.horas_uso }),
            decision === 'empieza' ? nowStamp().slice(0, 10) : null,
            s.plan_id,
          ),
    db
      .prepare('INSERT INTO plan_cambios (plan_id, que, detalle, motivo, usuario_id) VALUES (?, ?, ?, ?, ?)')
      .bind(s.plan_id, decision === 'no_vale' ? 'parado' : 'cambiado', QUE[decision], comentario, u.id),
    auditar(c, {
      ...{ accion: 'puesto.plan', modulo: 'preventivo', objeto: `plan:${s.plan_id}`, motivo: comentario },
      detalle: `${s.titulo}. ${QUE[decision]}`,
    }),
  ]);
  return reply<'postPosicionesByIdPlanesByPlan'>(c, { ok: true });
});
