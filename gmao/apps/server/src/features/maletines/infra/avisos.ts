import type { Notificacion } from '../../notificaciones/infra/notificar.ts';
import { sumarDias } from '../../preventivo/domain/vencimiento.ts';
import { leerMaletines } from './consultas.ts';

/** Los maletines que toca contar y lo que caduca dentro en 30 días. */
export async function avisosDeMaletines(db: D1Database, hoy: string): Promise<Notificacion[]> {
  const pronto = sumarDias(hoy, 30);
  return (await leerMaletines(db, '1 = 1')).flatMap((m) => {
    const base = { organizacion: m.organizacion_id, tipo: 'material' as const, enlace: `/maletines/${m.id}` };
    const almacen = { ...base, para: 'almacen.gestionar' as const };
    return [
      ...(m.toca <= hoy
        ? [
            {
              ...(m.persona_id === null ? almacen : { ...base, para: [m.persona_id] }),
              texto: `Toca contar lo que hay en el maletín «${m.nombre}»`,
              clave: `maletin:${m.id}:${m.toca}`,
            },
          ]
        : []),
      ...m.contenido
        .filter((x) => x.caduca !== null && x.caduca <= pronto)
        .map((x) => ({
          ...almacen,
          texto: `Maletín «${m.nombre}»: «${x.nombre}» ${x.caduca! < hoy ? 'caducó' : 'caduca'} el ${x.caduca}`,
          clave: `maletin-caduca:${x.id}:${x.caduca}`,
        })),
    ];
  });
}
