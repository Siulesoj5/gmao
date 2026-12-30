import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, filtroActivos, filtroOrg, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import {
  isoDate,
  oneOf,
  optionalDate,
  optionalId,
  optionalInteger,
  optionalNumber,
  optionalText,
  param,
  text,
} from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { comprobarProveedor } from '../../proveedores/infra/http.ts';
import {
  CLASES,
  cuotaAnual,
  ESTADOS,
  type Estado,
  PERIODOS_CUOTA,
  periodo,
  situacion,
  type Vigencia,
} from '../domain/vigencia.ts';

/** Contratos de mantenimiento y garantías de las máquinas. Se monta en /api/coberturas. */
export const coberturas = new Hono<AppEnv>();
coberturas.use('*', conPermiso('proveedores.ver'));

type Resumen = OpResponse<'getCoberturas'>[number];
type Ficha = OpResponse<'getCoberturasById'>;
type Fila = Vigencia & Omit<Resumen, 'situacion' | 'vence' | 'usadas' | 'cuota_anual'> & { usos: string | null };

const hoyEs = () => new Date().toISOString().slice(0, 10);

const COLUMNAS = `x.id, x.clase, x.titulo, x.proveedor_id, p.nombre AS proveedor, x.referencia, x.estado, x.desde, x.hasta,
  x.renueva_meses, x.preaviso_dias, x.mano_obra, x.repuestos, x.desplazamiento, x.incluye, x.excluye,
  x.max_intervenciones, x.max_horas_uso, x.horas_llegada, x.horas_solucion, x.cuota, x.cuota_cada, x.responsable_id, r.nombre AS responsable,
  (SELECT group_concat(substr(o.creada, 1, 10)) FROM ordenes o
    WHERE o.cobertura_id = x.id AND o.estado <> 'cancelada') AS usos,
  COALESCE((SELECT group_concat(codigo, ', ') FROM (SELECT a.codigo FROM cobertura_activos ca
    JOIN activos a ON a.id = ca.activo_id WHERE ca.cobertura_id = x.id ORDER BY a.codigo LIMIT 3)), '') AS maquinas,
  (SELECT COUNT(*) FROM cobertura_activos ca WHERE ca.cobertura_id = x.id) AS maquinas_total`;
const DESDE = `coberturas x JOIN proveedores p ON p.id = x.proveedor_id LEFT JOIN usuarios r ON r.id = x.responsable_id`;
/** Las de su organización y, quien solo ve algunas máquinas, las que cubren alguna de ellas. */
const visibles = (u: SessionUser) =>
  `${filtroOrg(u, 'x')}${
    u.activos
      ? ` AND x.id IN (SELECT ca.cobertura_id FROM cobertura_activos ca JOIN activos a ON a.id = ca.activo_id
          WHERE ${filtroActivos(u)})`
      : ''
  }`;

/** Las intervenciones cargadas a la cobertura desde que empezó el periodo del día `hoy`. */
const usadasEn = (v: Vigencia, usos: string | null, hoy: string): number => {
  const { desde } = periodo(v, hoy);
  return (usos ?? '').split(',').filter((d) => d && d >= desde).length;
};

function completar({ usos, ...f }: Fila, u: SessionUser): Resumen {
  const hoy = hoyEs();
  const usadas = usadasEn(f, usos, hoy);
  const ve = tiene(u, 'costes.ver');
  return {
    ...f,
    ...(ve ? {} : { cuota: null, cuota_cada: null }),
    cuota_anual: ve ? cuotaAnual(f.cuota, f.cuota_cada) : null,
    vence: periodo(f, hoy).vence,
    usadas,
    situacion: situacion(f, usadas, hoy),
  };
}

coberturas.get('/', async (c) => {
  const u = c.get('user');
  const activo = optionalId(c.req.query('activo_id') || null, 'Máquina');
  const proveedor = optionalId(c.req.query('proveedor_id') || null, 'Proveedor');
  const { results } = await c.env.DB.prepare(
    `SELECT ${COLUMNAS} FROM ${DESDE} WHERE ${visibles(u)}
       AND (?1 IS NULL OR x.id IN (SELECT cobertura_id FROM cobertura_activos WHERE activo_id = ?1))
       AND (?2 IS NULL OR x.proveedor_id = ?2)
     ORDER BY x.estado = 'terminada', x.hasta IS NULL, x.hasta, x.id`,
  )
    .bind(activo, proveedor)
    .all<Fila>();
  return reply<'getCoberturas'>(
    c,
    results.map((f) => completar(f, u)),
  );
});

async function buscar(c: Context<AppEnv>): Promise<Fila> {
  return (
    (await c.env.DB.prepare(`SELECT ${COLUMNAS} FROM ${DESDE} WHERE x.id = ? AND ${visibles(c.get('user'))}`)
      .bind(param(c))
      .first<Fila>()) ?? fail(404, 'Ese contrato o garantía no existe')
  );
}

coberturas.get('/:id', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const f = await buscar(c);
  const [activos, ordenes, cambios] = await Promise.all([
    db
      .prepare(
        `SELECT a.id, a.codigo, a.nombre, a.horas_uso FROM cobertura_activos ca JOIN activos a ON a.id = ca.activo_id
         WHERE ca.cobertura_id = ? AND ${filtroActivos(u)} ORDER BY a.codigo`,
      )
      .bind(f.id)
      .all<Ficha['activos'][number]>(),
    db
      .prepare(
        `SELECT o.id, o.titulo, o.estado, o.creada, a.codigo AS activo_codigo, o.cobertura_alcance AS alcance,
           o.cobertura_motivo AS motivo
         FROM ordenes o JOIN activos a ON a.id = o.activo_id
         WHERE o.cobertura_id = ? AND ${filtroActivos(u)} ORDER BY o.id DESC LIMIT 100`,
      )
      .bind(f.id)
      .all<Ficha['ordenes'][number]>(),
    db
      .prepare(
        `SELECT z.que, z.detalle, z.motivo, u.nombre AS usuario, z.creado FROM cobertura_cambios z
         LEFT JOIN usuarios u ON u.id = z.usuario_id WHERE z.cobertura_id = ? ORDER BY z.id DESC LIMIT 100`,
      )
      .bind(f.id)
      .all<Ficha['cambios'][number]>(),
  ]);
  return reply<'getCoberturasById'>(c, {
    ...completar(f, u),
    activos: activos.results,
    ordenes: ordenes.results,
    cambios: cambios.results,
    puede_cambiar: gestiona(u),
  });
});

/** Llevan dinero y compromisos, así que los cambia quien lleva los costes. */
const gestiona = (u: SessionUser) => tiene(u, 'costes.gestionar') && tiene(u, 'costes.ver');
function requireGestion(c: Context<AppEnv>) {
  requirePermiso(c, 'costes.ver');
  requirePermiso(c, 'costes.gestionar');
}

async function campos(c: Context<AppEnv>, b: Record<string, unknown>) {
  const db = c.env.DB;
  const f = {
    clase: oneOf(b.clase, CLASES, 'Qué es'),
    titulo: text(b.titulo, 'el título', 160),
    proveedor_id: optionalId(b.proveedor_id, 'Proveedor') ?? fail(400, 'Elige quién responde'),
    referencia: optionalText(b.referencia, 80),
    desde: isoDate(b.desde) ?? fail(400, 'Falta desde cuándo cubre'),
    hasta: optionalDate(b.hasta, 'Hasta cuándo'),
    renueva_meses: optionalInteger(b.renueva_meses, 'Cada cuánto se renueva', 1, 120),
    preaviso_dias: optionalInteger(b.preaviso_dias, 'Preaviso', 0, 365) ?? 0,
    mano_obra: b.mano_obra ? 1 : 0,
    repuestos: b.repuestos ? 1 : 0,
    desplazamiento: b.desplazamiento ? 1 : 0,
    incluye: optionalText(b.incluye, 2000),
    excluye: optionalText(b.excluye, 2000),
    max_intervenciones: optionalInteger(b.max_intervenciones, 'Intervenciones', 1, 10_000),
    max_horas_uso: optionalNumber(b.max_horas_uso, 'Horas de uso', 1, 1_000_000),
    horas_llegada: optionalNumber(b.horas_llegada, 'Horas para llegar', 0.25, 8760),
    horas_solucion: optionalNumber(b.horas_solucion, 'Horas para resolver', 0.25, 8760),
    cuota: optionalNumber(b.cuota, 'Cuota', 0, 100_000_000),
    cuota_cada: b.cuota_cada ? oneOf(b.cuota_cada, PERIODOS_CUOTA, 'Cada cuánto se paga') : null,
    responsable_id: optionalId(b.responsable_id, 'Responsable'),
  };
  if (f.hasta && f.hasta < f.desde) fail(400, 'Acaba antes de empezar');
  if (f.renueva_meses && !f.hasta) fail(400, 'Para que se renueve hace falta saber cuándo acaba');
  if (f.clase === 'garantia' && f.renueva_meses) fail(400, 'Una garantía no se renueva sola');
  if (f.horas_llegada && f.horas_solucion && f.horas_llegada > f.horas_solucion)
    fail(400, 'No puede tardar más en llegar que en resolverlo');
  if (f.cuota && !f.cuota_cada) fail(400, 'Di cada cuánto se paga la cuota');
  await comprobarProveedor(db, f.proveedor_id);
  if (
    f.responsable_id &&
    !(await db
      .prepare(`SELECT 1 FROM relaciones WHERE usuario_id = ? AND organizacion_id = ? AND estado = 'activa'`)
      .bind(f.responsable_id, orgDe(c.get('user')))
      .first())
  )
    fail(400, 'Ese responsable no es de la organización');
  return f;
}

/** Las máquinas que cubre: al menos una, y todas las tiene que ver quien lo escribe. */
async function maquinas(c: Context<AppEnv>, v: unknown): Promise<{ id: number; codigo: string }[]> {
  const ids = [...new Set(Array.isArray(v) ? v.map((x) => optionalId(x, 'Máquina') ?? 0) : [])];
  if (!ids.length) fail(400, 'Elige al menos una máquina');
  if (ids.length > 500) fail(400, 'Son demasiadas máquinas: 500 como mucho');
  const { results } = await c.env.DB.prepare(
    `SELECT a.id, a.codigo FROM activos a WHERE a.id IN (SELECT value FROM json_each(?)) AND ${filtroActivos(c.get('user'))}
     ORDER BY a.codigo`,
  )
    .bind(JSON.stringify(ids))
    .all<{ id: number; codigo: string }>();
  if (results.length !== ids.length) fail(400, 'Alguna de las máquinas no existe');
  return results;
}

const apuntar = (db: D1Database, id: number | null, que: string, detalle: string, motivo: string, usuario: number) =>
  db
    .prepare(
      `INSERT INTO cobertura_cambios (cobertura_id, que, detalle, motivo, usuario_id)
       VALUES (COALESCE(?, (SELECT MAX(id) FROM coberturas)), ?, ?, ?, ?)`,
    )
    .bind(id, que, detalle.slice(0, 1000), motivo, usuario);

coberturas.post('/', async (c) => {
  requireGestion(c);
  const db = c.env.DB;
  const u = c.get('user');
  const b = await readOpBody<'postCoberturas'>(c);
  const f = await campos(c, b);
  const suyas = await maquinas(c, b.activos);
  const estado = b.borrador ? 'borrador' : 'vigente';
  const claves = Object.keys(f);
  const [r] = await db.batch([
    db
      .prepare(
        `INSERT INTO coberturas (organizacion_id, estado, ${claves.join(', ')})
         VALUES (?, ?, ${claves.map(() => '?').join(', ')})`,
      )
      .bind(orgDe(u), estado, ...Object.values(f)),
    db
      .prepare(
        `INSERT INTO cobertura_activos (cobertura_id, activo_id)
         SELECT (SELECT MAX(id) FROM coberturas), value FROM json_each(?)`,
      )
      .bind(JSON.stringify(suyas.map((a) => a.id))),
    apuntar(db, null, 'creada', '', '', u.id),
  ]);
  const id = r!.meta.last_row_id;
  await auditar(c, {
    accion: 'coberturas.crear',
    modulo: 'externos',
    objeto: `cobertura:${id}`,
    detalle: f.titulo,
  }).run();
  return reply<'postCoberturas'>(c, { id }, 201);
});

const NOMBRES: Record<string, string> = {
  titulo: 'Título',
  proveedor_id: 'Quién responde',
  referencia: 'Referencia',
  desde: 'Desde',
  hasta: 'Hasta',
  renueva_meses: 'Renovación',
  preaviso_dias: 'Preaviso',
  mano_obra: 'Mano de obra',
  repuestos: 'Repuestos',
  desplazamiento: 'Desplazamiento',
  incluye: 'Qué incluye',
  excluye: 'Qué no incluye',
  max_intervenciones: 'Intervenciones',
  max_horas_uso: 'Horas de uso',
  horas_llegada: 'Horas para llegar',
  horas_solucion: 'Horas para resolver',
  cuota: 'Cuota',
  cuota_cada: 'Cada cuánto se paga',
  responsable_id: 'Responsable',
};

coberturas.put('/:id', async (c) => {
  requireGestion(c);
  const db = c.env.DB;
  const u = c.get('user');
  const antes = await buscar(c);
  if (antes.estado === 'terminada') fail(409, 'Ya está terminado: crea uno nuevo');
  const b = await readOpBody<'putCoberturasById'>(c);
  const { clase, ...f } = await campos(c, { ...b, clase: antes.clase });
  void clase;
  const suyas = await maquinas(c, b.activos);
  const { results: tenia } = await db
    .prepare('SELECT activo_id AS id FROM cobertura_activos WHERE cobertura_id = ? ORDER BY activo_id')
    .bind(antes.id)
    .all<{ id: number }>();
  const ids = suyas.map((a) => a.id).sort((x, y) => x - y);
  const cambia = Object.entries(f)
    .filter(([k, v]) => antes[k as keyof Fila] !== v)
    // Los importes no salen aquí: los cambios los ve también quien no puede ver el dinero.
    .map(([k]) => NOMBRES[k] ?? k);
  if (ids.join() !== tenia.map((a) => a.id).join()) cambia.push('Máquinas');
  if (!cambia.length) return reply<'putCoberturasById'>(c, { ok: true });
  const motivo = optionalText(b.motivo, 300);
  const detalle = cambia.join(', ');
  await db.batch([
    exigir(db, '(SELECT estado FROM coberturas WHERE id = ?) = ?', antes.id, antes.estado),
    db
      .prepare(
        `UPDATE coberturas SET ${Object.keys(f)
          .map((k) => `${k} = ?`)
          .join(', ')} WHERE id = ?`,
      )
      .bind(...Object.values(f), antes.id),
    db.prepare('DELETE FROM cobertura_activos WHERE cobertura_id = ?').bind(antes.id),
    db
      .prepare('INSERT INTO cobertura_activos (cobertura_id, activo_id) SELECT ?, value FROM json_each(?)')
      .bind(antes.id, JSON.stringify(ids)),
    apuntar(db, antes.id, 'cambiada', detalle, motivo, u.id),
  ]);
  await auditar(c, {
    ...{ accion: 'coberturas.cambiar', modulo: 'externos', objeto: `cobertura:${antes.id}`, detalle, motivo },
  }).run();
  return reply<'putCoberturasById'>(c, { ok: true });
});

const PASOS: Record<Estado, readonly Estado[]> = {
  borrador: ['vigente', 'terminada'],
  vigente: ['suspendida', 'terminada'],
  suspendida: ['vigente', 'terminada'],
  terminada: [],
};

/** Ponerlo en vigor, suspenderlo o darlo por terminado antes de tiempo. Pararlo pide un motivo. */
coberturas.post('/:id/estado', async (c) => {
  requireGestion(c);
  const db = c.env.DB;
  const u = c.get('user');
  const f = await buscar(c);
  const b = await readOpBody<'postCoberturasByIdEstado'>(c);
  const a = oneOf(b.estado, ESTADOS, 'Estado');
  if (!PASOS[f.estado].includes(a)) fail(409, 'No puede pasar a ese estado');
  const motivo = a === 'vigente' ? optionalText(b.motivo, 300) : text(b.motivo, 'el motivo', 300);
  await db.batch([
    exigir(db, '(SELECT estado FROM coberturas WHERE id = ?) = ?', f.id, f.estado),
    db.prepare('UPDATE coberturas SET estado = ? WHERE id = ?').bind(a, f.id),
    apuntar(db, f.id, a, '', motivo, u.id),
  ]);
  await auditar(c, {
    ...{ accion: 'coberturas.estado', modulo: 'externos', objeto: `cobertura:${f.id}`, detalle: a, motivo },
  }).run();
  return reply<'postCoberturasByIdEstado'>(c, { ok: true });
});
