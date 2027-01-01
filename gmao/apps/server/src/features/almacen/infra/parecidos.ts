import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { requirePermiso } from '../../../shared/acceso.ts';
import { reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { optionalText } from '../../../shared/http.ts';
import { type Comparable, mensajeParecido, Parecidos } from '../domain/parecidos.ts';

/** Repuestos del catálogo que se parecen a uno que se va a dar de alta (ADR 0180). Se monta en /api/almacen. */
export const parecidos = new Hono<AppEnv>();

interface Fila extends Comparable {
  id: number;
  activo: 0 | 1;
}

/** El catálogo entero, para comparar: los de baja también, que quizá solo hay que volver a usarlos. */
export const catalogo = async (db: D1Database): Promise<Parecidos<Fila>> =>
  new Parecidos(
    (
      await db
        .prepare('SELECT id, codigo, descripcion, fabricante, referencia_fabricante, talla, activo FROM repuestos')
        .all<Fila>()
    ).results,
  );

/** Si se parece a otro, para seguir hay que decir en qué se diferencia. Devuelve lo que se guarda. */
export async function comprobarParecidos(db: D1Database, x: Comparable, motivo: unknown): Promise<string> {
  const dicho = optionalText(motivo, 300);
  const otros = (await catalogo(db)).buscar(x);
  if (!otros.length) return '';
  return dicho || fail(409, mensajeParecido(otros.map((o) => o.x.codigo)));
}

parecidos.get('/repuestos/parecidos', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const q = (k: string, max: number) => optionalText(c.req.query(k), max);
  const otros = (await catalogo(c.env.DB)).buscar({
    codigo: q('codigo', 40),
    descripcion: q('descripcion', 200),
    fabricante: q('fabricante', 120),
    referencia_fabricante: q('referencia_fabricante', 80),
    talla: q('talla', 20),
  });
  return reply<'getAlmacenRepuestosParecidos'>(
    c,
    otros.slice(0, 10).map(({ x, porque }) => ({
      id: x.id,
      codigo: x.codigo,
      descripcion: x.descripcion,
      fabricante: x.fabricante,
      referencia_fabricante: x.referencia_fabricante,
      activo: x.activo,
      porque,
    })),
  );
});
