import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { requireCatalogoComun, requirePermiso } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { param } from '../../../shared/http.ts';
import { camposHusillo, camposRodamiento, frecuenciasDefecto } from '../domain/datos-tecnicos.ts';

/**
 * Datos técnicos de un repuesto que es un rodamiento o un husillo de bolas. Se monta dentro de /api/almacen, que ya
 * comprueba el permiso para verlo.
 */
export const datosTecnicos = new Hono<AppEnv>();

type Datos = OpResponse<'getAlmacenRepuestosByIdDatosTecnicos'>;
const RUTA = '/repuestos/:id/datos-tecnicos';

datosTecnicos.get(RUTA, async (c) => {
  const db = c.env.DB;
  const id = param(c);
  const [r, h] = await Promise.all([
    db
      .prepare(
        `SELECT tipo, diametro_interior, diametro_exterior, ancho, carga_dinamica, carga_estatica, carga_fatiga,
           velocidad_limite, elementos, diametro_elemento, diametro_paso, angulo_contacto
         FROM datos_rodamiento WHERE repuesto_id = ?`,
      )
      .bind(id)
      .first<Omit<NonNullable<Datos['rodamiento']>, 'frecuencias'>>(),
    db
      .prepare(
        `SELECT diametro_nominal, paso, diametro_bola, vueltas_cargadas, longitud_roscada, clase_tolerancia,
           carga_dinamica, carga_estatica, velocidad_limite FROM datos_husillo WHERE repuesto_id = ?`,
      )
      .bind(id)
      .first<NonNullable<Datos['husillo']>>(),
  ]);
  return reply<'getAlmacenRepuestosByIdDatosTecnicos'>(c, {
    rodamiento: r && { ...r, frecuencias: frecuenciasDefecto(r) },
    husillo: h,
  });
});

/** Deja los datos como llegan: los de un rodamiento, los de un husillo o ninguno. */
datosTecnicos.put(RUTA, async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  requireCatalogoComun(c);
  const db = c.env.DB;
  const id = param(c);
  if (!(await db.prepare('SELECT 1 FROM repuestos WHERE id = ?').bind(id).first())) fail(404, 'Ese repuesto no existe');
  const b = await readOpBody<'putAlmacenRepuestosByIdDatosTecnicos'>(c);
  if (b.rodamiento && b.husillo) fail(400, 'Un repuesto es un rodamiento o un husillo, no las dos cosas');
  const guardar = (tabla: string, f: Record<string, string | number | null>) =>
    db
      .prepare(
        `INSERT INTO ${tabla} (repuesto_id, ${Object.keys(f).join(', ')})
         VALUES (?, ${Object.keys(f)
           .map(() => '?')
           .join(', ')})`,
      )
      .bind(id, ...Object.values(f));
  await db.batch([
    db.prepare('DELETE FROM datos_rodamiento WHERE repuesto_id = ?').bind(id),
    db.prepare('DELETE FROM datos_husillo WHERE repuesto_id = ?').bind(id),
    ...(b.rodamiento ? [guardar('datos_rodamiento', camposRodamiento(b.rodamiento))] : []),
    ...(b.husillo ? [guardar('datos_husillo', camposHusillo(b.husillo))] : []),
  ]);
  return reply<'putAlmacenRepuestosByIdDatosTecnicos'>(c, { ok: true });
});
