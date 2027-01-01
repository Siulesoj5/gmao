/**
 * Coste estimado de las paradas: horas sin producir que no se recuperaron, por lo que se pierde en una hora.
 *
 * - Cada hora se cuenta una vez. Si dos órdenes de la misma máquina coinciden, la segunda solo cuenta lo que no coincide.
 *   Si coinciden la parada de una línea y la de una máquina que va dentro, cuenta la de la línea.
 * - Una máquina sin tarifa usa la de la máquina o la línea en la que va. Si ninguna tiene, no se sabe lo que cuesta
 *   (null, no cero).
 */
export interface Parada {
  id: number;
  activo_id: number;
  /** AAAA-MM-DD en que empezó: decide la tarifa. */
  dia: string;
  /** Cuándo empezó, en horas desde cualquier origen común. */
  inicio: number;
  horas: number;
  /** Horas cuya producción se recuperó después. */
  recuperadas: number;
}
export interface Tarifa {
  activo_id: number;
  desde: string;
  euros_hora: number;
}
export interface ParadaValorada {
  id: number;
  /** De quién es la tarifa que se ha usado. */
  ambito: number | null;
  /** Horas que ya contaba otra parada a la vez. */
  repetidas: number;
  perdidas: number;
  euros_hora: number | null;
  coste: number | null;
}

type Tramo = readonly [number, number];
const r2 = (n: number) => Math.round(n * 100) / 100;

/** La máquina y todo en lo que va dentro, de dentro afuera. Si los datos dieran la vuelta, para. */
export function cadena(activo: number, padres: ReadonlyMap<number, number | null>): number[] {
  const r: number[] = [];
  for (let x: number | null = activo; x !== null && !r.includes(x); x = padres.get(x) ?? null) r.push(x);
  return r;
}

/** Cuánto de `t` queda tapado por `otros`, sin contar dos veces donde se pisan. */
export function tapado(t: Tramo, otros: readonly Tramo[]): number {
  let hasta = t[0];
  let suma = 0;
  for (const [a, b] of [...otros].sort((x, y) => x[0] - y[0])) {
    const desde = Math.max(a, hasta);
    const fin = Math.min(b, t[1]);
    if (fin > desde) {
      suma += fin - desde;
      hasta = fin;
    }
  }
  return suma;
}

/** `tarifas`, solo las aprobadas y en el orden en que se pusieron: del mismo día vale la última. */
export function valorar(
  paradas: readonly Parada[],
  tarifas: readonly Tarifa[],
  padres: ReadonlyMap<number, number | null>,
): ParadaValorada[] {
  const de = new Map<number, Tarifa[]>();
  for (const t of tarifas) de.set(t.activo_id, [...(de.get(t.activo_id) ?? []), t]);
  const enVigor = (activo: number, dia: string) =>
    (de.get(activo) ?? []).reduce<Tarifa | null>(
      (mejor, t) => (t.desde <= dia && (!mejor || t.desde >= mejor.desde) ? t : mejor),
      null,
    );
  const puestas = paradas.map((p) => {
    const tarifa = cadena(p.activo_id, padres)
      .map((a) => enVigor(a, p.dia))
      .find((t) => t !== null);
    const ambito = tarifa?.activo_id ?? null;
    return { p, tarifa, ambito, encima: cadena(ambito ?? p.activo_id, padres) };
  });
  // Primero las de fuera, y dentro de cada una, la que empezó antes.
  puestas.sort((x, y) => x.encima.length - y.encima.length || x.p.inicio - y.p.inicio || x.p.id - y.p.id);
  const contados = new Map<number, Tramo[]>();
  return puestas.map(({ p, tarifa, ambito, encima }) => {
    const tramo: Tramo = [p.inicio, p.inicio + p.horas];
    const repetidas = tapado(
      tramo,
      encima.flatMap((a) => contados.get(a) ?? []),
    );
    const sitio = ambito ?? p.activo_id;
    contados.set(sitio, [...(contados.get(sitio) ?? []), tramo]);
    const perdidas = r2(Math.max(0, p.horas - repetidas - p.recuperadas));
    return {
      ...{ id: p.id, ambito, repetidas: r2(repetidas), perdidas, euros_hora: tarifa?.euros_hora ?? null },
      coste: tarifa ? r2(perdidas * tarifa.euros_hora) : null,
    };
  });
}
