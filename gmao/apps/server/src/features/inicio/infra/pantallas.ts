import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, orgDe } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { randomHex, sha256 } from '../../../shared/crypto.ts';
import { fail } from '../../../shared/errors.ts';
import { flag, nowStamp, optionalId, param, text } from '../../../shared/http.ts';
import { acceso, type EstadoOrganizacion } from '../../organizaciones/domain/estados.ts';
import { tocaApuntarConexion } from '../../sesion/domain/reglas.ts';
import { bloquesDe, leerBloquesPantalla, lunesDe } from '../domain/pantalla.ts';

/** Cuántas pantallas puede tener una organización y cuántas líneas caben en cada lista. */
const MAXIMO = 20;
const LINEAS = 12;

/** Las pantallas del taller que prepara la organización. Se monta en /api/pantallas. */
export const pantallas = new Hono<AppEnv>();
pantallas.use('*', conPermiso('organizaciones.gestionar'));

pantallas.get('/', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT p.id, p.nombre, p.bloques, p.ubicacion_id, u.nombre AS ubicacion, p.encendida, p.ultimo_uso
     FROM pantallas p LEFT JOIN ubicaciones u ON u.id = p.ubicacion_id WHERE p.organizacion_id = ? ORDER BY p.nombre`,
  )
    .bind(orgDe(c.get('user')))
    .all<{
      id: number;
      nombre: string;
      bloques: string;
      ubicacion_id: number | null;
      ubicacion: string | null;
      encendida: number;
      ultimo_uso: string | null;
    }>();
  return reply<'getPantallas'>(
    c,
    results.map((p) => ({ ...p, bloques: bloquesDe(p.bloques), encendida: p.encendida === 1 })),
  );
});

async function leer(c: Context<AppEnv>, b: { nombre?: unknown; bloques?: unknown; ubicacion_id?: unknown }) {
  const ubicacion = optionalId(b.ubicacion_id, 'Ubicación');
  if (ubicacion !== null) {
    const hay = await c.env.DB.prepare('SELECT 1 FROM ubicaciones WHERE id = ? AND organizacion_id = ?')
      .bind(ubicacion, orgDe(c.get('user')))
      .first();
    if (!hay) fail(400, 'Esa ubicación no existe');
  }
  return {
    nombre: text(b.nombre, 'un nombre', 60),
    bloques: JSON.stringify(leerBloquesPantalla(b.bloques)),
    ubicacion,
  };
}
async function una(c: Context<AppEnv>): Promise<{ id: number; nombre: string }> {
  const p = await c.env.DB.prepare('SELECT id, nombre FROM pantallas WHERE id = ? AND organizacion_id = ?')
    .bind(param(c), orgDe(c.get('user')))
    .first<{ id: number; nombre: string }>();
  return p ?? fail(404, 'Esa pantalla no existe');
}
const apunte = (c: Context<AppEnv>, nombre: string, detalle: string) =>
  auditar(c, { accion: 'organizacion.pantalla', objeto: 'pantalla', detalle: `«${nombre}»: ${detalle}` });

pantallas.post('/', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const v = await leer(c, await readOpBody<'postPantallas'>(c));
  const hay = await db
    .prepare('SELECT COUNT(*) AS n FROM pantallas WHERE organizacion_id = ?')
    .bind(orgDe(u))
    .first<number>('n');
  if ((hay ?? 0) >= MAXIMO) fail(409, `Como mucho ${MAXIMO} pantallas: borra alguna`);
  const codigo = randomHex(32);
  const r = await db.batch<{ id: number }>([
    db
      .prepare(
        `INSERT INTO pantallas (organizacion_id, nombre, bloques, ubicacion_id, codigo_hash, creado_por)
         VALUES (?, ?, ?, ?, ?, ?) RETURNING id`,
      )
      .bind(orgDe(u), v.nombre, v.bloques, v.ubicacion, await sha256(codigo), u.id),
    apunte(c, v.nombre, 'creada'),
  ]);
  return reply<'postPantallas'>(c, { id: r[0]!.results[0]!.id, codigo }, 201);
});

pantallas.put('/:id', async (c) => {
  const p = await una(c);
  const b = await readOpBody<'putPantallasById'>(c);
  const v = await leer(c, b);
  const encendida = flag(b.encendida, true);
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE pantallas SET nombre = ?, bloques = ?, ubicacion_id = ?, encendida = ? WHERE id = ?').bind(
      v.nombre,
      v.bloques,
      v.ubicacion,
      encendida,
      p.id,
    ),
    apunte(c, v.nombre, encendida ? 'cambiada' : 'apagada'),
  ]);
  return reply<'putPantallasById'>(c, { ok: true });
});

/** Otro enlace: el de antes deja de valer al momento. */
pantallas.post('/:id/codigo', async (c) => {
  const p = await una(c);
  const codigo = randomHex(32);
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE pantallas SET codigo_hash = ? WHERE id = ?').bind(await sha256(codigo), p.id),
    apunte(c, p.nombre, 'enlace nuevo'),
  ]);
  return reply<'postPantallasByIdCodigo'>(c, { codigo });
});

pantallas.delete('/:id', async (c) => {
  const p = await una(c);
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM pantallas WHERE id = ?').bind(p.id),
    apunte(c, p.nombre, 'borrada'),
  ]);
  return reply<'deletePantallasById'>(c, { ok: true });
});

type Vista = OpResponse<'getPantalla'>;
type Linea = Vista['averias'][number];

/**
 * Lo que enseña una pantalla. Sin sesión: la abre el código de su enlace, que no sirve para nada más. Se monta en
 * /api/pantalla.
 */
export const pantalla = new Hono<AppEnv>();
pantalla.get('/', async (c) => {
  const db = c.env.DB;
  const ahora = nowStamp();
  const hoy = ahora.slice(0, 10);
  const codigo = /^Bearer ([0-9a-f]{64})$/.exec(c.req.header('authorization') ?? '')?.[1];
  const p = codigo
    ? await db
        .prepare(
          `SELECT p.id, p.nombre, p.bloques, p.ubicacion_id, p.ultimo_uso, p.organizacion_id, og.estado,
             og.nombre AS organizacion
           FROM pantallas p JOIN organizaciones og ON og.id = p.organizacion_id
           WHERE p.codigo_hash = ? AND p.encendida = 1`,
        )
        .bind(await sha256(codigo))
        .first<{
          id: number;
          nombre: string;
          bloques: string;
          ubicacion_id: number | null;
          ultimo_uso: string | null;
          organizacion_id: number;
          estado: EstadoOrganizacion;
          organizacion: string;
        }>()
    : null;
  if (!p || acceso(p.estado) !== 'todos')
    return fail(401, 'Este enlace ya no vale. Pide otro a quien lleva el programa');
  if (tocaApuntarConexion(p.ultimo_uso, Date.now()))
    await db.prepare('UPDATE pantallas SET ultimo_uso = ? WHERE id = ?').bind(ahora, p.id).run();

  const bloques = bloquesDe(p.bloques);
  const sitio = p.ubicacion_id === null ? '' : 'AND a.ubicacion_id IN (SELECT id FROM sitios)';
  const con =
    p.ubicacion_id === null
      ? ''
      : `WITH RECURSIVE sitios (id) AS (SELECT ${Math.trunc(p.ubicacion_id)}
           UNION SELECT h.id FROM ubicaciones h JOIN sitios ON h.padre_id = sitios.id)`;
  const DONDE = `a.organizacion_id = ${Math.trunc(p.organizacion_id)} AND a.estado <> 'baja' ${sitio}`;
  const ABIERTA = "o.estado IN ('aviso', 'pendiente', 'asignada', 'en_curso', 'en_espera')";
  const PARADA = `(a.estado = 'parada'
     OR EXISTS (SELECT 1 FROM ordenes o WHERE o.activo_id = a.id AND o.maquina_parada = 1 AND ${ABIERTA}))`;
  const lineas = (filtro: string, orden: string) =>
    db.prepare(
      `${con} SELECT o.id, a.codigo, a.nombre, o.tipo, o.estado, o.prioridad, o.fecha_programada,
         COALESCE(o.detectada, o.creada) AS desde
       FROM ordenes o JOIN activos a ON a.id = o.activo_id
       WHERE ${DONDE} AND ${ABIERTA} AND ${filtro} ORDER BY ${orden} LIMIT ${LINEAS}`,
    );
  const [maquinas, ordenes, paradas, averias, deHoy] = await db.batch([
    db.prepare(
      `${con} SELECT COUNT(*) AS maquinas, COALESCE(SUM(${PARADA}), 0) AS paradas FROM activos a WHERE ${DONDE}`,
    ),
    db
      .prepare(
        `${con} SELECT COALESCE(SUM(${ABIERTA}), 0) AS abiertas,
           COALESCE(SUM(${ABIERTA} AND substr(o.fecha_programada, 1, 10) < ?), 0) AS atrasadas,
           COALESCE(SUM(o.estado IN ('terminada', 'cerrada') AND substr(o.fin, 1, 10) >= ?), 0) AS terminadas
         FROM ordenes o JOIN activos a ON a.id = o.activo_id WHERE ${DONDE}`,
      )
      .bind(hoy, lunesDe(hoy)),
    db.prepare(
      `${con} SELECT a.codigo, a.nombre, u.nombre AS ubicacion,
         (SELECT MIN(COALESCE(o.detectada, o.creada)) FROM ordenes o
          WHERE o.activo_id = a.id AND o.maquina_parada = 1 AND ${ABIERTA}) AS desde
       FROM activos a LEFT JOIN ubicaciones u ON u.id = a.ubicacion_id
       WHERE ${DONDE} AND ${PARADA} ORDER BY desde IS NULL, desde, a.codigo LIMIT ${LINEAS}`,
    ),
    lineas("o.tipo = 'correctiva'", 'o.prioridad, desde, o.id'),
    lineas('substr(o.fecha_programada, 1, 10) <= ?', 'o.fecha_programada, o.prioridad, o.id').bind(hoy),
  ]);
  const si = <T>(b: (typeof bloques)[number], r: { results: unknown[] } | undefined) =>
    bloques.includes(b) ? (r!.results as T[]) : [];
  return reply<'getPantalla'>(c, {
    nombre: p.nombre,
    organizacion: p.organizacion,
    ahora,
    bloques,
    cifras: bloques.includes('cifras')
      ? ({ ...(maquinas!.results[0] as object), ...(ordenes!.results[0] as object) } as NonNullable<Vista['cifras']>)
      : null,
    paradas: si<Vista['paradas'][number]>('paradas', paradas),
    averias: si<Linea>('averias', averias),
    hoy: si<Linea>('hoy', deHoy),
  });
});
