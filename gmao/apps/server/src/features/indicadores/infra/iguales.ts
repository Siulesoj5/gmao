import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos } from '../../../shared/acceso.ts';
import { reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { isoDate } from '../../../shared/http.ts';
import { sumarDias } from '../../preventivo/domain/vencimiento.ts';
import { compararIguales, type DatosMaquina } from '../domain/iguales.ts';
import { FALLOS } from './medir.ts';

/** Máquinas del mismo modelo, o de la misma clase, una al lado de otra (ADR 0192). Se monta en /api/indicadores/iguales. */
export const iguales = new Hono<AppEnv>();

iguales.get('/', async (c) => {
  const db = c.env.DB;
  const ver = `a.estado <> 'baja' AND ${filtroActivos(c.get('user'))}`;
  const fecha = (k: 'desde' | 'hasta', si: string) => {
    const v = c.req.query(k);
    return v ? (isoDate(v) ?? fail(400, `Fecha «${k}» no válida`)) : si;
  };
  const hasta = fecha('hasta', new Date().toISOString().slice(0, 10));
  const desde = fecha('desde', sumarDias(hasta, -365));
  if (desde > hasta) fail(400, 'La fecha «desde» va antes que «hasta»');
  const { results: grupos } = await db
    .prepare(
      `SELECT 'modelo-' || m.id AS clave, m.fabricante || ' ' || m.nombre AS nombre, COUNT(*) AS cuantas, 0 AS orden
       FROM activos a JOIN modelos_maquina m ON m.id = a.modelo_id WHERE ${ver} GROUP BY m.id HAVING COUNT(*) > 1
       UNION ALL
       SELECT 'clase-' || k.id, k.nombre, COUNT(*), 1
       FROM activos a JOIN tax_clases k ON k.id = a.clase_id WHERE ${ver} GROUP BY k.id HAVING COUNT(*) > 1
       ORDER BY orden, nombre`,
    )
    .all<{ clave: string; nombre: string; cuantas: number; orden: number }>();
  const pedida = c.req.query('grupo');
  const elegido = pedida ? (grupos.find((g) => g.clave === pedida) ?? null) : (grupos[0] ?? null);
  const [tipo, id] = (elegido?.clave ?? 'clase-0').split('-') as ['modelo' | 'clase', string];
  const suyas = `SELECT a.id FROM activos a WHERE a.${tipo}_id = ?3 AND ${ver}`;
  const { results } = await db
    .prepare(
      `SELECT a.id, a.codigo, a.nombre, COALESCE(u.horas, 0) AS horas, COALESCE(f.averias, 0) AS averias,
         COALESCE(f.con_parada, 0) AS con_parada, COALESCE(f.horas_parada, 0) AS horas_parada
       FROM activos a
         LEFT JOIN (SELECT activo_id, SUM(horas) AS horas FROM usos
           WHERE fecha BETWEEN ?1 AND ?2 AND activo_id IN (${suyas}) GROUP BY activo_id) u ON u.activo_id = a.id
         LEFT JOIN (SELECT o.activo_id, COUNT(*) AS averias, COUNT(o.horas_parada) AS con_parada,
             SUM(o.horas_parada) AS horas_parada
           FROM ordenes o WHERE ${FALLOS} AND o.activo_id IN (${suyas}) GROUP BY o.activo_id) f ON f.activo_id = a.id
       WHERE a.id IN (${suyas}) ORDER BY a.codigo`,
    )
    .bind(desde, hasta, Number(id))
    .all<DatosMaquina>();
  return reply<'getIndicadoresIguales'>(c, {
    ...{ desde, hasta, grupo: elegido?.clave ?? null },
    grupos: grupos.map(({ clave, nombre, cuantas, orden }) => ({
      ...{ clave, nombre, cuantas },
      tipo: orden ? ('clase' as const) : ('modelo' as const),
    })),
    ...compararIguales(elegido ? results : []),
  });
});
