import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { codigoMaestro, flag, nowStamp, oneOf, param, text } from '../../../shared/http.ts';
import { type Campo, CLASES_DATO, CUANDO, faltanDatos, leerDato } from '../domain/datos.ts';
import { comienzo, type Patron, siguiente } from '../domain/codigos.ts';
import { type TipoDocumento, TIPOS } from '../domain/documento.ts';
import { filtroDocumentos } from './acceso.ts';

/** Cómo son los códigos y qué datos de más se apuntan de cada documento. Se monta en /api/documentos. */
export const ajustes = new Hono<AppEnv>();

const anio = () => nowStamp().slice(0, 4);

type FilaPatron = Omit<Patron, 'con_anio'> & { tipo: TipoDocumento; con_anio: number };
const patrones = async (db: D1Database, org: number): Promise<(Patron & { tipo: TipoDocumento })[]> =>
  (
    await db
      .prepare('SELECT tipo, prefijo, con_anio, cifras FROM documento_codigos WHERE organizacion_id = ? ORDER BY tipo')
      .bind(org)
      .all<FilaPatron>()
  ).results.map((p) => ({ ...p, con_anio: p.con_anio === 1 }));

/** Los códigos que empiezan así, los de ahora y los que tuvieron antes. */
async function usados(db: D1Database, org: number, base: string): Promise<string[]> {
  const { results } = await db
    .prepare(
      `SELECT codigo, codigos_antes FROM documentos
       WHERE organizacion_id = ?1 AND (instr(codigo, ?2) = 1 OR instr(codigos_antes, ?2) > 0)`,
    )
    .bind(org, base)
    .all<{ codigo: string; codigos_antes: string }>();
  return results.flatMap((d) => [d.codigo, ...d.codigos_antes.split(' ')]);
}

/** El código que le toca a un documento nuevo de ese tipo, o null si su tipo no los pone solos. */
export async function codigoNuevo(db: D1Database, org: number, tipo: TipoDocumento): Promise<string | null> {
  const p = (await patrones(db, org)).find((x) => x.tipo === tipo);
  return p ? siguiente(p, anio(), await usados(db, org, comienzo(p, anio()))) : null;
}

type FilaCampo = Omit<Campo, 'opciones'> & { opciones: string; retirado: string | null };
const campos = async (db: D1Database, org: number) =>
  (
    await db
      .prepare(
        `SELECT id, nombre, clase, opciones, tipo, cuando, version, retirado FROM documento_campos
         WHERE organizacion_id = ? ORDER BY id`,
      )
      .bind(org)
      .all<FilaCampo>()
  ).results.map((k) => ({ ...k, opciones: JSON.parse(k.opciones) as string[] }));

/** Los datos que se piden ahora en un documento de ese tipo. */
const camposDe = async (db: D1Database, org: number, tipo: string): Promise<Campo[]> =>
  (await campos(db, org)).filter((k) => !k.retirado && (k.tipo === null || k.tipo === tipo));

const puestosDe = async (db: D1Database, documento: number): Promise<Map<number, string>> =>
  new Map(
    (
      await db
        .prepare(
          'SELECT campo_id, COALESCE(CAST(otro_id AS TEXT), valor) AS valor FROM documento_datos WHERE documento_id = ?',
        )
        .bind(documento)
        .all<{ campo_id: number; valor: string }>()
    ).results.map((x) => [x.campo_id, x.valor]),
  );

export interface Dato {
  campo_id: number;
  valor: string;
  otro_id: number | null;
  version: number;
}

/**
 * Los datos que llegan de la ficha, ya comprobados. Null si no se mandan, y entonces se quedan como estaban; en un
 * documento nuevo es como mandarlos vacíos.
 */
export async function leerDatos(
  c: Context<AppEnv>,
  tipo: string,
  datos: unknown,
  propio: number,
): Promise<Dato[] | null> {
  if (datos === undefined && propio) return null;
  const db = c.env.DB;
  const suyos = await camposDe(db, orgDe(c.get('user')), tipo);
  if (!suyos.length) return [];
  const dichos = new Map(
    (Array.isArray(datos) ? (datos as { campo_id?: unknown; valor?: unknown }[]) : []).map((x) => [
      x?.campo_id,
      x?.valor,
    ]),
  );
  const antes = propio ? await puestosDe(db, propio) : new Map<number, string>();
  const nuevos = new Map(suyos.map((k) => [k.id, leerDato(k, dichos.get(k.id), antes.get(k.id) ?? '')]));
  const faltan = faltanDatos(suyos, nuevos, 'ficha');
  if (faltan.length) fail(400, `Falta ${faltan.join(', ')}`);
  const otros = [
    ...new Set(
      suyos
        .filter((k) => k.clase === 'documento' && nuevos.get(k.id) && nuevos.get(k.id) !== antes.get(k.id))
        .map((k) => Number(nuevos.get(k.id))),
    ),
  ];
  if (otros.includes(propio)) fail(400, 'Un documento no puede apuntar a sí mismo');
  if (otros.length) {
    const hay = await db
      .prepare(
        `SELECT COUNT(*) AS n FROM documentos d
         WHERE d.id IN (SELECT value FROM json_each(?)) AND ${filtroDocumentos(c.get('user'))}`,
      )
      .bind(JSON.stringify(otros))
      .first<number>('n');
    if (hay !== otros.length) fail(400, 'Alguno de esos documentos no existe');
  }
  return suyos.map((k) => {
    const v = nuevos.get(k.id)!;
    const otro = k.clase === 'documento' && v ? Number(v) : null;
    return { campo_id: k.id, valor: otro === null ? v : '', otro_id: otro, version: k.version };
  });
}

/** Cambia los datos de un documento. `id`: cómo se llega a él. Lo que ya no se pide se queda como estaba. */
export const sentenciasDatos = (
  db: D1Database,
  datos: readonly Dato[] | null,
  id: string,
  ...ref: (string | number)[]
): D1PreparedStatement[] =>
  datos?.length
    ? [
        db
          .prepare(
            `DELETE FROM documento_datos WHERE documento_id = (${id})
               AND campo_id IN (SELECT value ->> 'campo_id' FROM json_each(?))`,
          )
          .bind(...ref, JSON.stringify(datos)),
        db
          .prepare(
            `INSERT INTO documento_datos (documento_id, campo_id, valor, otro_id, campo_version)
             SELECT (${id}), value ->> 'campo_id', value ->> 'valor', value ->> 'otro_id', value ->> 'version'
             FROM json_each(?) WHERE value ->> 'valor' <> '' OR value ->> 'otro_id' IS NOT NULL`,
          )
          .bind(...ref, JSON.stringify(datos)),
      ]
    : [];

/** No se puede mandar a aprobar sin lo que la organización ha dicho que no puede faltar. */
export async function exigirDatos(db: D1Database, org: number, d: { id: number; tipo: string }): Promise<void> {
  const faltan = faltanDatos(await camposDe(db, org, d.tipo), await puestosDe(db, d.id), 'aprobar');
  if (faltan.length) fail(409, `Antes de enviarlo hay que rellenar en la ficha: ${faltan.join(', ')}`);
}

/** Los datos puestos de un documento, para enseñarlos y para cambiarlos. */
export async function datosDe(c: Context<AppEnv>, documento: number) {
  const { results } = await c.env.DB.prepare(
    `SELECT x.campo_id, k.nombre, k.clase, x.valor, x.otro_id, d.codigo || ' · ' || d.titulo AS otro,
       k.retirado IS NOT NULL AS retirado
     FROM documento_datos x JOIN documento_campos k ON k.id = x.campo_id
       LEFT JOIN documentos d ON d.id = x.otro_id AND ${filtroDocumentos(c.get('user'))}
     WHERE x.documento_id = ? ORDER BY k.id`,
  )
    .bind(documento)
    .all<{
      campo_id: number;
      nombre: string;
      clase: Campo['clase'];
      valor: string;
      otro_id: number | null;
      otro: string | null;
      retirado: number;
    }>();
  return results.map((x) => ({ ...x, retirado: x.retirado === 1 }));
}

ajustes.get('/ajustes', async (c) => {
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const codigos = [];
  for (const p of await patrones(db, org))
    codigos.push({ ...p, siguiente: siguiente(p, anio(), await usados(db, org, comienzo(p, anio()))) });
  return reply<'getDocumentosAjustes'>(c, {
    codigos,
    campos: (await campos(db, org)).map((k) => ({ ...k, retirado: k.retirado !== null })),
  });
});

/** Cómo son los códigos de un tipo. Sin prefijo, deja de ponerlos el programa. */
ajustes.put('/ajustes/codigos', async (c) => {
  requirePermiso(c, 'documentos.aprobar');
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const b = await readOpBody<'putDocumentosAjustesCodigos'>(c);
  const tipo = oneOf(b.tipo, TIPOS, 'Tipo');
  const prefijo = b.prefijo ? codigoMaestro(b.prefijo, 10) : '';
  const cifras = b.cifras ?? 3;
  if (!Number.isInteger(cifras) || cifras < 2 || cifras > 5) fail(400, 'El número lleva entre 2 y 5 cifras');
  const conAnio = flag(b.con_anio, false) === 1;
  // Con un número pegado a otro no se sabría dónde empieza la serie.
  if (/\d$/.test(prefijo)) fail(400, 'El principio no puede acabar en un número: añádele un guion');
  await db.batch([
    prefijo
      ? db
          .prepare(
            `INSERT INTO documento_codigos (organizacion_id, tipo, prefijo, con_anio, cifras) VALUES (?, ?, ?, ?, ?)
             ON CONFLICT (organizacion_id, tipo) DO UPDATE
               SET prefijo = excluded.prefijo, con_anio = excluded.con_anio, cifras = excluded.cifras`,
          )
          .bind(org, tipo, prefijo, conAnio, cifras)
      : db.prepare('DELETE FROM documento_codigos WHERE organizacion_id = ? AND tipo = ?').bind(org, tipo),
    auditar(c, {
      accion: 'documento.ajustes',
      objeto: `documento_codigos:${tipo}`,
      detalle: prefijo
        ? `códigos de ${tipo}: ${siguiente({ prefijo, con_anio: conAnio, cifras }, anio(), [])}`
        : `los códigos de ${tipo} se escriben a mano`,
    }),
  ]);
  return reply<'putDocumentosAjustesCodigos'>(c, { ok: true });
});

function leerCampo(b: Partial<Record<string, unknown>>, clase: Campo['clase']) {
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

ajustes.post('/ajustes/campos', async (c) => {
  requirePermiso(c, 'documentos.aprobar');
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const b = await readOpBody<'postDocumentosAjustesCampos'>(c);
  const clase = oneOf(b.clase, CLASES_DATO, 'Qué es');
  const tipo = b.tipo ? oneOf(b.tipo, TIPOS, 'Tipo') : null;
  const k = leerCampo(b, clase);
  if ((await campos(db, org)).filter((x) => !x.retirado).length >= 30) fail(409, 'Ya hay 30 datos: quita alguno antes');
  const r = await db
    .batch<{ id: number }>([
      db
        .prepare(
          `INSERT INTO documento_campos (organizacion_id, nombre, clase, opciones, tipo, cuando)
           VALUES (?, ?, ?, ?, ?, ?) RETURNING id`,
        )
        .bind(org, k.nombre, clase, k.opciones, tipo, k.cuando),
      auditar(c, {
        ...{ accion: 'documento.ajustes', objeto: 'documento_campos', detalle: `dato nuevo: ${k.nombre}` },
      }),
    ])
    .catch(repetido);
  return reply<'postDocumentosAjustesCampos'>(c, { id: r[0]!.results[0]!.id }, 201);
});

/** Cambiar un dato o dejar de pedirlo. Lo que es (texto, número…) no cambia: lo ya escrito no encajaría. */
ajustes.put('/ajustes/campos/:id', async (c) => {
  requirePermiso(c, 'documentos.aprobar');
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const b = await readOpBody<'putDocumentosAjustesCamposById'>(c);
  const antes =
    (await db
      .prepare('SELECT id, nombre, clase, opciones, cuando FROM documento_campos WHERE id = ? AND organizacion_id = ?')
      .bind(param(c), org)
      .first<{ id: number; nombre: string; clase: Campo['clase']; opciones: string; cuando: string }>()) ??
    fail(404, 'Ese dato no existe');
  const k = leerCampo(b, antes.clase);
  const retirado = flag(b.retirado, false);
  await db
    .batch([
      db
        .prepare(
          `UPDATE documento_campos SET nombre = ?, opciones = ?, cuando = ?, version = version + 1,
             retirado = CASE WHEN ? THEN COALESCE(retirado, ?) END WHERE id = ?`,
        )
        .bind(k.nombre, k.opciones, k.cuando, retirado, nowStamp(), antes.id),
      auditar(c, {
        accion: 'documento.ajustes',
        objeto: `documento_campos:${antes.id}`,
        detalle: retirado
          ? `ya no se pide: ${antes.nombre}`
          : `${antes.nombre} ${antes.opciones} (${antes.cuando}) pasa a ${k.nombre} ${k.opciones} (${k.cuando})`,
      }),
    ])
    .catch(repetido);
  return reply<'putDocumentosAjustesCamposById'>(c, { ok: true });
});
