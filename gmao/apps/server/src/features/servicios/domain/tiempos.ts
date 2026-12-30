/** Si el proveedor llega y resuelve en las horas del contrato. Horas seguidas, de día y de noche. Sin base de datos. */

export interface Tiempos {
  /** UTC, «AAAA-MM-DD HH:MM:SS». */
  avisado: string;
  llega: string | null;
  resuelve: string | null;
  espera_horas: number;
  horas_llegada: number | null;
  horas_solucion: number | null;
}

export interface Medida {
  /** Desde el aviso hasta que lo hizo, o hasta ahora. */
  horas: number;
  /** Las que cuentan: sin lo que ha esperado por culpa nuestra. */
  cuentan: number;
  pactadas: number | null;
  /** Null si no hay nada pactado. */
  estado: 'en_plazo' | 'a_tiempo' | 'tarde' | null;
}

const ms = (s: string) => Date.parse(`${s.replace(' ', 'T')}Z`);
const r2 = (n: number) => Math.round(n * 100) / 100;

function medir(t: Tiempos, hecho: string | null, pactadas: number | null, espera: number, ahora: string): Medida {
  const horas = Math.max(0, (ms(hecho ?? ahora) - ms(t.avisado)) / 3_600_000);
  const cuentan = Math.max(0, horas - espera);
  const estado = pactadas === null ? null : cuentan > pactadas ? 'tarde' : hecho ? 'a_tiempo' : 'en_plazo';
  return { horas: r2(horas), cuentan: r2(cuentan), pactadas, estado };
}

/** Las esperas por culpa nuestra se descuentan de la solución, no de la llegada: hasta que no llega no espera. */
export const medidas = (t: Tiempos, ahora: string): { llegada: Medida; solucion: Medida } => ({
  llegada: medir(t, t.llega, t.horas_llegada, 0, ahora),
  solucion: medir(t, t.resuelve, t.horas_solucion, t.espera_horas, ahora),
});

/** Porcentaje de compromisos cumplidos de los que ya se sabe el resultado. Null si no hay ninguno. */
export function cumplidos(ts: readonly Tiempos[], ahora: string): number | null {
  const estados = ts.flatMap((t) => Object.values(medidas(t, ahora)).map((m) => m.estado));
  const bien = estados.filter((e) => e === 'a_tiempo').length;
  const mal = estados.filter((e) => e === 'tarde').length;
  return bien + mal ? Math.round((1000 * bien) / (bien + mal)) / 10 : null;
}
