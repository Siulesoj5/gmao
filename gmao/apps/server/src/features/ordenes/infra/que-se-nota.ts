import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { oneOf, optionalText, param } from '../../../shared/http.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { buscarActivo } from '../../activos/infra/d1-repo.ts';
import { ambitoDe, leerTabla, visibles } from '../../maestros/infra/fichas.ts';
import { LISTAS } from '../../maestros/domain/listas.ts';
import { puedeVer, trabajaEn } from './acceso.ts';
import { buscarOrden } from './d1-repo.ts';

/**
 * Lo que se nota en la máquina, elegido de una lista: lo que dijo quien avisó y lo que ha comprobado mantenimiento
 * (ADR 0089). Se monta en /api/ordenes.
 */
export const queSeNota = new Hono<AppEnv>();

export const IMPACTOS = ['seguridad', 'ambiente', 'produccion', 'calidad', 'servicio', 'energia'] as const;
const MAXIMO = 10;

/** Lo que se cuenta de un aviso además del título. */
export interface DatosAviso {
  sintomas: string[];
  maquinas: number[];
  alarma: string;
  impacto: string;
}

const lista = (v: unknown, que: string): unknown[] => {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.length > MAXIMO) fail(400, `${que}: como mucho ${MAXIMO}`);
  return [...new Set(v as unknown[])];
};

/** Los que se ofrecen a la persona: los del catálogo común y los de su organización, sin los dados de baja. */
export async function codigosDe(db: D1Database, u: SessionUser, lista: 'sintomas' | 'etiquetas') {
  const [filas, ambito] = await Promise.all([leerTabla(db, { ...LISTAS[lista], clave: lista }), ambitoDe(db, u)]);
  return visibles(filas, ambito).filter((f) => f.activo === 1);
}

/** `ya`: los que tenía la orden, que valen aunque se hayan dado de baja. */
export async function leerAviso(
  c: Context<AppEnv>,
  activoId: number,
  b: { sintomas?: unknown; maquinas?: unknown; alarma?: unknown; impacto?: unknown },
  ya: { sintomas: readonly string[]; maquinas: readonly number[] } = { sintomas: [], maquinas: [] },
): Promise<DatosAviso> {
  const db = c.env.DB;
  const sintomas = lista(b.sintomas, 'Lo que se nota').map(String);
  const nuevos = sintomas.filter((s) => !ya.sintomas.includes(s));
  if (nuevos.length) {
    const valen = new Set((await codigosDe(db, c.get('user'), 'sintomas')).map((f) => f.codigo));
    if (nuevos.some((s) => !valen.has(s))) fail(400, 'Lo que se nota no está en la lista');
  }
  const maquinas = lista(b.maquinas, 'Otras máquinas').map(Number);
  if (maquinas.includes(activoId)) fail(400, 'Esa máquina ya es la de la orden');
  for (const id of maquinas) if (!ya.maquinas.includes(id)) await buscarActivo(db, id, c.get('user'));
  return {
    sintomas,
    maquinas,
    alarma: optionalText(b.alarma, 200),
    impacto: lista(b.impacto, 'A qué afecta')
      .map((x) => oneOf(x, IMPACTOS, 'A qué afecta'))
      .join(','),
  };
}

/** Guarda lo elegido. `orden` es el SQL del id: al crear, el de la orden recién creada. */
export function sentenciasAviso(
  db: D1Database,
  orden: string,
  d: DatosAviso,
  quien: { de: 'aviso' | 'taller'; usuario: number },
): D1PreparedStatement[] {
  return [
    db.prepare(`DELETE FROM orden_sintomas WHERE orden_id = ${orden} AND de = ?`).bind(quien.de),
    db
      .prepare(
        `INSERT INTO orden_sintomas (orden_id, sintoma, de, usuario_id)
         SELECT ${orden}, value, ?, ? FROM json_each(?)`,
      )
      .bind(quien.de, quien.usuario, JSON.stringify(d.sintomas)),
    db.prepare(`DELETE FROM orden_maquinas WHERE orden_id = ${orden}`),
    db
      .prepare(`INSERT INTO orden_maquinas (orden_id, activo_id) SELECT ${orden}, value FROM json_each(?)`)
      .bind(JSON.stringify(d.maquinas)),
    db
      .prepare(
        `INSERT INTO orden_avisos (orden_id, alarma, impacto) VALUES (${orden}, ?, ?)
         ON CONFLICT (orden_id) DO UPDATE SET alarma = excluded.alarma, impacto = excluded.impacto`,
      )
      .bind(d.alarma, d.impacto),
  ];
}

/** Lo que se puede notar en una máquina. Primero, lo que más se ha notado en las de su clase. */
queSeNota.get('/sintomas/:activo', async (c) => {
  requirePermiso(c, 'ordenes.avisar');
  const db = c.env.DB;
  const u = c.get('user');
  const activo = await buscarActivo(db, param(c, 'activo'), u);
  const [filas, usados] = await Promise.all([
    codigosDe(db, u, 'sintomas'),
    db
      .prepare(
        `SELECT s.sintoma, COUNT(DISTINCT s.orden_id) AS n FROM orden_sintomas s
         JOIN ordenes o ON o.id = s.orden_id JOIN activos a ON a.id = o.activo_id
         WHERE a.clase_id = ? AND a.organizacion_id = ? GROUP BY s.sintoma`,
      )
      .bind(activo.clase_id, orgDe(u))
      .all<{ sintoma: string; n: number }>(),
  ]);
  const veces = new Map(usados.results.map((x) => [x.sintoma, x.n]));
  return reply<'getOrdenesSintomasByActivo'>(
    c,
    filas
      .map((f) => ({ codigo: f.codigo, nombre: f.nombre, grupo: f.detalle ?? '', veces: veces.get(f.codigo) ?? 0 }))
      .sort((a, b) => b.veces - a.veces),
  );
});

type R = OpResponse<'getOrdenesByIdQueSeNota'>;

async function leer(db: D1Database, id: number, filtro = '1 = 1') {
  const [s, m, a] = await Promise.all([
    db
      .prepare(
        `SELECT x.sintoma AS codigo, t.nombre, x.de FROM orden_sintomas x JOIN sintomas t ON t.codigo = x.sintoma
         WHERE x.orden_id = ? ORDER BY t.nombre`,
      )
      .bind(id)
      .all<R['sintomas'][number]>(),
    db
      .prepare(
        `SELECT a.id, a.codigo, a.nombre FROM orden_maquinas x JOIN activos a ON a.id = x.activo_id
         WHERE x.orden_id = ? AND ${filtro} ORDER BY a.codigo`,
      )
      .bind(id)
      .all<R['maquinas'][number]>(),
    db
      .prepare(
        `SELECT x.alarma, x.impacto, x.canal, x.quien, p.nombre AS apuntado_por FROM orden_avisos x
         LEFT JOIN usuarios p ON p.id = x.apuntado_por WHERE x.orden_id = ?`,
      )
      .bind(id)
      .first<{ alarma: string; impacto: string; canal: R['canal']; quien: string; apuntado_por: string | null }>(),
  ]);
  return { sintomas: s.results, maquinas: m.results, datos: a };
}

queSeNota.get('/:id/que-se-nota', async (c) => {
  const o = await buscarOrden(c.env.DB, param(c), c.get('user'));
  if (!(await puedeVer(c, o))) fail(404, 'Esa orden no existe');
  const { sintomas, maquinas, datos } = await leer(c.env.DB, o.id, filtroActivos(c.get('user')));
  return reply<'getOrdenesByIdQueSeNota'>(c, {
    sintomas,
    maquinas,
    ...{ alarma: datos?.alarma ?? '', canal: datos?.canal ?? '', quien: datos?.quien ?? '' },
    apuntado_por: datos?.apuntado_por ?? null,
    impacto: (datos?.impacto ? datos.impacto.split(',') : []) as R['impacto'],
    puede_cambiar: !['cerrada', 'cancelada'].includes(o.estado) && (await trabajaEn(c, o)),
  });
});

/** Mantenimiento pone lo que ha comprobado. Lo que dijo quien avisó que notaba no cambia. */
queSeNota.put('/:id/que-se-nota', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const o = await buscarOrden(db, param(c), u);
  if (!(await puedeVer(c, o))) fail(404, 'Esa orden no existe');
  if (!(tiene(u, 'ordenes.ejecutar') || tiene(u, 'ordenes.planificar')) || !(await trabajaEn(c, o)))
    fail(403, 'Lo cambia quien lleva la orden o quien planifica');
  if (['cerrada', 'cancelada'].includes(o.estado)) fail(409, 'La orden ya está cerrada');
  const b = await readOpBody<'putOrdenesByIdQueSeNota'>(c);
  const ya = await leer(db, o.id);
  const d = await leerAviso(c, o.activo_id, b, {
    sintomas: ya.sintomas.map((x) => x.codigo),
    maquinas: ya.maquinas.map((x) => x.id),
  });
  await db.batch(sentenciasAviso(db, String(o.id), d, { de: 'taller', usuario: u.id }));
  return reply<'putOrdenesByIdQueSeNota'>(c, { ok: true });
});
