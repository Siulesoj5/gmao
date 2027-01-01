import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { flag, nowStamp, oneOf, optionalId, param, text } from '../../../shared/http.ts';
import { leerDato } from '../../documentos/domain/datos.ts';

/** Los datos que cada organización añade a sus no conformidades. Se monta en /api/campos-calidad. */
export const camposCalidad = new Hono<AppEnv>();
camposCalidad.use('*', conPermiso('ordenes.ver_todas'));

const CLASES = ['texto', 'numero', 'fecha', 'lista', 'si_no'] as const;
const CUANDO = ['nunca', 'apuntar', 'cerrar'] as const;
interface Campo {
  id: number;
  nombre: string;
  clase: (typeof CLASES)[number];
  opciones: string[];
  tipo_id: number | null;
  cuando: (typeof CUANDO)[number];
  version: number;
  retirado: boolean;
}
type Fila = Omit<Campo, 'opciones' | 'retirado'> & { opciones: string; retirado: string | null };

const campos = async (db: D1Database, org: number): Promise<Campo[]> =>
  (
    await db
      .prepare(
        `SELECT id, nombre, clase, opciones, tipo_id, cuando, version, retirado FROM calidad_campos
         WHERE organizacion_id = ? ORDER BY id`,
      )
      .bind(org)
      .all<Fila>()
  ).results.map((k) => ({ ...k, opciones: JSON.parse(k.opciones) as string[], retirado: k.retirado !== null }));

/** Los que se piden ahora en una de ese tipo. */
const camposDe = async (db: D1Database, org: number, tipo: number | null) =>
  (await campos(db, org)).filter((k) => !k.retirado && (k.tipo_id === null || k.tipo_id === tipo));

/** Lo apuntado en una no conformidad, con el nombre que tenía cada dato entonces. */
export const datosDe = async (db: D1Database, id: number) =>
  (
    await db
      .prepare(
        `SELECT x.campo_id, x.nombre, k.clase, x.valor FROM no_conformidad_datos x
         JOIN calidad_campos k ON k.id = x.campo_id WHERE x.no_conformidad_id = ? ORDER BY x.campo_id`,
      )
      .bind(id)
      .all<{ campo_id: number; nombre: string; clase: Campo['clase']; valor: string }>()
  ).results;
type Puestos = Awaited<ReturnType<typeof datosDe>>;

interface Cambio {
  campo_id: number;
  nombre: string;
  version: number;
  valor: string;
}
/** Lo que se manda, ya comprobado: solo lo que cambia. En una nueva (`antes` vacío) no puede faltar lo obligatorio. */
export async function leerDatos(
  db: D1Database,
  org: number,
  tipo: number | null,
  datos: unknown,
  antes: Puestos | null,
): Promise<Cambio[]> {
  if (datos === undefined && antes) return [];
  const suyos = await camposDe(db, org, tipo);
  const dichos = new Map(
    (Array.isArray(datos) ? (datos as { campo_id?: unknown; valor?: unknown }[]) : []).map((x) => [
      x?.campo_id,
      x?.valor,
    ]),
  );
  const cambios: Cambio[] = [];
  const faltan: string[] = [];
  for (const k of suyos) {
    const habia = antes?.find((x) => x.campo_id === k.id)?.valor ?? '';
    const valor = dichos.has(k.id) || !antes ? leerDato(k, dichos.get(k.id), habia) : habia;
    if (!antes && !valor && k.cuando === 'apuntar') faltan.push(k.nombre);
    if (valor !== habia) cambios.push({ campo_id: k.id, nombre: k.nombre, version: k.version, valor });
  }
  if (faltan.length) fail(400, `Falta ${faltan.join(', ')}`);
  return cambios;
}

/** Guarda los cambios. Sin `id`, en la que se acaba de crear. */
export const guardarDatos = (db: D1Database, id: number | null, cambios: readonly Cambio[]): D1PreparedStatement[] =>
  cambios.length
    ? [
        db
          .prepare(
            `INSERT INTO no_conformidad_datos (no_conformidad_id, campo_id, nombre, campo_version, valor)
             SELECT COALESCE(?, (SELECT MAX(id) FROM no_conformidades)), value ->> 'campo_id', value ->> 'nombre',
               value ->> 'version', value ->> 'valor' FROM json_each(?) WHERE true
             ON CONFLICT (no_conformidad_id, campo_id) DO UPDATE
               SET nombre = excluded.nombre, campo_version = excluded.campo_version, valor = excluded.valor`,
          )
          .bind(id, JSON.stringify(cambios)),
      ]
    : [];

/** Lo obligatorio que sigue vacío, para no cerrarla sin ello. */
export async function datosQueFaltan(db: D1Database, org: number, tipo: number | null, puestos: Puestos) {
  const con = new Set(puestos.filter((x) => x.valor).map((x) => x.campo_id));
  return (await camposDe(db, org, tipo))
    .filter((k) => k.cuando !== 'nunca' && !con.has(k.id))
    .map((k) => `rellenar «${k.nombre}»`);
}

camposCalidad.get('/', async (c) => reply<'getCamposCalidad'>(c, await campos(c.env.DB, orgDe(c.get('user')))));

function leer(b: Partial<Record<string, unknown>>, clase: Campo['clase']) {
  const opciones =
    clase === 'lista'
      ? [...new Set((Array.isArray(b.opciones) ? b.opciones : []).map((x) => text(x, 'cada opción de la lista', 80)))]
      : [];
  if (clase === 'lista' && (opciones.length < 2 || opciones.length > 50))
    fail(400, 'Una lista lleva entre 2 y 50 opciones');
  return {
    nombre: text(b.nombre, 'cómo se llama', 60),
    opciones: JSON.stringify(opciones),
    cuando: oneOf(b.cuando ?? 'nunca', CUANDO, 'Cuándo no puede faltar'),
  };
}
const repetido = (e: unknown): never => {
  if (String(e).includes('UNIQUE')) fail(409, 'Ya hay un dato con ese nombre');
  throw e;
};
const auditoria = (c: Context<AppEnv>, detalle: string) =>
  auditar(c, { accion: 'calidad.campo', modulo: 'mejora', objeto: 'calidad_campo', detalle });

camposCalidad.post('/', async (c) => {
  requirePermiso(c, 'maestros.gestionar');
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const b = await readOpBody<'postCamposCalidad'>(c);
  const clase = oneOf(b.clase, CLASES, 'Qué es');
  const k = leer(b, clase);
  const tipo = optionalId(b.tipo_id, 'Tipo');
  if (
    tipo !== null &&
    !(await db.prepare('SELECT 1 FROM calidad_tipos WHERE id = ? AND organizacion_id = ?').bind(tipo, org).first())
  )
    fail(400, 'Ese tipo no existe');
  if ((await campos(db, org)).filter((x) => !x.retirado).length >= 30) fail(409, 'Ya hay 30 datos: quita alguno antes');
  const [r] = await db
    .batch([
      db
        .prepare(
          `INSERT INTO calidad_campos (organizacion_id, nombre, clase, opciones, tipo_id, cuando)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(org, k.nombre, clase, k.opciones, tipo, k.cuando),
      auditoria(c, `dato nuevo: ${k.nombre}`),
    ])
    .catch(repetido);
  return reply<'postCamposCalidad'>(c, { id: r!.meta.last_row_id }, 201);
});

/** Cambiar un dato o dejar de pedirlo. Lo que es (texto, número…) no cambia: lo ya escrito no encajaría. */
camposCalidad.put('/:id', async (c) => {
  requirePermiso(c, 'maestros.gestionar');
  const db = c.env.DB;
  const id = param(c);
  const antes = (await campos(db, orgDe(c.get('user')))).find((x) => x.id === id);
  if (!antes) return fail(404, 'Ese dato no existe');
  const b = await readOpBody<'putCamposCalidadById'>(c);
  const k = leer(b, antes.clase);
  const retirado = flag(b.retirado, false);
  await db
    .batch([
      db
        .prepare(
          `UPDATE calidad_campos SET nombre = ?, opciones = ?, cuando = ?, version = version + 1,
             retirado = CASE WHEN ? THEN COALESCE(retirado, ?) END WHERE id = ?`,
        )
        .bind(k.nombre, k.opciones, k.cuando, retirado, nowStamp(), id),
      auditoria(c, retirado ? `ya no se pide: ${antes.nombre}` : `${antes.nombre} pasa a ${k.nombre} (${k.cuando})`),
    ])
    .catch(repetido);
  return reply<'putCamposCalidadById'>(c, { ok: true });
});
