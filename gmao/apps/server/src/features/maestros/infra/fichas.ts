import type { Context } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { tiene } from '../../../shared/acceso.ts';
import { fail } from '../../../shared/errors.ts';
import { oneOf } from '../../../shared/http.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { cadena } from '../../organizaciones/domain/arbol.ts';
import { estadoDe, type EstadoMaestro } from '../domain/gobierno.ts';
import { normalizar } from '../domain/normalizar.ts';
import { type Lista, LISTAS, type NombreLista, NOMBRES_LISTAS } from '../domain/listas.ts';

/**
 * Lo común a las rutas de las tablas maestras: qué tabla se pide, sus filas con su estado y su ámbito, quién puede
 * cambiar cada código y la política de validación.
 */

export type ListaElegida = Lista & { clave: NombreLista };

export const listaDe = (c: { req: { param(k: string): string | undefined } }): ListaElegida => {
  const clave = oneOf(c.req.param('lista'), NOMBRES_LISTAS, 'Tabla maestra');
  return { ...LISTAS[clave], clave };
};

/** Una fila de una tabla maestra, con lo que la gobierna. */
export interface FilaMaestra {
  codigo: string;
  nombre: string;
  detalle: string | null;
  numero: number | null;
  activo: number;
  usos: number;
  estado: EstadoMaestro;
  /** Organización de la que es la extensión local, o null si es del catálogo común. */
  organizacion_id: number | null;
  local: string | null;
  propuesto_por_id: number | null;
  propuesto_por: string | null;
  sustituido_por: string | null;
  externos: number;
  traducciones: Record<string, string>;
  /** Otras formas de llamarlo, para encontrarlo. */
  sinonimos: string[];
  conversion: { dimension: string; factor: number | null; desplazamiento: number } | null;
}

/** Todas las filas de la tabla, de todos los ámbitos y estados (para comprobar códigos repetidos). */
export async function leerTabla(db: D1Database, l: ListaElegida): Promise<FilaMaestra[]> {
  return (await leerTablas(db, [l]))[0]!;
}

/** Lo mismo de varias tablas, en una sola petición a la base de datos. */
export async function leerTablas(db: D1Database, listas: readonly ListaElegida[]): Promise<FilaMaestra[][]> {
  const r = await db.batch<Record<string, unknown>>(listas.flatMap((l) => sentenciasTabla(db, l)));
  return listas.map((l, i) =>
    filasDe(l, r[3 * i]?.results ?? [], r[3 * i + 1]?.results ?? [], r[3 * i + 2]?.results ?? []),
  );
}

function sentenciasTabla(db: D1Database, l: ListaElegida): D1PreparedStatement[] {
  const detalle = l.detalle ? `t.${l.detalle.columna}` : 'NULL';
  // Contar de una vez todos los códigos de cada tabla la lee una sola vez; código a código, una vez por cada uno.
  const juntos: string[] = [];
  const usos = l.usos
    .map((u) => {
      const [, tabla, columna] = /^SELECT COUNT\(\*\) FROM (\w+) WHERE (\w+) = \?$/.exec(u) ?? [];
      if (!tabla) return `(${u.replace('= ?', '= t.codigo')})`;
      const k = `u${juntos.length}`;
      juntos.push(
        `LEFT JOIN (SELECT ${columna} AS k, COUNT(*) AS n FROM ${tabla} GROUP BY ${columna}) ${k} ON ${k}.k = t.codigo`,
      );
      return `COALESCE(${k}.n, 0)`;
    })
    .join(' + ');
  const unidades = l.tabla === 'unidades';
  return [
    db
      .prepare(
        `SELECT t.codigo, t.nombre, ${detalle} AS detalle, ${l.numero ? `t.${l.numero.columna}` : 'NULL'} AS numero,
           t.activo, ${usos} AS usos, f.estado AS ficha_estado, f.organizacion_id, o.nombre AS local,
           f.propuesto_por AS propuesto_por_id, p.nombre AS propuesto_por, f.sustituido_por,
           (SELECT COUNT(*) FROM maestro_codigos_externos e WHERE e.lista = ?1 AND e.codigo = t.codigo) AS externos
           ${unidades ? ', t.dimension, t.factor, t.desplazamiento' : ''}
         FROM ${l.tabla} t
           LEFT JOIN maestro_fichas f ON f.lista = ?1 AND f.codigo = t.codigo
           LEFT JOIN organizaciones o ON o.id = f.organizacion_id
           LEFT JOIN usuarios p ON p.id = f.propuesto_por ${juntos.join(' ')}`,
      )
      .bind(l.clave),
    db.prepare('SELECT codigo, idioma, nombre FROM maestro_traducciones WHERE lista = ?').bind(l.clave),
    db.prepare('SELECT codigo, nombre FROM maestro_sinonimos WHERE lista = ? ORDER BY codigo, normal').bind(l.clave),
  ];
}

function filasDe(
  l: ListaElegida,
  results: readonly Record<string, unknown>[],
  traducciones: readonly Record<string, unknown>[],
  sinonimos: readonly Record<string, unknown>[],
): FilaMaestra[] {
  const unidades = l.tabla === 'unidades';
  const porCodigo = new Map<string, Record<string, string>>();
  for (const t of traducciones as { codigo: string; idioma: string; nombre: string }[])
    porCodigo.set(t.codigo, { ...porCodigo.get(t.codigo), [t.idioma]: t.nombre });
  const otros = new Map<string, string[]>();
  for (const s of sinonimos as { codigo: string; nombre: string }[])
    otros.set(s.codigo, [...(otros.get(s.codigo) ?? []), s.nombre]);
  return results.map((r) => ({
    codigo: String(r.codigo),
    nombre: String(r.nombre),
    detalle: (r.detalle as string | null) ?? null,
    numero: (r.numero as number | null) ?? null,
    activo: Number(r.activo),
    usos: Number(r.usos),
    estado: estadoDe(r.ficha_estado ? { estado: String(r.ficha_estado) } : null, Number(r.activo)),
    organizacion_id: (r.organizacion_id as number | null) ?? null,
    local: (r.local as string | null) ?? null,
    propuesto_por_id: (r.propuesto_por_id as number | null) ?? null,
    propuesto_por: (r.propuesto_por as string | null) ?? null,
    sustituido_por: (r.sustituido_por as string | null) ?? null,
    externos: Number(r.externos),
    traducciones: porCodigo.get(String(r.codigo)) ?? {},
    sinonimos: otros.get(String(r.codigo)) ?? [],
    conversion: unidades
      ? {
          dimension: String(r.dimension),
          factor: (r.factor as number | null) ?? null,
          desplazamiento: Number(r.desplazamiento ?? 0),
        }
      : null,
  }));
}

/** Las organizaciones cuyas extensiones locales ve la persona: la suya y las de arriba. */
export async function ambitoDe(db: D1Database, u: Pick<SessionUser, 'org'>): Promise<number[]> {
  if (!u.org) return [];
  const { results } = await db
    .prepare('SELECT id, padre_id FROM organizaciones')
    .all<{ id: number; padre_id: number | null }>();
  return cadena(results, u.org.id).map((o) => o.id);
}

/** Lo que ve la persona: el catálogo común y las extensiones locales de su organización y las de arriba. */
export const visibles = (filas: readonly FilaMaestra[], ambito: readonly number[]) =>
  filas.filter((f) => f.organizacion_id === null || ambito.includes(f.organizacion_id));

/**
 * ¿Puede esta persona cambiar este código? Uno del catálogo común, quien tiene `catalogos.gestionar` (es de la
 * organización central). Una extensión local, quien administra la organización de la que es.
 */
export const puedeCambiar = (u: SessionUser, f: Pick<FilaMaestra, 'organizacion_id'>): boolean =>
  f.organizacion_id === null
    ? tiene(u, 'catalogos.gestionar')
    : tiene(u, 'organizaciones.gestionar') && u.administra.includes(f.organizacion_id);

/** El código pedido, si lo ve la persona; si no, 404. */
export async function codigoVisible(c: Context<AppEnv>, l: ListaElegida, codigo: string) {
  const db = c.env.DB;
  const [filas, ambito] = await Promise.all([leerTabla(db, l), ambitoDe(db, c.get('user'))]);
  const f = visibles(filas, ambito).find((x) => x.codigo === codigo);
  if (!f) fail(404, 'Ese código no existe');
  return { f, filas, ambito };
}

/** Exige que nada de lo que se ve se llame ya así, ni por su nombre ni por otro de los suyos. */
export function nombreLibre(nombre: string, filas: readonly FilaMaestra[]): void {
  const n = normalizar(nombre);
  for (const f of filas) {
    if (normalizar(f.nombre) === n) fail(409, `Ya existe «${f.nombre}» con el código ${f.codigo}`);
    if (f.sinonimos.some((s) => normalizar(s) === n))
      fail(409, `«${nombre}» es otra forma de llamar a «${f.nombre}» (${f.codigo})`);
  }
}

/** Las otras formas de llamar a un código, juntas y separadas por saltos de línea, para comparar con una hoja. */
export const sqlSinonimos = (lista: NombreLista, codigo: string) =>
  `(SELECT group_concat(s.nombre, char(10)) FROM maestro_sinonimos s WHERE s.lista = '${lista}' AND s.codigo = ${codigo})`;

/** Exige poder cambiar el código (403 si no). */
export function requireCambiar(c: Context<AppEnv>, f: Pick<FilaMaestra, 'organizacion_id'>): void {
  if (!puedeCambiar(c.get('user'), f))
    fail(
      403,
      f.organizacion_id === null
        ? 'Los códigos del catálogo común los cambia la organización central'
        : 'Este código es de otra organización',
    );
}

/** ¿Pide la instalación que otra persona valide los códigos nuevos del catálogo común? */
export async function validarMaestros(db: D1Database): Promise<boolean> {
  const r = await db.prepare("SELECT valor FROM ajustes WHERE clave = 'validar_maestros'").first<{ valor: string }>();
  return r?.valor === '1';
}

/** La sentencia que guarda (o cambia) la ficha de gobierno de un código. */
export const sentenciaFicha = (
  db: D1Database,
  lista: string,
  codigo: string,
  x: {
    estado: EstadoMaestro;
    organizacion_id?: number | null;
    propuesto_por?: number | null;
    validado_por?: number | null;
    sustituido_por?: string | null;
    motivo?: string;
  },
): D1PreparedStatement =>
  db
    .prepare(
      `INSERT INTO maestro_fichas (lista, codigo, estado, organizacion_id, propuesto_por, validado_por, sustituido_por, motivo)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
       ON CONFLICT (lista, codigo) DO UPDATE SET estado = excluded.estado,
         validado_por = COALESCE(excluded.validado_por, validado_por),
         sustituido_por = COALESCE(excluded.sustituido_por, sustituido_por),
         motivo = CASE WHEN excluded.motivo = '' THEN motivo ELSE excluded.motivo END, actualizado = datetime('now')`,
    )
    .bind(
      lista,
      codigo,
      x.estado,
      x.organizacion_id ?? null,
      x.propuesto_por ?? null,
      x.validado_por ?? null,
      x.sustituido_por ?? null,
      x.motivo ?? '',
    );
