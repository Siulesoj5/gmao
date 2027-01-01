import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, requireCatalogoComun, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, optionalId, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { homologacionVigente } from '../domain/homologacion.ts';
import { nifSinPais, parejas } from '../domain/repetidos.ts';

/**
 * Juntar en uno dos proveedores que son la misma empresa (ADR 0187). Lo que está vivo (máquinas, contratos, órdenes
 * abiertas, pedidos sin recibir, papeles…) pasa al que se queda. Lo ya terminado no se toca: el que se quita sigue ahí,
 * de baja. Se monta en /api/proveedores, antes de la ficha.
 */
export const repetidos = new Hono<AppEnv>();
repetidos.use('/repetidos/*', conPermiso('proveedores.ver'));

type Ficha = {
  id: number;
  codigo: string;
  nombre: string;
  nif: string;
  contacto: string;
  telefono: string;
  email: string;
  web: string;
  direccion: string;
  plazo_entrega_dias: number | null;
  pedido_minimo: number | null;
  homologado: 0 | 1;
  homologado_hasta: string | null;
  activo: 0 | 1;
  juntado: 0 | 1;
};
const FICHA = `SELECT p.id, p.codigo, p.nombre, p.nif, p.contacto, p.telefono, p.email, p.web, p.direccion,
    p.plazo_entrega_dias, p.pedido_minimo, p.homologado, p.homologado_hasta, p.activo,
    EXISTS (SELECT 1 FROM proveedor_fusiones f WHERE f.quita_id = p.id) AS juntado
  FROM proveedores p`;
const corta = (f: Ficha) => ({
  ...{ id: f.id, codigo: f.codigo, nombre: f.nombre, nif: f.nif },
  ...{ telefono: f.telefono, email: f.email, web: f.web },
});

function puedeJuntar(c: Context<AppEnv>): void {
  requirePermiso(c, 'catalogos.gestionar');
  requireCatalogoComun(c);
}

repetidos.get('/repetidos', async (c) => {
  requirePermiso(c, 'catalogos.gestionar');
  const db = c.env.DB;
  const [fichas, separadas] = await Promise.all([
    db.prepare(`${FICHA} WHERE p.activo = 1 ORDER BY p.id`).all<Ficha>(),
    db.prepare('SELECT a_id, b_id FROM proveedor_distintos').all<{ a_id: number; b_id: number }>(),
  ]);
  const todas = parejas(fichas.results, separadas.results);
  return reply<'getProveedoresRepetidos'>(c, {
    total: todas.length,
    parejas: todas.slice(0, 100).map((p) => ({ a: corta(p.a), b: corta(p.b), porque: p.porque })),
  });
});

const ABIERTAS = `(SELECT id FROM ordenes WHERE estado NOT IN ('cerrada', 'cancelada'))`;
const SIN_DECIDIR = `(SELECT id FROM solicitudes_compra WHERE estado IN ('pendiente', 'aprobada'))`;
interface Vivo {
  tabla: string;
  /** Además de ser del que se quita. */
  donde?: string;
  columna?: string;
  /** Lo demás que cambia: quien tuviera la ficha abierta no puede guardar encima la de antes. */
  mas?: string;
  nombre?: string;
  /** Con un índice único: si el que se queda ya lo tiene, sobra. */
  unico?: true;
}
/** Lo que pasa al que se queda. Lo terminado, cerrado, cancelado o decidido se queda como estaba. */
const VIVO: Vivo[] = [
  ...[
    { tabla: 'activos', donde: "estado <> 'baja'", mas: 'version = version + 1', nombre: 'Máquinas que lleva' },
    { tabla: 'activos', columna: 'vendedor_id', donde: "estado <> 'baja'", mas: 'version = version + 1' },
    { tabla: 'coberturas', donde: "estado <> 'terminada'", nombre: 'Contratos y garantías' },
    { tabla: 'ordenes', donde: `id IN ${ABIERTAS}`, nombre: 'Órdenes abiertas' },
    { tabla: 'visitas_proveedor', donde: "estado IN ('propuesta', 'confirmada')", nombre: 'Visitas por hacer' },
    { tabla: 'ofertas', donde: `orden_id IN ${ABIERTAS}`, nombre: 'Ofertas de órdenes abiertas' },
    { tabla: 'orden_recepciones', donde: `orden_id IN ${ABIERTAS}` },
  ],
  {
    tabla: 'orden_materiales_proveedor',
    donde: `(orden_id IN ${ABIERTAS} OR (que IN ('deja', 'se_lleva') AND vuelto IS NULL))`,
    nombre: 'Material que se ha llevado o ha dejado',
  },
  ...[
    { tabla: 'planes', nombre: 'Planes de mantenimiento' },
    { tabla: 'repuestos', nombre: 'Repuestos de los que es el habitual' },
    { tabla: 'pedidos', donde: "estado IN ('borrador', 'pedido', 'parcial')", nombre: 'Pedidos sin recibir' },
    { tabla: 'ofertas_material', donde: `solicitud_id IN ${SIN_DECIDIR}`, nombre: 'Ofertas de material' },
    { tabla: 'reparaciones_material', donde: "estado NOT IN ('apta', 'baja')", nombre: 'Piezas que está arreglando' },
    { tabla: 'almacenes', columna: 'propietario_id', nombre: 'Almacenes con material suyo' },
    { tabla: 'activo_salidas', donde: 'vuelta IS NULL', nombre: 'Máquinas que tiene fuera' },
    { tabla: 'no_conformidades', donde: "estado = 'abierta'", nombre: 'No conformidades abiertas' },
    { tabla: 'no_conformidad_reclamaciones', donde: "estado = 'pendiente'", nombre: 'Reclamaciones sin contestar' },
    {
      tabla: 'calidad_auditorias',
      donde: "estado NOT IN ('cerrada', 'cancelada')",
      nombre: 'Auditorías sin cerrar',
    },
    { tabla: 'proveedor_personas', nombre: 'Personas suyas' },
    { tabla: 'proveedor_papeles', nombre: 'Papeles' },
  ],
  { tabla: 'repuesto_proveedores', nombre: 'Repuestos que vende', unico: true },
  { tabla: 'marca_proveedores', nombre: 'Marcas que lleva', unico: true },
  { tabla: 'proveedor_alcance', nombre: 'Máquinas que puede atender', unico: true },
];
const suyo = (v: Vivo) => `${v.tabla} WHERE ${v.columna ?? 'proveedor_id'} = ?2${v.donde ? ` AND ${v.donde}` : ''}`;

/** Lo que le falta al que se queda y sí tiene el otro. */
const DATOS = {
  ...{ nif: 'NIF', contacto: 'persona de contacto', telefono: 'teléfono', email: 'correo', web: 'web' },
  ...{ direccion: 'dirección', plazo_entrega_dias: 'plazo de entrega', pedido_minimo: 'pedido mínimo' },
} as const;
const CLAVES = Object.keys(DATOS) as (keyof typeof DATOS)[];
const vacio = (v: unknown) => v === null || v === '';

interface Previa {
  queda: Ficha;
  quita: Ficha;
  impide: string[];
  pasa: { que: string; cuantos: number }[];
  completa: (keyof typeof DATOS)[];
  ojo: string[];
}

/** Lo que pasaría al juntarlos. No cambia nada. */
async function previa(db: D1Database, quedaId: number, quitaId: number): Promise<Previa> {
  if (quedaId === quitaId) fail(400, 'Son el mismo proveedor: elige dos distintos');
  const [fichas, cuentas, otros] = await Promise.all([
    db.prepare(`${FICHA} WHERE p.id IN (?, ?)`).bind(quedaId, quitaId).all<Ficha>(),
    db
      .prepare(`SELECT ?1 AS queda, ${VIVO.map((v, i) => `(SELECT COUNT(*) FROM ${suyo(v)}) AS n${i}`).join(', ')}`)
      .bind(quedaId, quitaId)
      .first<Record<string, number>>(),
    db
      .prepare(
        `SELECT
           EXISTS (SELECT 1 FROM valoraciones WHERE proveedor_id IN (?1, ?2) AND estado = 'propuesta') AS valoracion,
           EXISTS (SELECT 1 FROM externalizacion_revisiones WHERE proveedor_id IN (?1, ?2) AND estado = 'propuesta') AS revision,
           (SELECT group_concat(DISTINCT x.orden_id) FROM ofertas x JOIN ofertas y ON y.orden_id = x.orden_id AND y.proveedor_id = ?1
             WHERE x.proveedor_id = ?2 AND x.orden_id IN ${ABIERTAS}) AS ordenes,
           EXISTS (SELECT 1 FROM ofertas_material x JOIN ofertas_material y ON y.solicitud_id = x.solicitud_id AND y.proveedor_id = ?1
             WHERE x.proveedor_id = ?2 AND x.solicitud_id IN ${SIN_DECIDIR}) AS solicitudes,
           (SELECT recomendacion FROM valoraciones WHERE proveedor_id = ?2 AND estado = 'aprobada' ORDER BY hasta DESC, id DESC LIMIT 1) AS nota,
           EXISTS (SELECT 1 FROM proveedor_alcance x JOIN proveedor_alcance y ON y.proveedor_id = ?1
               AND y.organizacion_id = x.organizacion_id AND y.activo_id IS x.activo_id AND y.clase_id IS x.clase_id
               AND lower(y.fabricante) = lower(x.fabricante) AND lower(y.modelo) = lower(x.modelo)
               AND y.especialidad = x.especialidad
             WHERE x.proveedor_id = ?2 AND x.trato <> y.trato) AS alcance`,
      )
      .bind(quedaId, quitaId)
      .first<{
        valoracion: 0 | 1;
        revision: 0 | 1;
        ordenes: string | null;
        solicitudes: 0 | 1;
        nota: string | null;
        alcance: 0 | 1;
      }>(),
  ]);
  const ficha = (id: number) => fichas.results.find((f) => f.id === id) ?? fail(404, 'Ese proveedor no existe');
  const queda = ficha(quedaId);
  const quita = ficha(quitaId);
  const o = otros!;
  const hoy = nowStamp().slice(0, 10);
  const [nifA, nifB] = [nifSinPais(queda.nif), nifSinPais(quita.nif)];
  const sinHomologar = !homologacionVigente(quita, hoy) && homologacionVigente(queda, hoy);
  return {
    queda,
    quita,
    impide: [
      ...(queda.juntado || quita.juntado
        ? [`${queda.juntado ? queda.nombre : quita.nombre} ya se juntó con otro: usa el que quedó`]
        : []),
      ...(queda.activo ? [] : [`${queda.nombre} está de baja: no puede ser el que se queda`]),
      ...(nifA && nifB && nifA !== nifB ? [`Tienen NIF distinto (${nifA} y ${nifB}): son dos empresas`] : []),
      ...(o.valoracion ? ['Hay una valoración propuesta de uno de los dos: decídela antes'] : []),
      ...(o.revision ? ['Hay una revisión de si compensa sin decidir: decídela antes'] : []),
      ...(o.ordenes ? [`Los dos tienen oferta en la orden ${o.ordenes.replaceAll(',', ', ')}: decídela antes`] : []),
      ...(o.solicitudes ? ['Los dos tienen oferta en una misma solicitud de compra: decídela antes'] : []),
    ],
    pasa: VIVO.flatMap((v, i) => {
      const cuantos = cuentas![`n${String(i)}`] ?? 0;
      return v.nombre && cuantos ? [{ que: v.nombre, cuantos }] : [];
    }),
    completa: CLAVES.filter((k) => vacio(queda[k]) && !vacio(quita[k])),
    ojo: [
      ...(sinHomologar
        ? [`${quita.nombre} no tiene la homologación en regla y ${queda.nombre} sí: queda la de ${queda.nombre}`]
        : []),
      ...(o.nota && o.nota !== 'mantener'
        ? [`La última valoración de ${quita.nombre} no era «mantener»: se queda en su ficha, míralo`]
        : []),
      ...(o.alcance ? [`No dicen lo mismo de qué máquinas pueden atender: queda lo de ${queda.nombre}`] : []),
    ],
  };
}

repetidos.get('/repetidos/juntar', async (c) => {
  puedeJuntar(c);
  const dos = (k: string) =>
    optionalId(Number(c.req.query(k)) || null, 'Proveedor') ?? fail(400, 'Faltan los proveedores');
  const p = await previa(c.env.DB, dos('queda'), dos('quita'));
  return reply<'getProveedoresRepetidosJuntar'>(c, {
    ...p,
    ...{ queda: corta(p.queda), quita: corta(p.quita), completa: p.completa.map((k) => DATOS[k]) },
  });
});

repetidos.post('/repetidos/juntar', async (c) => {
  puedeJuntar(c);
  const db = c.env.DB;
  const u = c.get('user');
  const b = await readOpBody<'postProveedoresRepetidosJuntar'>(c);
  const queda = optionalId(b.queda_id, 'Proveedor') ?? fail(400, 'Falta el que se queda');
  const quita = optionalId(b.quita_id, 'Proveedor') ?? fail(400, 'Falta el que se quita');
  const motivo = text(b.motivo, 'por qué son el mismo', 300);
  const p = await previa(db, queda, quita);
  if (p.impide.length) fail(409, p.impide.join('. '));
  const a = (sql: string) => db.prepare(sql).bind(queda, quita);
  const res = await db.batch([
    // Mientras se miraba, nadie ha juntado, dado de baja ni cambiado el NIF de ninguno.
    exigir(
      db,
      `NOT EXISTS (SELECT 1 FROM proveedor_fusiones WHERE quita_id IN (?1, ?2))
       AND (SELECT activo || nif FROM proveedores WHERE id = ?1) = '1' || ?3
       AND (SELECT nif FROM proveedores WHERE id = ?2) = ?4`,
      ...[queda, quita, p.queda.nif, p.quita.nif],
    ),
    // El habitual de cada repuesto lo sigue siendo, aunque su fila sobre porque el que se queda ya la tenía.
    a(`UPDATE repuesto_proveedores SET habitual = 1 WHERE proveedor_id = ?1 AND id IN (
         SELECT min(y.id) FROM repuesto_proveedores x JOIN repuesto_proveedores y ON y.repuesto_id = x.repuesto_id
            AND y.proveedor_id = ?1 AND lower(y.marca) = lower(x.marca)
            AND lower(y.referencia_fabricante) = lower(x.referencia_fabricante)
          WHERE x.proveedor_id = ?2 AND x.habitual = 1 GROUP BY x.repuesto_id)`),
    ...VIVO.flatMap((v) => {
      const columna = v.columna ?? 'proveedor_id';
      const [tabla, donde] = suyo(v).split(/ WHERE (.*)/s) as [string, string];
      return [
        a(
          `UPDATE ${v.unico ? 'OR IGNORE ' : ''}${tabla} SET ${columna} = ?1${v.mas ? `, ${v.mas}` : ''} WHERE ${donde}`,
        ),
        ...(v.unico ? [a(`DELETE FROM ${suyo(v)}`)] : []),
      ];
    }),
    db
      .prepare(
        `UPDATE proveedores SET ${CLAVES.map((k) => `${k} = q.${k}`).join(', ')}
         FROM (SELECT ${CLAVES.map((k) => `COALESCE(NULLIF(x.${k}, ''), y.${k}) AS ${k}`).join(', ')}
           FROM proveedores x JOIN proveedores y ON y.id = ?2 WHERE x.id = ?1) q WHERE proveedores.id = ?1`,
      )
      .bind(queda, quita),
    db.prepare('UPDATE proveedores SET activo = 0 WHERE id = ?').bind(quita),
    auditar(c, {
      ...{ accion: 'proveedor.juntar', modulo: 'proveedores', objeto: `proveedor:${String(queda)}`, motivo },
      detalle: `${p.quita.nombre} (${p.quita.codigo}) pasa a ser ${p.queda.nombre} (${p.queda.codigo})`,
    }),
    db
      .prepare(
        `INSERT INTO proveedor_fusiones (queda_id, quita_id, motivo, resumen, creado, creado_por)
         VALUES (?, ?, ?, ?, ?, ?) RETURNING id`,
      )
      .bind(queda, quita, motivo, JSON.stringify(p.pasa), nowStamp(), u.id),
  ]);
  return reply<'postProveedoresRepetidosJuntar'>(c, { id: (res.at(-1)!.results[0] as { id: number }).id }, 201);
});

/** Son dos empresas: se dice por qué y la pareja deja de salir. */
repetidos.post('/repetidos/distintos', async (c) => {
  puedeJuntar(c);
  const db = c.env.DB;
  const b = await readOpBody<'postProveedoresRepetidosDistintos'>(c);
  const dos = [b.a_id, b.b_id].map((v) => optionalId(v, 'Proveedor') ?? fail(400, 'Falta un proveedor'));
  const [x, y] = dos.sort((m, n) => m - n) as [number, number];
  if (x === y) fail(400, 'Son el mismo proveedor: elige dos distintos');
  const motivo = text(b.motivo, 'por qué no son el mismo', 300);
  const hay = await db
    .prepare('SELECT COUNT(*) AS n FROM proveedores WHERE id IN (?, ?)')
    .bind(x, y)
    .first<{ n: number }>();
  if (hay!.n !== 2) fail(404, 'Ese proveedor no existe');
  await db
    .prepare(
      `INSERT INTO proveedor_distintos (a_id, b_id, motivo, creado, creado_por) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (a_id, b_id) DO UPDATE SET motivo = excluded.motivo, creado = excluded.creado,
         creado_por = excluded.creado_por`,
    )
    .bind(x, y, motivo, nowStamp(), c.get('user').id)
    .run();
  return reply<'postProveedoresRepetidosDistintos'>(c, { ok: true });
});

/** Con cuál se ha juntado un proveedor, y cuáles se han juntado en él, para su ficha. */
export async function juntadosDe(
  db: D1Database,
  id: number,
): Promise<Pick<OpResponse<'getProveedoresById'>, 'juntado_en' | 'juntados'>> {
  const { results } = await db
    .prepare(
      `SELECT f.queda_id, f.quita_id, q.nombre AS queda, r.nombre AS quita, f.motivo, f.creado, p.nombre AS quien
       FROM proveedor_fusiones f JOIN proveedores q ON q.id = f.queda_id JOIN proveedores r ON r.id = f.quita_id
         LEFT JOIN usuarios p ON p.id = f.creado_por
       WHERE f.queda_id = ?1 OR f.quita_id = ?1 ORDER BY f.id DESC`,
    )
    .bind(id)
    .all<{
      queda_id: number;
      quita_id: number;
      queda: string;
      quita: string;
      motivo: string;
      creado: string;
      quien: string | null;
    }>();
  const en = results.find((f) => f.quita_id === id);
  return {
    juntado_en: en ? { id: en.queda_id, nombre: en.queda, motivo: en.motivo } : null,
    juntados: results
      .filter((f) => f.queda_id === id)
      .map((f) => ({ id: f.quita_id, nombre: f.quita, motivo: f.motivo, creado: f.creado, quien: f.quien })),
  };
}

/** Él y los que se han juntado en él, directamente o antes, para que sus cifras cuenten todo lo que hizo la empresa. */
export const CON_LOS_SUYOS = `(WITH RECURSIVE s(id) AS (SELECT ? UNION
    SELECT f.quita_id FROM s JOIN proveedor_fusiones f ON f.queda_id = s.id) SELECT id FROM s)`;
