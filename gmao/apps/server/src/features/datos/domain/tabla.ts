import type { CampoRestringible } from '../../restricciones/domain/reglas.ts';
import type { SessionUser } from '../../../shared/user.ts';
import type { Modulo } from '../../organizaciones/domain/herencia.ts';
import type { Permiso } from '../../usuarios/domain/roles.ts';

/**
 * Cómo se describe una tabla de la base de datos para verla desde las tablas maestras. Todo el SQL sale de estas
 * definiciones, escritas en el código: de la petición solo llegan el nombre de la tabla, la búsqueda y la página.
 */

/**
 * Cómo se enseña una columna. `fecha_hora` es un sello en UTC; `accion` y `permisos` son códigos que la pantalla
 * traduce a su nombre.
 */
export type TipoColumna = 'texto' | 'numero' | 'importe' | 'fecha' | 'fecha_hora' | 'si_no' | 'accion' | 'permisos';

export interface Columna {
  nombre: string;
  sql: string;
  tipo: TipoColumna;
  /** Si la celda es el nombre de una persona, la expresión con su número (al pulsarla sale su ficha). */
  persona?: string;
  /** Solo la ve quien tiene este permiso, además del de la tabla. */
  permiso?: Permiso;
  /** Un campo que se puede restringir (ADR 0031): no sale a quien no lo puede ver. */
  campo?: CampoRestringible;
}

export interface TablaDatos {
  nombre: string;
  /** Para qué sirve, en una frase. */
  uso: string;
  /** Las tablas de la base de datos que se ven aquí enteras (lo comprueba una prueba). */
  cubre: readonly string[];
  permiso: Permiso;
  modulo?: Modulo;
  /** Lo que va detrás de FROM, con sus uniones. */
  desde: string;
  /** Condición que deja solo las filas que puede ver la persona. */
  filtro: (u: SessionUser) => string;
  columnas: readonly Columna[];
  orden: string;
  /** La pantalla del programa donde se añaden y se cambian estos datos. */
  pantalla: string;
  /** Expresión SQL con la dirección de la pantalla donde se cambia esa fila (o null si no se cambia en ninguna). */
  enlace: string;
}

export interface GrupoDatos {
  grupo: string;
  tablas: Readonly<Record<string, TablaDatos>>;
}

const columna =
  (tipo: TipoColumna) =>
  (nombre: string, sql: string, permiso?: Permiso): Columna => ({ nombre, sql, tipo, ...(permiso ? { permiso } : {}) });
export const texto = columna('texto');
export const num = columna('numero');
export const importe = columna('importe');
export const fecha = columna('fecha');
export const sello = columna('fecha_hora');
export const siNo = columna('si_no');
export const accion = columna('accion');
export const permisos = columna('permisos');

/** Una columna con un código fijo del programa, traducido a su nombre (así también se busca por él). */
export const opcion = (nombre: string, sql: string, valores: Readonly<Record<string, string>>): Columna =>
  texto(
    nombre,
    `CASE ${sql} ${Object.entries(valores)
      .map(([k, v]) => `WHEN '${k}' THEN '${v}'`)
      .join(' ')} ELSE ${sql} END`,
  );

/** El nombre de una persona a partir de la columna que guarda quién es. */
export const persona = (nombre: string, sql: string): Columna => ({
  ...texto(nombre, `(SELECT pe.nombre FROM usuarios pe WHERE pe.id = ${sql})`),
  persona: sql,
});

/** El nombre de un código de una tabla maestra (o el código, si ya no está). */
export const maestro = (nombre: string, sql: string, tabla: string): Columna =>
  texto(nombre, `COALESCE((SELECT ma.nombre FROM ${tabla} ma WHERE ma.codigo = ${sql}), ${sql})`);

/** Las columnas de una tabla que ve la persona. */
export const columnasVisibles = (
  t: TablaDatos,
  u: Pick<SessionUser, 'permisos'>,
  ocultos: ReadonlySet<string> = new Set(),
): Columna[] =>
  t.columnas.filter((c) => (!c.permiso || u.permisos.includes(c.permiso)) && !(c.campo && ocultos.has(c.campo)));

/** ¿Puede ver la persona esta tabla? Por su permiso y porque el módulo esté activado. */
export const visible = (t: TablaDatos, u: Pick<SessionUser, 'permisos' | 'modulos'>): boolean =>
  u.permisos.includes(t.permiso) && (!t.modulo || u.modulos[t.modulo]);

/** D1 no admite expresiones de más de 100 niveles, y cada «||» seguido añade uno: se unen por grupos. */
export const SEGUIDAS = 10;

/** Une textos para buscar en todos a la vez, con un separador que nadie escribe. */
export function juntar(sql: readonly string[]): string {
  if (sql.length <= SEGUIDAS) return sql.join(' || char(31) || ') || "''";
  const grupos: string[] = [];
  for (let i = 0; i < sql.length; i += SEGUIDAS) grupos.push(`(${juntar(sql.slice(i, i + SEGUIDAS))})`);
  return juntar(grupos);
}
