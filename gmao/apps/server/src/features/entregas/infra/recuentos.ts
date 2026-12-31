import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { oneOf, optionalId, optionalNumber, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { comprobarCierre, cuantosMenos, falta, RESOLUCIONES, resumen } from '../domain/recuento.ts';

/** Recuentos de lo que tiene cada persona. Cuelga de /api/entregas/recuentos. */
export const recuentos = new Hono<AppEnv>();

type Ficha = OpResponse<'getEntregasRecuentosById'>;
type Fila = Ficha['lineas'][number];
type Cabecera = Omit<Ficha, 'lineas' | 'resumen'>;

const CABECERA = `SELECT k.id, k.nombre, k.alcance, k.creado, p.nombre AS creado_por, k.cerrado, q.nombre AS cerrado_por,
    k.justificacion
  FROM material_recuentos k LEFT JOIN usuarios p ON p.id = k.creado_por LEFT JOIN usuarios q ON q.id = k.cerrado_por`;

/** Las líneas que cumplen una condición (SQL fijo), por persona. */
const leerLineas = async (db: D1Database, cond: string, ...datos: (string | number)[]): Promise<Fila[]> =>
  (
    await db
      .prepare(
        `SELECT x.id, x.recuento_id, e.persona_id, u.nombre AS persona, COALESCE(r.codigo, i.codigo) AS codigo,
           COALESCE(r.descripcion, i.nombre) AS nombre, COALESCE(r.talla, '') AS talla, COALESCE(r.unidad, 'ud') AS unidad,
           l.codigo AS lote, x.esperada, e.quedan, x.contada, x.nota, c.nombre AS contada_por, x.contada_el, x.resolucion,
           x.resolucion_nota, s.nombre AS resuelta_por
         FROM material_recuentos k JOIN material_recuento_lineas x ON x.recuento_id = k.id
         JOIN material_entregas e ON e.id = x.entrega_id JOIN usuarios u ON u.id = e.persona_id
         LEFT JOIN repuestos r ON r.id = e.repuesto_id LEFT JOIN instrumentos i ON i.id = e.instrumento_id
         LEFT JOIN lotes l ON l.id = e.lote_id LEFT JOIN usuarios c ON c.id = x.contada_por
         LEFT JOIN usuarios s ON s.id = x.resuelta_por
         WHERE ${cond} ORDER BY u.nombre, nombre, x.id LIMIT 20000`,
      )
      .bind(...datos)
      .all<Fila>()
  ).results;

const buscar = async (c: Context<AppEnv>): Promise<Cabecera> =>
  (await c.env.DB.prepare(`${CABECERA} WHERE k.id = ? AND k.organizacion_id = ?`)
    .bind(param(c), orgDe(c.get('user')))
    .first<Cabecera>()) ?? fail(404, 'Ese recuento no existe');
const sigueAbierto = (db: D1Database, id: number) =>
  exigir(db, '(SELECT cerrado FROM material_recuentos WHERE id = ?) IS NULL', id);
const apuntar = (c: Context<AppEnv>, id: number, detalle: string, motivo = '') =>
  auditar(c, {
    ...{ organizacion_id: orgDe(c.get('user')), accion: 'material.recuento', modulo: 'almacen' },
    ...{ objeto: `recuento:${id}`, detalle, motivo },
  });

recuentos.get('/', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const org = orgDe(c.get('user'));
  const { results } = await c.env.DB.prepare(`${CABECERA} WHERE k.organizacion_id = ? ORDER BY k.id DESC LIMIT 50`)
    .bind(org)
    .all<Cabecera>();
  const lineas = await leerLineas(c.env.DB, 'k.organizacion_id = ? AND k.id >= ?', org, results.at(-1)?.id ?? 0);
  return reply<'getEntregasRecuentos'>(
    c,
    results.map((k) => ({ ...k, resumen: resumen(lineas.filter((l) => l.recuento_id === k.id)) })),
  );
});

/** Lo que tengo que contar yo. */
recuentos.get('/mios', async (c) => {
  const u = c.get('user');
  const lineas = await leerLineas(
    c.env.DB,
    'k.organizacion_id = ? AND k.cerrado IS NULL AND e.persona_id = ?',
    ...[orgDe(u), u.id],
  );
  return reply<'getEntregasRecuentosMios'>(c, lineas.filter(falta));
});

recuentos.get('/:id', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const k = await buscar(c);
  const lineas = await leerLineas(c.env.DB, 'k.id = ?', k.id);
  return reply<'getEntregasRecuentosById'>(c, { ...k, resumen: resumen(lineas), lineas });
});

const CLASES = {
  herramienta: ['Herramientas', "r.clase = 'herramienta'"],
  epi: ['Equipos de protección', "r.clase = 'epi'"],
  aparato: ['Aparatos de medida', 'e.instrumento_id IS NOT NULL'],
} as const;

/** Empezar: guarda lo que consta que tiene cada uno y se lo pide. */
recuentos.post('/', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const b = await readOpBody<'postEntregasRecuentos'>(c);
  const nombre = text(b.nombre, 'el nombre', 100);
  const clase = b.clase ? oneOf(b.clase, Object.keys(CLASES) as (keyof typeof CLASES)[], 'Qué se cuenta') : null;
  const persona = optionalId(b.persona_id, 'Persona');
  const dotacion = optionalId(b.dotacion_id, 'Trabajo');
  const [quien, trabajo] = await Promise.all([
    persona === null
      ? null
      : db
          .prepare(
            `SELECT nombre FROM usuarios WHERE id = ? AND EXISTS (SELECT 1 FROM material_entregas
               WHERE persona_id = usuarios.id AND organizacion_id = ?)`,
          )
          .bind(persona, org)
          .first<string>('nombre'),
    dotacion === null
      ? null
      : db
          .prepare('SELECT nombre FROM dotaciones WHERE id = ? AND organizacion_id = ?')
          .bind(dotacion, org)
          .first<string>('nombre'),
  ]);
  if (persona !== null && quien === null) fail(400, 'Esa persona no tiene nada');
  if (dotacion !== null && trabajo === null) fail(400, 'Ese trabajo no existe');
  const donde = `FROM material_entregas e LEFT JOIN repuestos r ON r.id = e.repuesto_id
    WHERE e.organizacion_id = ?1 AND e.quedan > 0 AND (?2 IS NULL OR e.persona_id = ?2)
      AND (?3 IS NULL OR EXISTS (SELECT 1 FROM dotacion_personas p WHERE p.dotacion_id = ?3 AND p.persona_id = e.persona_id))
      ${clase ? `AND ${CLASES[clase][1]}` : ''}`;
  const { results: personas } = await db
    .prepare(`SELECT DISTINCT e.persona_id AS id ${donde}`)
    .bind(org, persona, dotacion)
    .all<{ id: number }>();
  if (!personas.length) fail(409, 'De eso nadie tiene nada');
  const alcance = [clase ? CLASES[clase][0] : 'Todo lo entregado', trabajo, quien].filter(Boolean).join(' · ');
  const [r] = await db.batch<{ id: number }>([
    db
      .prepare(
        'INSERT INTO material_recuentos (organizacion_id, nombre, alcance, creado_por) VALUES (?, ?, ?, ?) RETURNING id',
      )
      .bind(org, nombre, alcance, u.id),
    db
      .prepare(
        `INSERT INTO material_recuento_lineas (recuento_id, entrega_id, esperada)
         SELECT (SELECT MAX(id) FROM material_recuentos), e.id, e.quedan ${donde}`,
      )
      .bind(org, persona, dotacion),
    ...sentenciasNotificar(db, {
      ...{ para: personas.map((p) => p.id), tipo: 'material', salvo: u.id, enlace: '/cuenta' },
      texto: `Recuento «${nombre}»: di en Mi cuenta cuántas cosas tienes de las que te dieron`,
    }),
  ]);
  const id = r!.results[0]!.id;
  await apuntar(c, id, `Empezado: ${nombre}. ${alcance}`).run();
  return reply<'postEntregasRecuentos'>(c, { id }, 201);
});

/** La línea que se toca, de un recuento abierto. La ve quien la tiene a su nombre y quien lleva el almacén. */
async function linea(c: Context<AppEnv>): Promise<Fila & { entrega: number }> {
  const u = c.get('user');
  const [x] = await leerLineas(
    c.env.DB,
    'k.id = ? AND k.organizacion_id = ? AND x.id = ?',
    ...[param(c), orgDe(u), param(c, 'linea')],
  );
  if (!x || (x.persona_id !== u.id && !tiene(u, 'almacen.gestionar'))) fail(404, 'Eso no está en este recuento');
  const e = await c.env.DB.prepare(
    `SELECT x.entrega_id, k.cerrado FROM material_recuento_lineas x JOIN material_recuentos k ON k.id = x.recuento_id
     WHERE x.id = ?`,
  )
    .bind(x.id)
    .first<{ entrega_id: number; cerrado: string | null }>();
  if (e!.cerrado !== null) fail(409, 'Este recuento está cerrado');
  return { ...x, entrega: e!.entrega_id };
}

/** Decir cuántos hay. Repetirlo corrige lo de antes, mientras no se haya resuelto. */
recuentos.post('/:id/lineas/:linea/contar', async (c) => {
  const x = await linea(c);
  const db = c.env.DB;
  const u = c.get('user');
  if (x.resolucion !== null) fail(409, 'Ya se ha decidido qué pasó con esto');
  if (x.quedan <= 0) fail(409, 'Ya no consta que tenga esto');
  const b = await readOpBody<'postEntregasRecuentosByIdLineasByLineaContar'>(c);
  const hay = optionalNumber(b.hay, 'Cuántos hay', 0, 100_000) ?? fail(400, 'Pon cuántos hay');
  await db.batch([
    sigueAbierto(db, x.recuento_id),
    exigir(db, '(SELECT resolucion FROM material_recuento_lineas WHERE id = ?) IS NULL', x.id),
    exigir(db, '(SELECT quedan FROM material_entregas WHERE id = ?) = ?', x.entrega, x.quedan),
    db
      .prepare(
        `UPDATE material_recuento_lineas SET esperada = ?, contada = ?, nota = ?, contada_por = ?,
           contada_el = datetime('now') WHERE id = ?`,
      )
      .bind(x.quedan, hay, optionalText(b.nota, 300), u.id, x.id),
    ...(hay === x.quedan
      ? [db.prepare("UPDATE material_entregas SET comprobado = datetime('now') WHERE id = ?").bind(x.entrega)]
      : []),
  ]);
  return reply<'postEntregasRecuentosByIdLineasByLineaContar'>(c, { ok: true }, 201);
});

/**
 * Decidir qué pasó con lo que no cuadra: se ha perdido, se tiró, o la cuenta estaba mal. Lo que falta deja de constar a su
 * nombre, con su motivo. No se descuenta nada a nadie.
 */
recuentos.post('/:id/lineas/:linea/resolver', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const x = await linea(c);
  const db = c.env.DB;
  const u = c.get('user');
  const b = await readOpBody<'postEntregasRecuentosByIdLineasByLineaResolver'>(c);
  const que = oneOf(b.que, RESOLUCIONES, 'Qué ha pasado');
  const nota = text(b.nota, 'qué ha pasado', 300);
  const menos = cuantosMenos(x, que);
  await db.batch([
    sigueAbierto(db, x.recuento_id),
    exigir(
      db,
      `EXISTS (SELECT 1 FROM material_recuento_lineas WHERE id = ? AND resolucion IS NULL AND contada_el = ?)`,
      ...[x.id, x.contada_el],
    ),
    ...(menos ? sentenciasPierde(db, { entrega: x.entrega, quedan: x.quedan, menos, que, nota, usuario: u.id }) : []),
    db
      .prepare(
        `UPDATE material_recuento_lineas SET resolucion = ?, resolucion_nota = ?, resuelta_por = ?,
           resuelta_el = datetime('now') WHERE id = ?`,
      )
      .bind(que, nota, u.id, x.id),
    apuntar(c, x.recuento_id, `${x.persona}, ${x.nombre}: ${que}${menos ? ` ${menos}` : ''}`, nota),
  ]);
  return reply<'postEntregasRecuentosByIdLineasByLineaResolver'>(c, { ok: true }, 201);
});

/** Lo que ya no está deja de constar, igual que al apuntarlo en la ficha de la persona. */
function sentenciasPierde(
  db: D1Database,
  p: { entrega: number; quedan: number; menos: number; que: string; nota: string; usuario: number },
): D1PreparedStatement[] {
  return [
    exigir(db, '(SELECT quedan FROM material_entregas WHERE id = ?) = ?', p.entrega, p.quedan),
    db.prepare('UPDATE material_entregas SET quedan = round(quedan - ?, 4) WHERE id = ?').bind(p.menos, p.entrega),
    db
      .prepare('INSERT INTO material_sucesos (entrega_id, que, cantidad, nota, usuario_id) VALUES (?, ?, ?, ?, ?)')
      .bind(p.entrega, p.que, p.menos, p.nota, p.usuario),
    // Una pieza con número de serie queda retirada y un aparato, fuera de servicio.
    db
      .prepare(
        `UPDATE lotes SET retirado = ?1 WHERE id = (SELECT e.lote_id FROM material_entregas e
           JOIN repuestos r ON r.id = e.repuesto_id WHERE e.id = ?2 AND r.control = 'serie')`,
      )
      .bind(p.nota, p.entrega),
    db
      .prepare(
        `UPDATE instrumentos SET estado = 'fuera_servicio', estado_motivo = ?1
         WHERE estado = 'en_uso' AND id = (SELECT instrumento_id FROM material_entregas WHERE id = ?2)`,
      )
      .bind(p.nota, p.entrega),
  ];
}

recuentos.post('/:id/cerrar', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const k = await buscar(c);
  const db = c.env.DB;
  if (k.cerrado !== null) fail(409, 'Este recuento está cerrado');
  const justificacion = optionalText((await readOpBody<'postEntregasRecuentosByIdCerrar'>(c)).justificacion, 500);
  comprobarCierre(await leerLineas(db, 'k.id = ?', k.id), justificacion);
  await db.batch([
    sigueAbierto(db, k.id),
    exigir(
      db,
      `NOT EXISTS (SELECT 1 FROM material_recuento_lineas WHERE recuento_id = ? AND contada <> esperada
         AND resolucion IS NULL)`,
      k.id,
    ),
    db
      .prepare(
        "UPDATE material_recuentos SET cerrado = datetime('now'), cerrado_por = ?, justificacion = ? WHERE id = ?",
      )
      .bind(c.get('user').id, justificacion, k.id),
    apuntar(c, k.id, `Cerrado: ${k.nombre}`, justificacion),
  ]);
  return reply<'postEntregasRecuentosByIdCerrar'>(c, { ok: true });
});
