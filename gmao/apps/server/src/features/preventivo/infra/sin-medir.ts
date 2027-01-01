import type { Notificacion } from '../../notificaciones/infra/notificar.ts';
import { sinMedirDesde } from '../domain/condicion.ts';
import { ULTIMA_MEDIDA } from './puntos.ts';

/**
 * Que no lleguen medidas también es un problema: un punto que nadie mide sigue saliendo «normal» con el último valor.
 * Un aviso por máquina, no uno por punto, y solo de las que están en servicio. Se repite si otro punto de la misma
 * máquina se queda sin medir o si vuelve a pasar después de medirlo.
 */
export async function avisosSinMedir(db: D1Database, hoy: string): Promise<Notificacion[]> {
  const { results } = await db
    .prepare(
      `SELECT p.id, p.nombre, p.frecuencia_dias, ${ULTIMA_MEDIDA} AS medido, a.id AS activo_id, a.codigo,
              a.organizacion_id
         FROM puntos_medida p JOIN activos a ON a.id = p.activo_id WHERE p.activo = 1 AND a.estado = 'servicio'`,
    )
    .all<{
      id: number;
      nombre: string;
      frecuencia_dias: number;
      medido: string;
      activo_id: number;
      codigo: string;
      organizacion_id: number;
    }>();
  const porMaquina = new Map<number, typeof results>();
  for (const p of results)
    if (sinMedirDesde(p.medido, p.frecuencia_dias, hoy) !== null)
      porMaquina.set(p.activo_id, [...(porMaquina.get(p.activo_id) ?? []), p]);
  return [...porMaquina.values()].map((puntos) => {
    const viejo = puntos.reduce((x, p) => (p.medido < x.medido ? p : x));
    const nuevo = puntos.reduce((x, p) => (p.medido > x.medido ? p : x));
    const mas = puntos.length - 1;
    return {
      para: 'preventivo.gestionar',
      organizacion: viejo.organizacion_id,
      tipo: 'inspeccion',
      texto: `${viejo.codigo}: nadie mide «${viejo.nombre}» desde el ${viejo.medido.split('-').reverse().join('/')}${
        mas ? ` y ${String(mas)} ${mas === 1 ? 'punto más' : 'puntos más'}` : ''
      }`,
      enlace: mas ? '/preventivo?vista=condicion' : `/preventivo/puntos/${String(viejo.id)}`,
      clave: `sin_medir:${String(viejo.activo_id)}:${nuevo.medido}:${String(puntos.length)}`,
    };
  });
}
