import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { enPrueba, orgDe, requireCatalogoComun, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { type Campo, leerCampos, leerValor, mismoDato, type TipoCampo } from '../../activos/domain/tecnica.ts';

/**
 * Las características que se piden a cada familia de repuestos (diámetro, tensión, rosca…), las de cada repuesto y la
 * comparación de los de una misma familia (ADR 0189). Se monta en /api/almacen, que ya comprueba que se pueda ver.
 */
export const caracteristicas = new Hono<AppEnv>();

/** Como los de las máquinas, y además si no puede faltar. */
type Pedida = Campo & { obligatorio: boolean };
interface Puesta {
  clave: string;
  tipo: TipoCampo;
  unidad: string;
  nombre: string;
  valor: string;
}

async function pedidasA(db: D1Database, familia: string | null): Promise<{ version: number; campos: Pedida[] }> {
  const p = await db
    .prepare('SELECT version, campos FROM familia_caracteristicas WHERE familia = ? ORDER BY version DESC LIMIT 1')
    .bind(familia)
    .first<{ version: number; campos: string }>();
  return p ? { version: p.version, campos: JSON.parse(p.campos) as Pedida[] } : { version: 0, campos: [] };
}

const leerPedidas = (v: unknown): Pedida[] =>
  Array.isArray(v) && !v.length
    ? []
    : leerCampos(v).map((x, i) => ({ ...x, obligatorio: (v as { obligatorio?: unknown }[])[i]!.obligatorio === true }));

const familiaDe = async (c: Context<AppEnv>): Promise<{ codigo: string; nombre: string }> =>
  (await c.env.DB.prepare('SELECT codigo, nombre FROM familias_repuesto WHERE codigo = ?')
    .bind(c.req.param('familia') ?? '')
    .first<{ codigo: string; nombre: string }>()) ?? fail(404, 'Esa familia no existe');

function puedeCambiar(c: Context<AppEnv>): void {
  requirePermiso(c, 'catalogos.gestionar');
  requireCatalogoComun(c);
}

caracteristicas.get('/familias', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT f.codigo, f.nombre, COALESCE(n.articulos, 0) AS articulos
     FROM familias_repuesto f
       LEFT JOIN (SELECT familia, COUNT(*) AS articulos FROM repuestos WHERE activo = 1 GROUP BY familia) n
         ON n.familia = f.codigo
     WHERE f.activo = 1 OR n.articulos > 0 ORDER BY f.nombre`,
  ).all<{ codigo: string; nombre: string; articulos: number }>();
  return reply<'getAlmacenFamilias'>(c, results);
});

caracteristicas.get('/familias/:familia/caracteristicas', async (c) => {
  const f = await familiaDe(c);
  const u = c.get('user');
  return reply<'getAlmacenFamiliasByFamiliaCaracteristicas'>(c, {
    ...(await pedidasA(c.env.DB, f.codigo)),
    puede_cambiar: tiene(u, 'catalogos.gestionar') && !enPrueba(u) && !u.derecho.ficticia,
  });
});

/** Las que dejarían de pedirse así y en cuántos repuestos están puestas. */
caracteristicas.post('/familias/:familia/caracteristicas/impacto', async (c) => {
  puedeCambiar(c);
  const db = c.env.DB;
  const f = await familiaDe(c);
  const despues = leerPedidas((await readOpBody<'postAlmacenFamiliasByFamiliaCaracteristicasImpacto'>(c)).campos);
  const { campos: antes } = await pedidasA(db, f.codigo);
  const { results } = await db
    .prepare(
      `SELECT x.clave, x.tipo, x.unidad, COUNT(*) AS articulos FROM repuestos r
         JOIN repuesto_caracteristicas x ON x.repuesto_id = r.id
       WHERE r.familia = ? GROUP BY x.clave, x.tipo, x.unidad`,
    )
    .bind(f.codigo)
    .all<{ clave: string; tipo: TipoCampo; unidad: string; articulos: number }>();
  return reply<'postAlmacenFamiliasByFamiliaCaracteristicasImpacto'>(
    c,
    antes
      .filter((x) => !despues.some((y) => mismoDato(x, y)))
      .map((x) => ({
        nombre: x.nombre,
        cambia: despues.some((y) => y.clave === x.clave),
        articulos: results.find((r) => mismoDato(r, x))?.articulos ?? 0,
      })),
  );
});

/** Guarda otra versión. Lo ya puesto en los repuestos no se borra ni se convierte. */
caracteristicas.put('/familias/:familia/caracteristicas', async (c) => {
  puedeCambiar(c);
  const db = c.env.DB;
  const f = await familiaDe(c);
  const b = await readOpBody<'putAlmacenFamiliasByFamiliaCaracteristicas'>(c);
  const campos = leerPedidas(b.campos);
  const motivo = text(b.motivo, 'por qué se cambia', 300);
  const { version } = await pedidasA(db, f.codigo);
  if (b.version !== version) fail(409, 'Otra persona ha cambiado esta lista: ábrela otra vez');
  await db.batch([
    exigir(
      db,
      '(SELECT COALESCE(MAX(version), 0) FROM familia_caracteristicas WHERE familia = ?) = ?',
      ...[f.codigo, version],
    ),
    db
      .prepare(
        'INSERT INTO familia_caracteristicas (familia, version, campos, motivo, usuario_id, creado) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .bind(f.codigo, version + 1, JSON.stringify(campos), motivo, c.get('user').id, nowStamp()),
    auditar(c, {
      ...{ accion: 'repuesto.familia', modulo: 'almacen', objeto: `familia:${f.codigo}`, motivo },
      detalle: `${f.nombre}: versión ${String(version + 1)}, ${String(campos.length)} características`,
    }),
  ]);
  return reply<'putAlmacenFamiliasByFamiliaCaracteristicas'>(c, { ok: true });
});

/** Los repuestos de una familia con sus características, para compararlos. */
caracteristicas.get('/familias/:familia/articulos', async (c) => {
  const db = c.env.DB;
  const f = await familiaDe(c);
  const [p, articulos, puestas] = await Promise.all([
    pedidasA(db, f.codigo),
    db
      .prepare(
        `SELECT r.id, r.codigo, r.descripcion, r.fabricante, r.referencia_fabricante, r.clase, r.control, r.unidad,
           r.precio, COALESCE((SELECT SUM(e.cantidad) FROM existencias e JOIN almacenes a ON a.id = e.almacen_id
             WHERE e.repuesto_id = r.id AND a.organizacion_id = ?), 0) AS existencias
         FROM repuestos r WHERE r.familia = ? AND r.activo = 1 ORDER BY r.codigo`,
      )
      .bind(orgDe(c.get('user')), f.codigo)
      .all<{
        id: number;
        codigo: string;
        descripcion: string;
        fabricante: string;
        referencia_fabricante: string;
        clase: string;
        control: string;
        unidad: string;
        precio: number;
        existencias: number;
      }>(),
    db
      .prepare(
        `SELECT x.repuesto_id, x.clave, x.tipo, x.unidad, x.nombre, x.valor FROM repuestos r
           JOIN repuesto_caracteristicas x ON x.repuesto_id = r.id WHERE r.familia = ? AND r.activo = 1`,
      )
      .bind(f.codigo)
      .all<Puesta & { repuesto_id: number }>(),
  ]);
  // Solo lo que se pide ahora: lo que está en otra unidad no se puede comparar.
  const valores = new Map<number, Record<string, string>>();
  for (const v of puestas.results)
    if (p.campos.some((x) => mismoDato(x, v)))
      valores.set(v.repuesto_id, { ...valores.get(v.repuesto_id), [v.clave]: v.valor });
  return reply<'getAlmacenFamiliasByFamiliaArticulos'>(c, {
    nombre: f.nombre,
    campos: p.campos,
    articulos: articulos.results.map((r) => {
      const suyas = valores.get(r.id) ?? {};
      return {
        ...r,
        valores: Object.entries(suyas).map(([clave, valor]) => ({ clave, valor })),
        faltan: p.campos.filter((x) => x.obligatorio && suyas[x.clave] === undefined).length,
      };
    }),
  });
});

async function repuesto(c: Context<AppEnv>) {
  const db = c.env.DB;
  const r =
    (await db
      .prepare(
        `SELECT r.id, r.codigo, r.familia, f.nombre AS familia_nombre
         FROM repuestos r LEFT JOIN familias_repuesto f ON f.codigo = r.familia WHERE r.id = ?`,
      )
      .bind(param(c))
      .first<{ id: number; codigo: string; familia: string | null; familia_nombre: string | null }>()) ??
    fail(404, 'Ese repuesto no existe');
  const [p, puestas] = await Promise.all([
    pedidasA(db, r.familia),
    db
      .prepare('SELECT clave, tipo, unidad, nombre, valor FROM repuesto_caracteristicas WHERE repuesto_id = ?')
      .bind(r.id)
      .all<Puesta>(),
  ]);
  return { r, p, puestas: puestas.results };
}

caracteristicas.get('/repuestos/:id/caracteristicas', async (c) => {
  const { r, p, puestas } = await repuesto(c);
  return reply<'getAlmacenRepuestosByIdCaracteristicas'>(c, {
    familia: r.familia,
    familia_nombre: r.familia_nombre,
    version: p.version,
    campos: p.campos.map((x) => ({ ...x, valor: puestas.find((v) => mismoDato(v, x))?.valor ?? null })),
    anteriores: puestas
      .filter((v) => !p.campos.some((x) => mismoDato(x, v)))
      .map(({ nombre, tipo, unidad, valor }) => ({ nombre, tipo, unidad, valor })),
  });
});

/** Cambia las que llegan. Una vacía se quita, salvo que no pueda faltar y ya estuviera puesta. */
caracteristicas.put('/repuestos/:id/caracteristicas', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  requireCatalogoComun(c);
  const db = c.env.DB;
  const { r, p, puestas } = await repuesto(c);
  const b = await readOpBody<'putAlmacenRepuestosByIdCaracteristicas'>(c);
  if (b.familia !== r.familia || b.version !== p.version)
    fail(409, 'Han cambiado las características que se piden: ábrelo otra vez');
  if (!Array.isArray(b.valores)) return fail(400, 'Faltan las características');
  const cambios: { x: Pedida; antes: string | null; despues: string | null }[] = [];
  for (const v of b.valores) {
    const x = p.campos.find((y) => y.clave === v?.clave) ?? fail(400, 'Esa característica no se pide a esta familia');
    const antes = puestas.find((y) => mismoDato(y, x))?.valor ?? null;
    // Lo que no cambia no se vuelve a comprobar: lo que se pide puede ser ahora más estricto.
    if ((v.valor ?? '') === (antes ?? '')) continue;
    const despues = v.valor ? leerValor(x, v.valor) : null;
    if (despues === null && x.obligatorio) fail(400, `«${x.nombre}» no puede quedarse vacío`);
    if (despues !== antes) cambios.push({ x, antes, despues });
  }
  if (cambios.length)
    await db.batch([
      exigir(
        db,
        '(SELECT COALESCE(MAX(version), 0) FROM familia_caracteristicas WHERE familia = (SELECT familia FROM repuestos WHERE id = ?)) = ?',
        ...[r.id, p.version],
      ),
      ...cambios.map(({ x, despues }) =>
        despues === null
          ? db
              .prepare(
                'DELETE FROM repuesto_caracteristicas WHERE repuesto_id = ? AND clave = ? AND tipo = ? AND unidad = ?',
              )
              .bind(r.id, x.clave, x.tipo, x.unidad)
          : db
              .prepare(
                `INSERT OR REPLACE INTO repuesto_caracteristicas
                   (repuesto_id, clave, tipo, unidad, nombre, valor, usuario_id, actualizado)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
              )
              .bind(r.id, x.clave, x.tipo, x.unidad, x.nombre, despues, c.get('user').id, nowStamp()),
      ),
      auditar(c, {
        ...{ accion: 'repuesto.caracteristicas', modulo: 'almacen', objeto: `repuesto:${String(r.id)}` },
        detalle: `${r.codigo}: ${cambios.map((k) => `${k.x.nombre} ${k.antes ?? '—'} → ${k.despues ?? '—'}`).join(', ')}`,
      }),
    ]);
  return reply<'putAlmacenRepuestosByIdCaracteristicas'>(c, { ok: true });
});
