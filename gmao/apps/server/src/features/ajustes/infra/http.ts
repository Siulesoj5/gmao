import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { requirePermiso } from '../../../shared/acceso.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { optionalText } from '../../../shared/http.ts';
import { guardarPolitica } from '../../maestros/infra/gobierno.ts';
import { validarMaestros } from '../../maestros/infra/fichas.ts';

/**
 * Ajustes generales. `validar_maestros`: los códigos nuevos del catálogo común los valida otra persona. `codigo_fuente` es el enlace al repositorio que enseña la pantalla: con la licencia AGPL, quien
 * ofrece el programa por internet tiene que dar acceso a su código.
 */
const CLAVES = ['nombre_taller', 'codigo_fuente'] as const;

async function leer(db: D1Database): Promise<Record<(typeof CLAVES)[number], string>> {
  const { results } = await db.prepare('SELECT clave, valor FROM ajustes').all<{ clave: string; valor: string }>();
  const mapa = new Map(results.map((r) => [r.clave, r.valor]));
  return { nombre_taller: mapa.get('nombre_taller') ?? '', codigo_fuente: mapa.get('codigo_fuente') ?? '' };
}

/** Lo que cualquiera puede ver, sin sesión: el nombre del taller y el enlace al código. Se monta en /api/acerca. */
export const acerca = new Hono<AppEnv>();
acerca.get('/', async (c) => {
  const a = await leer(c.env.DB);
  return reply<'getAcerca'>(c, { nombre_taller: a.nombre_taller, codigo_fuente: a.codigo_fuente || null });
});

/** Cambiar los ajustes: administradores. Se monta en /api/ajustes. */
export const ajustes = new Hono<AppEnv>();

ajustes.get('/', async (c) => {
  requirePermiso(c, 'ajustes.gestionar');
  return reply<'getAjustes'>(c, { ...(await leer(c.env.DB)), validar_maestros: await validarMaestros(c.env.DB) });
});

ajustes.put('/', async (c) => {
  requirePermiso(c, 'ajustes.gestionar');
  const b = await readOpBody<'putAjustes'>(c);
  const fuente = optionalText(b.codigo_fuente, 300);
  if (fuente && !/^https:\/\/\S+$/.test(fuente)) fail(400, 'El enlace al código tiene que empezar por https://');
  const valores = { nombre_taller: optionalText(b.nombre_taller, 120), codigo_fuente: fuente };
  await c.env.DB.batch([
    ...CLAVES.map((k) =>
      c.env.DB.prepare(
        'INSERT INTO ajustes (clave, valor) VALUES (?, ?) ON CONFLICT (clave) DO UPDATE SET valor = excluded.valor',
      ).bind(k, valores[k]),
    ),
    // Si no llega, se deja como está.
    ...(b.validar_maestros === undefined ? [] : [guardarPolitica(c.env.DB, b.validar_maestros)]),
  ]);
  return reply<'putAjustes'>(c, { ok: true });
});
