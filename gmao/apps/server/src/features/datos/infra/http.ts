import { RECURSOS } from '../../restricciones/domain/reglas.ts';
import { limites } from '../../restricciones/infra/http.ts';
import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { type OpResponse, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { optionalNumber, optionalText } from '../../../shared/http.ts';
import { GRUPOS, TABLAS } from '../domain/definiciones.ts';
import { columnasVisibles, visible } from '../domain/tabla.ts';

/**
 * Los datos del programa vistos desde las tablas maestras: qué tablas puede ver la persona y sus filas, por páginas.
 * Solo se lee: cada fila lleva la dirección de la pantalla donde se cambia, que comprueba sus propios permisos y
 * reglas. Se monta en /api/datos.
 */
export const datos = new Hono<AppEnv>();

const POR_PAGINA = 50;
const MAXIMO_POR_PAGINA = 500;

/** D1 no admite más de 100 columnas en un resultado, y hay más tablas que contar. */
const CUENTAS_POR_CONSULTA = 50;

type Celda = string | number | null;

datos.get('/', async (c) => {
  const u = c.get('user');
  const grupos = GRUPOS.map((g) => ({
    grupo: g.grupo,
    tablas: Object.entries(g.tablas).filter(([, t]) => visible(t, u)),
  })).filter((g) => g.tablas.length > 0);
  const todas = grupos.flatMap((g) => g.tablas);
  // Muchas cuentas en cada consulta (cada una es una columna del resultado) y todas en un solo viaje a la base de datos.
  const consultas: D1PreparedStatement[] = [];
  for (let i = 0; i < todas.length; i += CUENTAS_POR_CONSULTA)
    consultas.push(
      c.env.DB.prepare(
        `SELECT ${todas
          .slice(i, i + CUENTAS_POR_CONSULTA)
          .map(([clave, t]) => `(SELECT COUNT(*) FROM ${t.desde} WHERE ${t.filtro(u)}) AS ${clave}`)
          .join(', ')}`,
      ),
    );
  const cuentas: Record<string, number> = consultas.length
    ? Object.assign({}, ...(await c.env.DB.batch<Record<string, number>>(consultas)).map((r) => r.results[0]))
    : {};
  return reply<'getDatos'>(
    c,
    grupos.map((g) => ({
      grupo: g.grupo,
      tablas: g.tablas.map(([clave, t]) => ({
        clave,
        nombre: t.nombre,
        uso: t.uso,
        total: cuentas[clave] ?? 0,
      })),
    })),
  );
});

datos.get('/:tabla', async (c) => {
  const u = c.get('user');
  const clave = c.req.param('tabla');
  const t = Object.hasOwn(TABLAS, clave) ? TABLAS[clave]! : fail(404, 'Esa tabla no existe');
  if (!visible(t, u)) fail(403, 'No tienes permiso para ver esta tabla');
  // Los campos restringidos que no puede ver no salen, ni se busca por ellos (ADR 0031).
  const ocultos = new Set(
    (
      await Promise.all(RECURSOS.map(async (r) => (await limites(c.env.DB, u, r)).ocultos.map((k) => `${r}.${k}`)))
    ).flat(),
  );
  const columnas = columnasVisibles(t, u, ocultos);
  const buscar = optionalText(c.req.query('buscar'), 100);
  const pagina = Math.round(optionalNumber(c.req.query('pagina'), 'Página', 1, 1e6) ?? 1);
  const cuantas = Math.round(
    optionalNumber(c.req.query('por_pagina'), 'Filas por página', 1, MAXIMO_POR_PAGINA) ?? POR_PAGINA,
  );
  // Se busca solo en lo que la persona ve: si no, encontrar una fila ya diría algo de una columna que no se le enseña.
  const buscable = columnas
    .filter((x) => x.tipo === 'texto' || x.tipo === 'numero')
    .map((x) => `COALESCE(${x.sql}, '')`);
  const donde = `FROM ${t.desde} WHERE ${t.filtro(u)}${
    buscar ? ` AND instr(lower(${buscable.join(' || char(31) || ')}), lower(?)) > 0` : ''
  }`;
  const binds = buscar ? [buscar] : [];
  const db = c.env.DB;
  const [cuenta, filas] = await db.batch<Record<string, Celda>>([
    db.prepare(`SELECT COUNT(*) AS n ${donde}`).bind(...binds),
    db
      .prepare(
        `SELECT ${t.enlace} AS enlace, ${columnas.flatMap((x, i) => [`${x.sql} AS c${i}`, ...(x.persona ? [`${x.persona} AS p${i}`] : [])]).join(', ')} ${donde}
         ORDER BY ${t.orden} LIMIT ? OFFSET ?`,
      )
      .bind(...binds, cuantas, (pagina - 1) * cuantas),
  ]);
  const cuerpo: OpResponse<'getDatosByTabla'> = {
    nombre: t.nombre,
    uso: t.uso,
    pantalla: t.pantalla,
    columnas: columnas.map(({ nombre, tipo }) => ({ nombre, tipo })),
    filas: (filas?.results ?? []).map((f) => ({
      enlace: f.enlace === null ? null : String(f.enlace),
      celdas: columnas.map((_, i) => f[`c${i}`] ?? null),
      personas: columnas.map((x, i) => (x.persona && f[`p${i}`] ? Number(f[`p${i}`]) : null)),
    })),
    total: Number(cuenta?.results[0]?.n ?? 0),
    pagina,
    por_pagina: cuantas,
  };
  return reply<'getDatosByTabla'>(c, cuerpo);
});
