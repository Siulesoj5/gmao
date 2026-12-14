import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso } from '../../../shared/acceso.ts';
import { type OpResponse, reply } from '../../../shared/contract.ts';

type Taxonomia = OpResponse<'getTaxonomia'>;
interface Clase {
  id: number;
  codigo: string;
  nombre: string;
}
interface Subunidad extends Clase {
  clase_id: number;
}
interface Elemento extends Clase {
  subunidad_id: number;
  mecanismo_esperado: string | null;
}

/**
 * La taxonomía de fallos completa, para los desplegables del cierre de las órdenes y la pantalla de consulta.
 * Se monta en /api/taxonomia. Por ahora es de solo lectura: el borrador está en la migración 0002.
 */
export const taxonomia = new Hono<AppEnv>();
taxonomia.use('*', conPermiso('taxonomia.ver'));

taxonomia.get('/', async (c) => {
  const db = c.env.DB;
  const lista = async <T>(sql: string): Promise<T[]> => (await db.prepare(sql).all<T>()).results;
  const [clases, subunidades, elementos, modos, mecanismos, causas, deteccion] = await Promise.all([
    lista<Clase>('SELECT id, codigo, nombre FROM tax_clases ORDER BY nombre'),
    lista<Subunidad>('SELECT id, clase_id, codigo, nombre FROM tax_subunidades ORDER BY id'),
    lista<Elemento>('SELECT id, subunidad_id, codigo, nombre, mecanismo_esperado FROM tax_elementos ORDER BY id'),
    lista<Taxonomia['modos'][number]>('SELECT codigo, nombre FROM tax_modos ORDER BY rowid'),
    lista<Taxonomia['mecanismos'][number]>('SELECT codigo, grupo, nombre FROM tax_mecanismos ORDER BY codigo'),
    lista<Taxonomia['causas'][number]>('SELECT codigo, grupo, nombre FROM tax_causas ORDER BY codigo'),
    lista<Taxonomia['deteccion'][number]>('SELECT codigo, nombre FROM tax_deteccion ORDER BY rowid'),
  ]);
  const arbol = clases.map((cl) => ({
    ...cl,
    subunidades: subunidades
      .filter((s) => s.clase_id === cl.id)
      .map((s) => ({
        id: s.id,
        codigo: s.codigo,
        nombre: s.nombre,
        elementos: elementos
          .filter((e) => e.subunidad_id === s.id)
          .map(({ id, codigo, nombre, mecanismo_esperado }) => ({ id, codigo, nombre, mecanismo_esperado })),
      })),
  }));
  return reply<'getTaxonomia'>(c, { clases: arbol, modos, mecanismos, causas, deteccion });
});
