import { sentenciaPrecios } from './precios.ts';
import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { requireCatalogoComun, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, optionalId, text } from '../../../shared/http.ts';
import { guardarComoEstaba, guardarVersion } from '../../activos/infra/versiones-piezas.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { parejas } from '../domain/parecidos.ts';
import { precioMedio } from '../domain/valoracion.ts';

/**
 * Juntar en uno dos repuestos del catálogo que son el mismo (ADR 0181). Lo que está vivo (existencias, listas de
 * piezas, reservas, pedidos sin recibir…) pasa al que se queda. Lo ya cerrado no se toca: el que se quita sigue ahí, de
 * baja, para que lo que se gastó en su día siga diciendo lo que decía. Se monta en /api/almacen.
 */
export const repetidos = new Hono<AppEnv>();

type Ficha = {
  id: number;
  codigo: string;
  descripcion: string;
  fabricante: string;
  referencia_fabricante: string;
  unidad: string;
  clase: string;
  talla: string;
  control: string;
  precio: number;
  activo: 0 | 1;
  existencias: number;
  juntado: 0 | 1;
};
const FICHA = `SELECT r.id, r.codigo, r.descripcion, r.fabricante, r.referencia_fabricante, r.unidad, r.clase, r.talla,
    r.control, r.precio, r.activo,
    round(COALESCE((SELECT SUM(cantidad) FROM existencias WHERE repuesto_id = r.id), 0), 4) AS existencias,
    EXISTS (SELECT 1 FROM repuesto_fusiones f WHERE f.quita_id = r.id) AS juntado
  FROM repuestos r`;
const corta = (f: Ficha) => ({
  id: f.id,
  codigo: f.codigo,
  descripcion: f.descripcion,
  fabricante: f.fabricante,
  referencia_fabricante: f.referencia_fabricante,
  unidad: f.unidad,
  existencias: f.existencias,
  precio: f.precio,
});

/** Cambia el catálogo de todas las organizaciones y existencias de todas: hacen falta los dos permisos. */
function puedeJuntar(c: Context<AppEnv>): void {
  requirePermiso(c, 'almacen.gestionar');
  requirePermiso(c, 'catalogos.gestionar');
  requireCatalogoComun(c);
}

repetidos.get('/repetidos', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const { results } = await c.env.DB.prepare(
    // Los que se dieron de alta diciendo en qué se diferencian ya están mirados.
    `${FICHA} WHERE r.activo = 1 AND r.parecido_motivo = '' ORDER BY r.id`,
  ).all<Ficha>();
  const todas = parejas(results);
  return reply<'getAlmacenRepetidos'>(c, {
    total: todas.length,
    parejas: todas.slice(0, 100).map((p) => ({ a: corta(p.a), b: corta(p.b), porque: p.porque })),
  });
});

/** Las órdenes abiertas: lo suyo pasa entero. Lo de las cerradas está sellado. ?1 es el que se queda y ?2 el que se quita. */
const ABIERTAS = `(SELECT id FROM ordenes WHERE estado NOT IN ('cerrada', 'cancelada'))`;
const VIVO = {
  entregas: `material_entregas WHERE repuesto_id = ?2 AND quedan > 0`,
  reparaciones: `reparaciones_material WHERE repuesto_id = ?2 AND estado NOT IN ('apta', 'baja')`,
  pedidos: `pedido_lineas WHERE repuesto_id = ?2 AND recibida < cantidad
     AND pedido_id IN (SELECT id FROM pedidos WHERE estado IN ('borrador', 'pedido', 'parcial'))`,
  solicitudes: `solicitud_compra_lineas WHERE repuesto_id = ?2
     AND solicitud_id IN (SELECT id FROM solicitudes_compra WHERE estado IN ('pendiente', 'aprobada'))`,
  componentes: 'componentes WHERE repuesto_id = ?2 AND desmontado IS NULL',
  unidades: `unidad_obra_recursos WHERE repuesto_id = ?2
     AND version_id IN (SELECT id FROM unidad_obra_versiones WHERE estado IN ('borrador', 'vigente'))`,
  reservas: `orden_reservas WHERE repuesto_id = ?2 AND orden_id IN ${ABIERTAS}`,
  maletines: 'maletin_lineas WHERE repuesto_id = ?2',
  contenido: 'maletin_contenido WHERE repuesto_id = ?2',
  dotaciones: 'dotacion_lineas WHERE repuesto_id = ?2',
  controles: 'control_planes WHERE repuesto_id = ?2',
  instrumentos: 'instrumentos WHERE repuesto_id = ?2',
  maquinas: 'repuestos_activos WHERE repuesto_id = ?2',
  gamas: 'gama_repuestos WHERE repuesto_id = ?2',
  modelos: 'modelo_repuestos WHERE repuesto_id = ?2',
  proveedores: 'repuesto_proveedores WHERE repuesto_id = ?2',
} as const;
const NOMBRES: Partial<Record<keyof typeof VIVO, string>> = {
  maquinas: 'Máquinas en las que va',
  componentes: 'Piezas montadas',
  gamas: 'Procedimientos que lo usan',
  modelos: 'Modelos de máquina que lo llevan',
  reservas: 'Reservas de órdenes abiertas',
  solicitudes: 'Solicitudes de compra',
  pedidos: 'Líneas de pedidos sin recibir',
  reparaciones: 'Piezas por arreglar',
  entregas: 'Entregas a personas',
  maletines: 'Maletines',
  dotaciones: 'Dotaciones de personas',
  controles: 'Planes de control',
  instrumentos: 'Instrumentos',
  unidades: 'Unidades de obra',
  proveedores: 'Proveedores que lo venden',
};

interface Previa {
  queda: Ficha;
  quita: Ficha;
  precio: number;
  impide: string[];
  pasa: { que: string; cuantos: number }[];
  ojo: string[];
}

/** Lo que pasaría al juntarlos: lo que se mueve, lo que hay que mirar y lo que lo impide. No cambia nada. */
async function previa(db: D1Database, quedaId: number, quitaId: number): Promise<Previa> {
  if (quedaId === quitaId) fail(400, 'Son el mismo repuesto: elige dos distintos');
  const claves = Object.keys(VIVO) as (keyof typeof VIVO)[];
  const [fichas, cuentas, otros] = await Promise.all([
    db.prepare(`${FICHA} WHERE r.id IN (?, ?)`).bind(quedaId, quitaId).all<Ficha>(),
    db
      .prepare(`SELECT ?1 AS queda, ${claves.map((k) => `(SELECT COUNT(*) FROM ${VIVO[k]}) AS ${k}`).join(', ')}`)
      .bind(quedaId, quitaId)
      .first<Record<string, number>>(),
    db
      .prepare(
        `SELECT
           EXISTS (SELECT 1 FROM recuento_lineas l JOIN recuentos x ON x.id = l.recuento_id
             WHERE l.repuesto_id IN (?1, ?2) AND x.estado = 'abierto') AS recuento,
           (SELECT group_concat(a.codigo, ', ') FROM repuestos_activos x
              JOIN repuestos_activos y ON y.activo_id = x.activo_id AND y.repuesto_id = ?1
              JOIN activos a ON a.id = x.activo_id WHERE x.repuesto_id = ?2) AS maquinas,
           (SELECT group_concat(g.nombre, ', ') FROM gama_repuestos x
              JOIN gama_repuestos y ON y.gama_id = x.gama_id AND y.repuesto_id = ?1
              JOIN gamas g ON g.id = x.gama_id WHERE x.repuesto_id = ?2) AS gamas,
           (SELECT group_concat(x.codigo, ', ') FROM lotes x
              JOIN lotes y ON y.organizacion_id = x.organizacion_id AND y.codigo = x.codigo AND y.repuesto_id = ?1
              JOIN repuestos r ON r.id = ?2
             WHERE x.repuesto_id = ?2 AND (r.control = 'serie' OR x.caduca IS NOT y.caduca
               OR x.retirado <> y.retirado)) AS lotes`,
      )
      .bind(quedaId, quitaId)
      .first<{ recuento: 0 | 1; maquinas: string | null; gamas: string | null; lotes: string | null }>(),
  ]);
  const ficha = (id: number) => fichas.results.find((f) => f.id === id) ?? fail(404, 'Ese repuesto no existe');
  const queda = ficha(quedaId);
  const quita = ficha(quitaId);
  const o = otros!;
  const impide = [
    ...(queda.juntado || quita.juntado
      ? [`${queda.juntado ? queda.codigo : quita.codigo} ya se juntó con otro: usa el que quedó`]
      : []),
    ...(queda.activo ? [] : [`${queda.codigo} está de baja: no puede ser el que se queda`]),
    ...(queda.unidad === quita.unidad
      ? []
      : [`Se cuentan de otra manera (${queda.unidad} y ${quita.unidad}): ponles la misma unidad antes`]),
    ...(queda.clase === quita.clase ? [] : ['No son de la misma clase de artículo']),
    ...(queda.talla === quita.talla ? [] : [`Son de tallas distintas (${queda.talla || '—'} y ${quita.talla || '—'})`]),
    ...(queda.control === quita.control
      ? []
      : ['Uno se lleva por lotes o por número de serie y el otro no: ponlos igual antes']),
    ...(o.recuento ? ['Hay un recuento abierto con uno de los dos: ciérralo antes'] : []),
    ...(o.lotes ? [`Los dos tienen el lote o número de serie ${o.lotes}, y no coinciden`] : []),
    ...(queda.existencias < 0 || quita.existencias < 0
      ? ['Uno tiene existencias en negativo: haz antes un recuento']
      : []),
  ];
  return {
    queda,
    quita,
    precio:
      quita.existencias > 0
        ? precioMedio(queda.existencias, queda.precio, quita.existencias, quita.precio)
        : queda.precio,
    impide,
    pasa: claves.flatMap((k) => {
      const que = NOMBRES[k];
      const cuantos = cuentas![k] ?? 0;
      return que && cuantos ? [{ que, cuantos }] : [];
    }),
    ojo: [
      ...(o.maquinas ? [`En ${o.maquinas} están los dos: se queda la cantidad de ${queda.codigo}`] : []),
      ...(o.gamas ? [`En «${o.gamas}» están los dos: se queda la cantidad de ${queda.codigo}`] : []),
    ],
  };
}

repetidos.get('/repetidos/juntar', async (c) => {
  puedeJuntar(c);
  const dos = (k: string) =>
    optionalId(Number(c.req.query(k)) || null, 'Repuesto') ?? fail(400, 'Faltan los repuestos');
  const p = await previa(c.env.DB, dos('queda'), dos('quita'));
  return reply<'getAlmacenRepetidosJuntar'>(c, { ...p, queda: corta(p.queda), quita: corta(p.quita) });
});

/** El lote del que se queda que tiene el mismo código (se crean antes). */
const SU_LOTE = (col: string) => `(SELECT y.id FROM lotes x JOIN lotes y ON y.organizacion_id = x.organizacion_id
   AND y.codigo = x.codigo AND y.repuesto_id = ?1 WHERE x.id = ${col})`;

/**
 * Lo que queda apuntado en cada almacén y lote del que se quita, cuando ya no cuentan los movimientos de las órdenes
 * abiertas (esos pasan enteros). Con un movimiento contrario en cada uno, sus cuentas quedan a cero.
 */
const QUEDA_APUNTADO = `SELECT almacen_id, lote_id, round(SUM(n), 4) AS n FROM (
    SELECT almacen_id, lote_id, cantidad AS n FROM movimientos WHERE repuesto_id = ?2 AND lote_id IS NOT NULL
      AND (orden_id IS NULL OR orden_id NOT IN ${ABIERTAS})
    UNION ALL SELECT almacen_id, NULL, cantidad FROM existencias WHERE repuesto_id = ?2
    UNION ALL SELECT almacen_id, NULL, -cantidad FROM movimientos WHERE repuesto_id = ?2
      AND (lote_id IS NOT NULL OR orden_id IN ${ABIERTAS})
  ) GROUP BY almacen_id, lote_id HAVING abs(SUM(n)) > 0.00005`;

/** Una tabla con una fila por repuesto y otra cosa: pasa lo que no tenía ya el que se queda, y lo demás se quita. */
const unir = (db: D1Database, tabla: string, queda: number, quita: number) => [
  db.prepare(`UPDATE OR IGNORE ${tabla} SET repuesto_id = ? WHERE repuesto_id = ?`).bind(queda, quita),
  db.prepare(`DELETE FROM ${tabla} WHERE repuesto_id = ?`).bind(quita),
];

repetidos.post('/repetidos/juntar', async (c) => {
  puedeJuntar(c);
  const db = c.env.DB;
  const u = c.get('user');
  const b = await readOpBody<'postAlmacenRepetidosJuntar'>(c);
  const queda = optionalId(b.queda_id, 'Repuesto') ?? fail(400, 'Falta el que se queda');
  const quita = optionalId(b.quita_id, 'Repuesto') ?? fail(400, 'Falta el que se quita');
  const motivo = text(b.motivo, 'por qué son el mismo', 300);
  const p = await previa(db, queda, quita);
  if (p.impide.length) fail(409, p.impide.join('. '));
  const a = (sql: string) => db.prepare(sql).bind(queda, quita);
  const mover = (k: keyof typeof VIVO, mas = '') => {
    const [tabla, donde] = VIVO[k].split(/ WHERE (.*)/s) as [string, string];
    return a(`UPDATE ${tabla} SET repuesto_id = ?1${mas} WHERE ${donde}`);
  };
  const total = (id: string) =>
    `round(COALESCE((SELECT SUM(cantidad) FROM existencias WHERE repuesto_id = ${id}), 0), 4)`;
  const { results: maquinas } = await db
    .prepare('SELECT DISTINCT activo_id AS id FROM repuestos_activos WHERE repuesto_id IN (?, ?)')
    .bind(queda, quita)
    .all<{ id: number }>();
  const suyas = maquinas.map((m) => m.id);
  const { results: equivalencias } = await db
    .prepare(
      `SELECT otro FROM (SELECT CASE WHEN repuesto_a = ?2 THEN repuesto_b ELSE repuesto_a END AS otro
         FROM repuesto_equivalentes WHERE ?2 IN (repuesto_a, repuesto_b)) z
       WHERE otro <> ?1 AND NOT EXISTS (SELECT 1 FROM repuesto_equivalentes y
         WHERE y.repuesto_a = min(?1, z.otro) AND y.repuesto_b = max(?1, z.otro))`,
    )
    .bind(queda, quita)
    .all<{ otro: number }>();
  const nota = `Juntado: ${p.quita.codigo} pasa a ser ${p.queda.codigo}`;
  const res = await db.batch([
    // Mientras se miraba nadie ha movido ni cambiado ninguno de los dos.
    exigir(
      db,
      `${total('?1')} = ?3 AND ${total('?2')} = ?4 AND NOT EXISTS (SELECT 1 FROM repuesto_fusiones WHERE quita_id IN (?1, ?2))
       AND (SELECT unidad || control FROM repuestos WHERE id = ?1) = (SELECT unidad || control FROM repuestos WHERE id = ?2)
       AND (SELECT precio FROM repuestos WHERE id = ?1) = ?5 AND (SELECT precio FROM repuestos WHERE id = ?2) = ?6`,
      ...[queda, quita, p.queda.existencias, p.quita.existencias, p.queda.precio, p.quita.precio],
    ),
    a(`INSERT INTO lotes (organizacion_id, repuesto_id, codigo, caduca, certificado, retirado)
       SELECT organizacion_id, ?1, codigo, caduca, certificado, retirado FROM lotes WHERE repuesto_id = ?2
       ON CONFLICT (organizacion_id, repuesto_id, codigo) DO NOTHING`),
    // Lo que entra en el que se queda y lo que sale del que se quita, al precio que tenía.
    db
      .prepare(
        `INSERT INTO movimientos (repuesto_id, almacen_id, tipo, cantidad, precio, usuario_id, comentario, lote_id)
         SELECT ?1, q.almacen_id, 'traslado', q.n, ?3, ?4, ?5, ${SU_LOTE('q.lote_id')} FROM (${QUEDA_APUNTADO}) q`,
      )
      .bind(queda, quita, p.quita.precio, u.id, nota),
    db
      .prepare(
        `INSERT INTO movimientos (repuesto_id, almacen_id, tipo, cantidad, precio, usuario_id, comentario, lote_id)
         SELECT ?2, q.almacen_id, 'traslado', -q.n, ?3, ?4, ?5, q.lote_id FROM (${QUEDA_APUNTADO}) q`,
      )
      .bind(queda, quita, p.quita.precio, u.id, nota),
    a(`UPDATE movimientos SET repuesto_id = ?1, lote_id = ${SU_LOTE('movimientos.lote_id')}
        WHERE repuesto_id = ?2 AND orden_id IN ${ABIERTAS}`),
    a(`INSERT INTO existencias (repuesto_id, almacen_id, cantidad, hueco)
       SELECT ?1, almacen_id, cantidad, hueco FROM existencias WHERE repuesto_id = ?2
       ON CONFLICT (repuesto_id, almacen_id) DO UPDATE SET cantidad = round(cantidad + excluded.cantidad, 4),
         hueco = CASE WHEN hueco = '' THEN excluded.hueco ELSE hueco END`),
    db.prepare('UPDATE existencias SET cantidad = 0 WHERE repuesto_id = ?').bind(quita),
    // Lo reservado para una misma orden se suma.
    a(`INSERT INTO orden_reservas (orden_id, repuesto_id, cantidad, reservado_por)
       SELECT orden_id, ?1, cantidad, reservado_por FROM ${VIVO.reservas}
       ON CONFLICT (orden_id, repuesto_id) DO UPDATE SET cantidad = round(cantidad + excluded.cantidad, 4)`),
    a(`DELETE FROM ${VIVO.reservas}`),
    mover('entregas', `, lote_id = ${SU_LOTE('material_entregas.lote_id')}`),
    mover('contenido', `, lote_id = ${SU_LOTE('maletin_contenido.lote_id')}`),
    ...(['reparaciones', 'pedidos', 'solicitudes', 'componentes', 'unidades', 'maletines', 'dotaciones'] as const).map(
      (k) => mover(k),
    ),
    mover('controles'),
    mover('instrumentos'),
    guardarComoEstaba(db, suyas),
    ...unir(db, 'repuestos_activos', queda, quita),
    guardarVersion(db, suyas, { desde: nowStamp().slice(0, 10), motivo: nota, usuario: u.id }),
    ...unir(db, 'repuesto_codigos', queda, quita),
    a('UPDATE permisos_material SET repuesto_id = ?1 WHERE repuesto_id = ?2'),
    // Lo que había se junta, así que lo protegido también se suma.
    a(`UPDATE material_protegido AS q SET cantidad = round(cantidad + (SELECT cantidad FROM material_protegido x
         WHERE x.repuesto_id = ?2 AND x.organizacion_id = q.organizacion_id AND x.retirado IS NULL), 4)
       WHERE repuesto_id = ?1 AND retirado IS NULL AND EXISTS (SELECT 1 FROM material_protegido x
         WHERE x.repuesto_id = ?2 AND x.organizacion_id = q.organizacion_id AND x.retirado IS NULL)`),
    a(`UPDATE material_protegido AS q SET retirado = datetime('now') WHERE repuesto_id = ?2 AND retirado IS NULL
       AND EXISTS (SELECT 1 FROM material_protegido x
         WHERE x.repuesto_id = ?1 AND x.organizacion_id = q.organizacion_id AND x.retirado IS NULL)`),
    a('UPDATE material_protegido SET repuesto_id = ?1 WHERE repuesto_id = ?2'),
    a('UPDATE autorizaciones_protegido SET repuesto_id = ?1 WHERE repuesto_id = ?2'),
    a('UPDATE repuesto_importancias SET repuesto_id = ?1 WHERE repuesto_id = ?2'),
    ...unir(db, 'gama_repuestos', queda, quita),
    ...unir(db, 'modelo_repuestos', queda, quita),
    ...unir(db, 'datos_rodamiento', queda, quita),
    ...unir(db, 'datos_husillo', queda, quita),
    ...unir(db, 'repuesto_caracteristicas', queda, quita),
    ...unir(db, 'repuesto_guardado', queda, quita),
    // Un solo proveedor habitual: si ya había uno, los que vienen dejan de serlo.
    a(`UPDATE repuesto_proveedores SET habitual = 0 WHERE repuesto_id = ?2
         AND EXISTS (SELECT 1 FROM repuesto_proveedores WHERE repuesto_id = ?1 AND habitual = 1)`),
    ...unir(db, 'repuesto_proveedores', queda, quita),
    // El historial del que se quita se queda con él; el que queda empieza el suyo con lo que recibe.
    sentenciaPrecios(db, [queda], { desde: nowStamp().slice(0, 10), origen: 'Al juntar dos repetidos', usuario: u.id }),
    // Con quién era equivalente, tal como estaba. Si el que se queda ya lo era, vale lo suyo.
    ...equivalencias.flatMap((x) => {
      const par = (id: number) => [Math.min(id, x.otro), Math.max(id, x.otro)];
      const [nueva, vieja] = [par(queda), par(quita)];
      // `a` es siempre el de número más bajo: si cambia cuál es, se da la vuelta al sentido.
      const vuelta = queda < x.otro !== quita < x.otro;
      return [
        db
          .prepare(
            `INSERT INTO repuesto_equivalentes (repuesto_a, repuesto_b, sentido, estado, condiciones, hasta, propuesta,
               propuesta_por, decidida, decidida_por, motivo)
             SELECT ?1, ?2, CASE WHEN ?5 = 0 OR sentido = 'ambos' THEN sentido WHEN sentido = 'a_por_b' THEN 'b_por_a'
                 ELSE 'a_por_b' END, estado, condiciones, hasta, propuesta, propuesta_por, decidida, decidida_por, motivo
             FROM repuesto_equivalentes WHERE repuesto_a = ?3 AND repuesto_b = ?4`,
          )
          .bind(...nueva, ...vieja, vuelta ? 1 : 0),
        db
          .prepare(
            `INSERT INTO repuesto_equivalente_maquinas (repuesto_a, repuesto_b, activo_id)
             SELECT ?1, ?2, activo_id FROM repuesto_equivalente_maquinas WHERE repuesto_a = ?3 AND repuesto_b = ?4`,
          )
          .bind(...nueva, ...vieja),
      ];
    }),
    db.prepare('DELETE FROM repuesto_equivalentes WHERE ?1 IN (repuesto_a, repuesto_b)').bind(quita),
    db.prepare('UPDATE repuestos SET precio = ? WHERE id = ?').bind(p.precio, queda),
    db.prepare('UPDATE repuestos SET activo = 0 WHERE id = ?').bind(quita),
    auditar(c, {
      accion: 'repuesto.juntar',
      modulo: 'almacen',
      objeto: `repuesto:${String(queda)}`,
      detalle: `${nota}. ${String(p.quita.existencias)} ${p.quita.unidad}`,
      motivo,
    }),
    db
      .prepare(
        `INSERT INTO repuesto_fusiones (queda_id, quita_id, motivo, resumen, precio_queda, precio_quita, creado, creado_por)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      )
      .bind(
        ...[queda, quita, motivo, JSON.stringify([{ que: 'Existencias', cuantos: p.quita.existencias }, ...p.pasa])],
        ...[p.queda.precio, p.quita.precio, nowStamp(), u.id],
      ),
  ]);
  return reply<'postAlmacenRepetidosJuntar'>(c, { id: (res.at(-1)!.results[0] as { id: number }).id }, 201);
});

/** No son el mismo: se dice en qué se diferencian y dejan de salir como repetidos. */
repetidos.post('/repetidos/distintos', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  requireCatalogoComun(c);
  const db = c.env.DB;
  const b = await readOpBody<'postAlmacenRepetidosDistintos'>(c);
  const id = optionalId(b.repuesto_id, 'Repuesto') ?? fail(400, 'Falta el repuesto');
  const motivo = text(b.motivo, 'en qué se diferencia', 300);
  const r = await db.prepare('UPDATE repuestos SET parecido_motivo = ? WHERE id = ?').bind(motivo, id).run();
  if (!r.meta.changes) fail(404, 'Ese repuesto no existe');
  return reply<'postAlmacenRepetidosDistintos'>(c, { ok: true });
});

/** Con qué se ha juntado un repuesto, y cuáles se han juntado en él, para su ficha. */
export async function juntadosDe(
  db: D1Database,
  id: number,
): Promise<Pick<OpResponse<'getAlmacenRepuestosById'>, 'juntado_en' | 'juntados'>> {
  const { results } = await db
    .prepare(
      `SELECT f.queda_id, f.quita_id, q.codigo AS queda_codigo, r.codigo AS quita_codigo,
         r.descripcion, f.motivo, f.creado, p.nombre AS quien
       FROM repuesto_fusiones f JOIN repuestos q ON q.id = f.queda_id JOIN repuestos r ON r.id = f.quita_id
         LEFT JOIN usuarios p ON p.id = f.creado_por
       WHERE f.queda_id = ?1 OR f.quita_id = ?1 ORDER BY f.id DESC`,
    )
    .bind(id)
    .all<{
      queda_id: number;
      quita_id: number;
      queda_codigo: string;
      quita_codigo: string;
      descripcion: string;
      motivo: string;
      creado: string;
      quien: string | null;
    }>();
  const en = results.find((f) => f.quita_id === id);
  return {
    juntado_en: en ? { id: en.queda_id, codigo: en.queda_codigo, motivo: en.motivo } : null,
    juntados: results
      .filter((f) => f.queda_id === id)
      .map((f) => ({
        ...{ id: f.quita_id, codigo: f.quita_codigo, descripcion: f.descripcion },
        ...{ motivo: f.motivo, creado: f.creado, quien: f.quien },
      })),
  };
}
