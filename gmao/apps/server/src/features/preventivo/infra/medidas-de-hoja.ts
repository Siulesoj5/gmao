import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { leerFilas } from '../../importar/domain/filas.ts';
import { huella, leerMedidas, type MedidaDeHoja, type PuntoDeHoja } from '../domain/medidas-de-hoja.ts';
import { generarCondicionales } from './generar.ts';

/**
 * Traer de una vez las medidas de una hoja, de un aparato o de otro programa. Con `validar` solo se mira. O entran todas
 * o ninguna, y lo que ya estaba no entra dos veces.
 */
export const medidasDeHoja = new Hono<AppEnv>();

medidasDeHoja.post('/lecturas/importar', async (c) => {
  requirePermiso(c, 'preventivo.medir');
  const db = c.env.DB;
  const u = c.get('user');
  const b = await readOpBody<'postPuntosLecturasImportar'>(c);
  const filas = leerFilas(b.filas);
  const hoy = new Date().toISOString().slice(0, 10);
  const puntos = await db
    .prepare(
      `SELECT p.id, a.codigo AS maquina, p.nombre FROM puntos_medida p JOIN activos a ON a.id = p.activo_id
       WHERE p.activo = 1 AND a.estado <> 'baja' AND ${filtroActivos(u)}`,
    )
    .all<PuntoDeHoja>();
  const { buenas, errores, vacias } = leerMedidas(filas, puntos.results, hoy);
  const estaban = await db
    .prepare(
      `SELECT l.punto_id, l.fecha, l.valor, l.origen_id FROM json_each(?) j JOIN lecturas l
         ON l.punto_id = j.value ->> 'punto_id' AND l.origen_id = j.value ->> 'origen_id'
       UNION ALL SELECT l.punto_id, l.fecha, l.valor, NULL FROM json_each(?) j JOIN lecturas l
         ON l.punto_id = j.value ->> 'punto_id' AND l.fecha = j.value ->> 'fecha' AND l.valor = j.value ->> 'valor'`,
    )
    .bind(...[true, false].map((con) => JSON.stringify(buenas.filter((m) => (m.origen_id !== null) === con))))
    .all<Omit<MedidaDeHoja, 'comentario'>>();
  const vistas = new Set(estaban.results.map(huella));
  const nuevas = buenas.filter((m) => {
    const k = huella(m);
    if (vistas.has(k)) return false;
    vistas.add(k);
    return true;
  });
  const r = { nuevas: nuevas.length, repetidas: buenas.length - nuevas.length, vacias, errores, ordenes: 0 };
  if (b.validar || errores.length || !nuevas.length) return reply<'postPuntosLecturasImportar'>(c, r);
  await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO lecturas (punto_id, fecha, valor, origen_id, comentario, usuario_id)
         SELECT value ->> 'punto_id', value ->> 'fecha', value ->> 'valor', value ->> 'origen_id', value ->> 'comentario', ?
         FROM json_each(?)`,
      )
      .bind(u.id, JSON.stringify(nuevas)),
    auditar(c, {
      ...{ accion: 'puntos.importar', modulo: 'preventivo', objeto: 'puntos_medida' },
      detalle: `${nuevas.length} medidas de una hoja`,
    }),
  ]);
  return reply<'postPuntosLecturasImportar'>(c, {
    ...r,
    ordenes: await generarCondicionales(db, hoy, undefined, orgDe(u)),
  });
});
