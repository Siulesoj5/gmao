import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, requireCatalogoComun, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { diferencias } from '../../../shared/cambios.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { flag, oneOf, optionalDate, optionalId, optionalText, param, text } from '../../../shared/http.ts';
import { filtroDocumentos } from '../../documentos/infra/acceso.ts';
import { comprobarProveedor } from '../../proveedores/infra/http.ts';
import { normalizar } from '../domain/normalizar.ts';

/**
 * Las marcas: una ficha por marca, con todas las formas de escribirla, la empresa que la fabrica y los proveedores que
 * la venden, la representan o la reparan. Las fichas de máquinas y repuestos siguen guardando el texto que se escribió:
 * se sabe de qué marca son por cualquiera de sus nombres. Son comunes a toda la instalación. En /api/marcas.
 */
export const marcas = new Hono<AppEnv>();

const RELACIONES = ['fabricante', 'distribuidor', 'representante', 'servicio_tecnico'] as const;
type Leidas = OpResponse<'getMarcas'>;
type Marca = Leidas['marcas'][number];
const CUENTAS = ['maquinas', 'repuestos', 'modelos', 'documentos'] as const;

/** Todos los nombres de la marca de un texto escrito en una ficha, para encontrarla por cualquiera de ellos. */
export const sqlNombresMarca = (columna: string) =>
  `COALESCE((SELECT group_concat(n.nombre, ' ') FROM marca_nombres k JOIN marca_nombres n ON n.marca_id = k.marca_id
    WHERE k.clave = lower(trim(${columna}))), '')`;

function requireVer(c: Context<AppEnv>) {
  const u = c.get('user');
  if (!tiene(u, 'activos.ver') && !tiene(u, 'almacen.ver')) fail(403, 'No tienes permiso para ver las marcas');
  return u;
}
function requireCambiar(c: Context<AppEnv>) {
  requirePermiso(c, 'catalogos.gestionar');
  requireCatalogoComun(c);
  return c.get('user');
}

marcas.get('/', async (c) => {
  const u = requireVer(c);
  const db = c.env.DB;
  const contar = (desde: string, columna: string, donde: string) =>
    db.prepare(
      `SELECT ${columna} AS texto, COUNT(*) AS n FROM ${desde} WHERE ${donde} AND ${columna} <> '' GROUP BY ${columna}`,
    );
  const nada = db.prepare("SELECT '' AS texto, 0 AS n WHERE 0");
  const [fichas, nombres, proveedores, ...cuentas] = await db.batch([
    db.prepare(
      `SELECT x.id, x.nombre, x.empresa, x.pais, x.web, x.notas, x.activo, x.sustituida_por AS sustituida_por_id,
         y.nombre AS sustituida_por FROM marcas x LEFT JOIN marcas y ON y.id = x.sustituida_por`,
    ),
    db.prepare('SELECT marca_id, nombre FROM marca_nombres ORDER BY clave'),
    tiene(u, 'proveedores.ver')
      ? db.prepare(
          `SELECT x.marca_id, x.proveedor_id, p.nombre AS proveedor, x.relacion, x.desde, x.hasta FROM marca_proveedores x
           JOIN proveedores p ON p.id = x.proveedor_id ORDER BY p.nombre, x.relacion`,
        )
      : nada,
    tiene(u, 'activos.ver') ? contar('activos a', 'a.fabricante', filtroActivos(u)) : nada,
    tiene(u, 'almacen.ver') ? contar('repuestos r', 'r.fabricante', 'r.activo = 1') : nada,
    tiene(u, 'activos.ver') ? contar('modelos_maquina m', 'm.fabricante', '1 = 1') : nada,
    tiene(u, 'documentos.ver') ? contar('documentos d', 'd.fabricante', filtroDocumentos(u)) : nada,
  ]);
  const suyos = nombres!.results as { marca_id: number; nombre: string }[];
  const venden = proveedores!.results as ({ marca_id: number } & Marca['proveedores'][number])[];
  const cero = () => ({ maquinas: 0, repuestos: 0, modelos: 0, documentos: 0 });
  const lista: Marca[] = (fichas!.results as Omit<Marca, 'nombres' | 'proveedores' | (typeof CUENTAS)[number]>[])
    .map((m) => ({
      ...m,
      nombres: suyos.filter((n) => n.marca_id === m.id && n.nombre !== m.nombre).map((n) => n.nombre),
      proveedores: venden
        .filter((p) => p.marca_id === m.id)
        .map((p) => ({
          ...{ proveedor_id: p.proveedor_id, proveedor: p.proveedor, relacion: p.relacion },
          ...{ desde: p.desde, hasta: p.hasta },
        })),
      ...cero(),
    }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const de = new Map<string, Marca>();
  for (const m of lista)
    if (m.sustituida_por_id === null) for (const n of [m.nombre, ...m.nombres]) de.set(normalizar(n), m);
  const sueltas = new Map<string, Leidas['sin_ficha'][number]>();
  CUENTAS.forEach((que, i) => {
    for (const { texto, n } of cuentas[i]!.results as { texto: string; n: number }[]) {
      const k = normalizar(texto);
      if (!k) continue;
      let x: { [K in (typeof CUENTAS)[number]]: number } | undefined = de.get(k) ?? sueltas.get(k);
      if (!x) {
        const nueva = { nombre: texto.trim(), parecida: parecida(k, lista), ...cero() };
        sueltas.set(k, nueva);
        x = nueva;
      }
      x[que] += n;
    }
  });
  return reply<'getMarcas'>(c, {
    puede_cambiar: tiene(u, 'catalogos.gestionar'),
    marcas: lista,
    sin_ficha: [...sueltas.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
  });
});

/** La marca a la que se parece un nombre: uno empieza por el otro sin contar los espacios («S.K.F.», «SKF Ibérica»). */
function parecida(k: string, lista: readonly Marca[]): { id: number; nombre: string } | null {
  const a = k.replaceAll(' ', '');
  const m = lista.find(
    (x) =>
      x.sustituida_por_id === null &&
      [x.nombre, ...x.nombres].some((n) => {
        const b = normalizar(n).replaceAll(' ', '');
        return Math.min(a.length, b.length) >= 3 && (a.startsWith(b) || b.startsWith(a));
      }),
  );
  return m ? { id: m.id, nombre: m.nombre } : null;
}

/** Lo que llega del formulario, comprobado. Ninguno de sus nombres puede ser de otra marca. */
async function leer(db: D1Database, b: Record<string, unknown>, id: number | null) {
  const nombre = text(b.nombre, 'el nombre de la marca', 120);
  if (b.nombres !== undefined && (!Array.isArray(b.nombres) || b.nombres.length > 20))
    fail(400, 'Como mucho, veinte formas de escribirla');
  const nombres = new Map<string, string>();
  for (const x of [nombre, ...((b.nombres as unknown[] | undefined) ?? [])]) {
    const n = text(x, 'el nombre', 120);
    const k = normalizar(n);
    if (!k) fail(400, `«${n}» no tiene letras ni números`);
    if (!nombres.has(n.toLowerCase())) nombres.set(n.toLowerCase(), n);
  }
  const { results: otros } = await db
    .prepare(
      `SELECT n.nombre, m.nombre AS marca FROM marca_nombres n JOIN marcas m ON m.id = n.marca_id
       WHERE n.marca_id IS NOT ?`,
    )
    .bind(id)
    .all<{ nombre: string; marca: string }>();
  for (const n of nombres.values()) {
    const de = otros.find((o) => normalizar(o.nombre) === normalizar(n));
    if (de) fail(409, `«${n}» ya es una forma de escribir «${de.marca}»`);
  }
  if (b.proveedores !== undefined && (!Array.isArray(b.proveedores) || b.proveedores.length > 30))
    fail(400, 'Como mucho, treinta proveedores');
  const proveedores = [];
  const puestos = new Set<string>();
  for (const p of (b.proveedores as Record<string, unknown>[] | undefined) ?? []) {
    const x = {
      proveedor_id: optionalId(p?.proveedor_id, 'Proveedor') ?? fail(400, 'Falta el proveedor'),
      relacion: oneOf(p?.relacion, RELACIONES, 'Qué hace con la marca'),
      desde: optionalDate(p?.desde, 'Desde'),
      hasta: optionalDate(p?.hasta, 'Hasta'),
    };
    await comprobarProveedor(db, x.proveedor_id);
    if (x.desde && x.hasta && x.hasta < x.desde) fail(400, 'El último día no puede ser antes que el primero');
    const clave = `${x.proveedor_id}|${x.relacion}`;
    if (puestos.has(clave)) fail(400, 'Hay un proveedor puesto dos veces para lo mismo');
    puestos.add(clave);
    proveedores.push(x);
  }
  return {
    datos: {
      nombre,
      empresa: optionalText(b.empresa, 160),
      pais: optionalText(b.pais, 60),
      web: optionalText(b.web, 200),
      notas: optionalText(b.notas, 1000),
    },
    nombres,
    proveedores,
  };
}

/** Sus nombres y sus proveedores, todos de una vez (sustituyen a los que había). `cual`, el SQL que da su número. */
const loSuyo = (db: D1Database, cual: string, x: Awaited<ReturnType<typeof leer>>): D1PreparedStatement[] => [
  db.prepare(`DELETE FROM marca_nombres WHERE marca_id = ${cual}`),
  db
    .prepare(
      `INSERT INTO marca_nombres (clave, marca_id, nombre)
       SELECT lower(trim(value)), ${cual}, value FROM json_each(?) WHERE true ON CONFLICT (clave) DO NOTHING`,
    )
    .bind(JSON.stringify([...x.nombres.values()])),
  db.prepare(`DELETE FROM marca_proveedores WHERE marca_id = ${cual}`),
  db
    .prepare(
      `INSERT INTO marca_proveedores (marca_id, proveedor_id, relacion, desde, hasta)
       SELECT ${cual}, value ->> 'proveedor_id', value ->> 'relacion', value ->> 'desde', value ->> 'hasta'
       FROM json_each(?)`,
    )
    .bind(JSON.stringify(x.proveedores)),
];

marcas.post('/', async (c) => {
  const u = requireCambiar(c);
  const db = c.env.DB;
  const x = await leer(db, await readOpBody<'postMarcas'>(c), null);
  const d = x.datos;
  const r = await db.batch<{ id: number }>([
    db
      .prepare(
        'INSERT INTO marcas (nombre, empresa, pais, web, notas, creado_por) VALUES (?, ?, ?, ?, ?, ?) RETURNING id',
      )
      .bind(d.nombre, d.empresa, d.pais, d.web, d.notas, u.id),
    ...loSuyo(db, '(SELECT max(id) FROM marcas)', x),
    auditar(c, { accion: 'marcas.alta', objeto: `marca:${d.nombre}`, detalle: [...x.nombres.values()].join(', ') }),
  ]);
  return reply<'postMarcas'>(c, { id: r[0]!.results[0]!.id }, 201);
});

const buscar = async (db: D1Database, id: number) =>
  (await db
    .prepare('SELECT id, nombre, empresa, pais, web, notas, activo, sustituida_por FROM marcas WHERE id = ?')
    .bind(id)
    .first<{
      id: number;
      nombre: string;
      empresa: string;
      pais: string;
      web: string;
      notas: string;
      activo: 0 | 1;
      sustituida_por: number | null;
    }>()) ?? fail(404, 'Esa marca no existe');

marcas.put('/:id', async (c) => {
  requireCambiar(c);
  const db = c.env.DB;
  const antes = await buscar(db, param(c));
  if (antes.sustituida_por !== null) fail(409, 'Esta marca se juntó con otra: cambia la que se usa ahora');
  const b = await readOpBody<'putMarcasById'>(c);
  const x = await leer(db, b, antes.id);
  const nueva = { ...x.datos, activo: flag(b.activo, antes.activo === 1) };
  await db.batch([
    db
      .prepare('UPDATE marcas SET nombre = ?, empresa = ?, pais = ?, web = ?, notas = ?, activo = ? WHERE id = ?')
      .bind(nueva.nombre, nueva.empresa, nueva.pais, nueva.web, nueva.notas, nueva.activo, antes.id),
    ...loSuyo(db, String(antes.id), x),
    auditar(c, {
      ...{ accion: 'marcas.cambio', objeto: `marca:${antes.id}`, detalle: nueva.nombre },
      cambios: diferencias(antes, nueva, {
        ...{
          nombre: 'Nombre',
          empresa: 'Quién la fabrica',
          pais: 'País',
          web: 'Web',
          notas: 'Notas',
          activo: 'En uso',
        },
      }),
    }),
  ]);
  return reply<'putMarcasById'>(c, { ok: true });
});

/**
 * Juntar: la marca `quita_id` era la misma, o ha pasado a llamarse como esta. Sus nombres y sus proveedores pasan a la
 * que queda y ella se guarda fuera de uso, diciendo cuál se usa ahora. Las fichas de las máquinas no cambian.
 */
marcas.post('/:id/juntar', async (c) => {
  requireCambiar(c);
  const db = c.env.DB;
  const queda = await buscar(db, param(c));
  const b = await readOpBody<'postMarcasByIdJuntar'>(c);
  const quita = await buscar(db, optionalId(b.quita_id, 'Marca') ?? fail(400, 'Falta la que se junta'));
  const motivo = text(b.motivo, 'por qué', 300);
  if (queda.id === quita.id) fail(400, 'Es la misma marca');
  if (queda.sustituida_por !== null || quita.sustituida_por !== null) fail(409, 'Una de las dos ya se juntó con otra');
  const a = (sql: string) => db.prepare(sql).bind(queda.id, quita.id);
  await db.batch([
    a('UPDATE marca_nombres SET marca_id = ?1 WHERE marca_id = ?2'),
    a('UPDATE OR IGNORE marca_proveedores SET marca_id = ?1 WHERE marca_id = ?2'),
    db.prepare('DELETE FROM marca_proveedores WHERE marca_id = ?').bind(quita.id),
    a('UPDATE marcas SET sustituida_por = ?1 WHERE sustituida_por = ?2'),
    a('UPDATE marcas SET sustituida_por = ?1, activo = 0 WHERE id = ?2'),
    auditar(c, {
      ...{
        accion: 'marcas.juntar',
        objeto: `marca:${queda.id}`,
        detalle: `${quita.nombre}, con ${queda.nombre}`,
        motivo,
      },
    }),
  ]);
  return reply<'postMarcasByIdJuntar'>(c, { ok: true });
});
