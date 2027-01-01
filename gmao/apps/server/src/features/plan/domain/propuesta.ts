/**
 * Comparar planes y proponer un reparto.
 *
 * El reparto es una regla de prioridad sencilla y siempre da lo mismo con los mismos datos: se cogen las órdenes de más a
 * menos urgente y cada una se pone en el primer día en que cabe. No busca el mejor plan posible (eso es un problema de
 * optimización); da un punto de partida que una persona revisa. El hueco para urgencias se deja libre en cada jornada y
 * solo lo ocupan las órdenes urgentes. Dejar sin programar una parte de la jornada es lo habitual en los talleres con
 * mucho correctivo (Palmer, «Maintenance Planning and Scheduling Handbook», 4.ª ed., McGraw-Hill, 2019).
 */

export interface OrdenPlan {
  id: number;
  activo_id: number;
  prioridad: number;
  estado: string;
  especialidad: string;
  asignado_id: number | null;
  fecha_programada: string | null;
  horas_estimadas: number | null;
  limite: string | null;
  parada: string | null;
  falta: readonly string[];
}
export interface PersonaPlan {
  id: number;
  especialidad: string;
  dias: readonly { dia: string; libres: number }[];
}

const dos = (n: number) => Math.round(n * 100) / 100;
const clave = (persona: number, dia: string) => `${persona} ${dia}`;

/** Horas puestas a cada persona cada día. */
function cargas(ordenes: readonly OrdenPlan[]): Map<string, number> {
  const c = new Map<string, number>();
  for (const o of ordenes)
    if (o.asignado_id && o.fecha_programada) {
      const k = clave(o.asignado_id, o.fecha_programada);
      c.set(k, (c.get(k) ?? 0) + (o.horas_estimadas ?? 0));
    }
  return c;
}

/** Las horas de una jornada que se pueden llenar sin tocar el hueco. `reserva`: tanto por ciento. */
export const sinHueco = (libres: number, reserva: number): number => dos(libres * (1 - reserva / 100));

export interface Medida {
  puestas: number;
  horas: number;
  /** Abiertas sin día, sin persona o atrasadas. */
  sin_poner: number;
  urgentes_sin_poner: number;
  /** Se harían después de su plazo, o su plazo acaba en el periodo y no tienen día. */
  tarde: number;
  /** Jornadas con más horas puestas que horas libres, y cuántas horas de más. */
  jornadas_llenas: number;
  horas_de_mas: number;
  /** Jornadas que se comen el hueco para urgencias sin pasarse de horas. */
  sin_hueco: number;
}

/** Cómo queda un plan de `desde` a `hasta`. */
export function medir(
  ordenes: readonly OrdenPlan[],
  personas: readonly PersonaPlan[],
  { desde, hasta, reserva }: { desde: string; hasta: string; reserva: number },
): Medida {
  const puesta = (o: OrdenPlan) =>
    Boolean(o.asignado_id && o.fecha_programada && o.fecha_programada >= desde && o.fecha_programada <= hasta);
  const puestas = ordenes.filter(puesta);
  const sueltas = ordenes.filter((o) => !puesta(o));
  const carga = cargas(puestas);
  let jornadas_llenas = 0;
  let sin_hueco = 0;
  let horas_de_mas = 0;
  for (const p of personas)
    for (const d of p.dias) {
      const h = dos(carga.get(clave(p.id, d.dia)) ?? 0);
      if (h > d.libres) {
        jornadas_llenas++;
        horas_de_mas += h - d.libres;
      } else if (h > sinHueco(d.libres, reserva)) sin_hueco++;
    }
  return {
    puestas: puestas.length,
    horas: dos(puestas.reduce((s, o) => s + (o.horas_estimadas ?? 0), 0)),
    sin_poner: sueltas.length,
    urgentes_sin_poner: sueltas.filter((o) => o.prioridad === 1).length,
    tarde:
      puestas.filter((o) => o.limite && o.fecha_programada! > o.limite).length +
      sueltas.filter((o) => o.limite && o.limite <= hasta).length,
    jornadas_llenas,
    horas_de_mas: dos(horas_de_mas),
    sin_hueco,
  };
}

export type SinSitio = 'horas' | 'material' | 'freno' | 'gasto' | 'nadie' | 'larga' | 'sitio';
export interface Propuesta {
  cambios: { id: number; fecha: string | null; persona: number | null }[];
  /** Las que no se han podido poner y por qué. */
  sin_sitio: { id: number; motivo: SinSitio }[];
}

/**
 * Reparte las órdenes. `mover`: también las que ya tienen día, para hacer sitio a lo urgente; cada una intenta quedarse
 * donde estaba. No se tocan las empezadas ni las que son de una parada. `noPuede` dice quién no está habilitado.
 * Las órdenes llegan ya de más a menos urgente (prioridad para planificar, plazo, criticidad y antigüedad).
 * El hueco para urgencias solo lo ocupan las que son urgentes de verdad, no las que se adelantan al planificar.
 */
export function proponer(
  ordenes: readonly OrdenPlan[],
  personas: readonly PersonaPlan[],
  op: { hoy: string; reserva: number; mover: boolean; noPuede: (persona: number, activo: number) => boolean },
): Propuesta {
  const dias = [...new Set(personas.flatMap((p) => p.dias.map((d) => d.dia)))].filter((d) => d >= op.hoy).sort();
  const libres = new Map(personas.flatMap((p) => p.dias.map((d) => [clave(p.id, d.dia), d.libres] as const)));
  const puesta = (o: OrdenPlan) => Boolean(o.asignado_id && o.fecha_programada && dias.includes(o.fecha_programada));
  const quieta = (o: OrdenPlan) =>
    o.parada !== null || !['pendiente', 'asignada'].includes(o.estado) || (puesta(o) && !op.mover);
  const carga = cargas(ordenes.filter(quieta));
  const r: Propuesta = { cambios: [], sin_sitio: [] };
  for (const o of ordenes) {
    if (quieta(o)) continue;
    const horas = o.horas_estimadas;
    const falta =
      (['material', 'freno', 'gasto'] as const).find((f) => o.falta.includes(f)) ??
      (o.falta.includes('seguridad') ? 'freno' : undefined);
    const no = (motivo: SinSitio) => {
      r.sin_sitio.push({ id: o.id, motivo });
      // La que tenía día y ya no cabe se queda sin él: si no, seguiría contando en una jornada llena.
      if (puesta(o)) r.cambios.push({ id: o.id, fecha: null, persona: o.asignado_id });
    };
    // Lo que no se puede hacer todavía no se pone, pero si ya tenía día no se le quita.
    if (falta || horas === null) {
      if (puesta(o)) sumar(carga, o.asignado_id!, o.fecha_programada!, horas ?? 0);
      else no(falta ?? 'horas');
      continue;
    }
    const valen = personas.filter(
      (p) =>
        !op.noPuede(p.id, o.activo_id) &&
        (p.id === o.asignado_id || !o.especialidad || p.especialidad === o.especialidad),
    );
    if (!valen.length) {
      no('nadie');
      continue;
    }
    const cabe = (p: PersonaPlan, dia: string) => {
      const total = libres.get(clave(p.id, dia)) ?? 0;
      const tope = o.prioridad === 1 ? total : sinHueco(total, op.reserva);
      return total > 0 && dos((carga.get(clave(p.id, dia)) ?? 0) + horas) <= tope;
    };
    const suya = valen.find((p) => p.id === o.asignado_id);
    let sitio: { persona: number; dia: string } | null = null;
    // Lo urgente va cuanto antes; lo demás intenta quedarse en su día.
    if (puesta(o) && o.prioridad !== 1 && suya && cabe(suya, o.fecha_programada!))
      sitio = { persona: suya.id, dia: o.fecha_programada! };
    for (const dia of sitio ? [] : dias) {
      const libresEse = valen
        .filter((p) => cabe(p, dia))
        .sort(
          (a, b) =>
            Number(b.id === o.asignado_id) - Number(a.id === o.asignado_id) ||
            (carga.get(clave(a.id, dia)) ?? 0) - (carga.get(clave(b.id, dia)) ?? 0) ||
            a.id - b.id,
        );
      if (libresEse[0]) {
        sitio = { persona: libresEse[0].id, dia };
        break;
      }
    }
    if (!sitio) {
      const mayor = Math.max(0, ...valen.flatMap((p) => dias.map((d) => libres.get(clave(p.id, d)) ?? 0)));
      no(horas > (o.prioridad === 1 ? mayor : sinHueco(mayor, op.reserva)) ? 'larga' : 'sitio');
      continue;
    }
    sumar(carga, sitio.persona, sitio.dia, horas);
    if (sitio.persona !== o.asignado_id || sitio.dia !== o.fecha_programada)
      r.cambios.push({ id: o.id, fecha: sitio.dia, persona: sitio.persona });
  }
  return r;
}

const sumar = (carga: Map<string, number>, persona: number, dia: string, horas: number) =>
  carga.set(clave(persona, dia), (carga.get(clave(persona, dia)) ?? 0) + horas);
