import type { Regla, Resultado } from './decision.ts';

/** Si se puede medir con un aparato un día concreto. Se calcula siempre de lo que consta: no se guarda ni se pone a mano. */
export type Aptitud = 'apto' | 'restringido' | 'pendiente' | 'vencido' | 'no_apto' | 'fuera_servicio' | 'retirado';

export interface Aparato {
  estado: 'en_uso' | 'fuera_servicio' | 'retirado';
  restriccion: string;
  error_maximo: number;
  regla: Regla;
}
export interface Actuacion {
  id: number;
  tipo: 'calibracion' | 'verificacion' | 'ajuste';
  fecha: string;
  error_maximo: number;
  regla: Regla;
  resultado_antes: Resultado | null;
  resultado: Resultado | null;
  vence: string | null;
}

const enOrden = (xs: readonly Actuacion[]) => xs.toSorted((a, b) => a.fecha.localeCompare(b.fecha) || a.id - b.id);

/** `actuaciones`: las no anuladas. */
export function aptitud(
  x: Aparato,
  actuaciones: readonly Actuacion[],
  dia: string,
): { aptitud: Aptitud; motivo: string; vence: string | null } {
  if (x.estado === 'retirado') return { aptitud: 'retirado', motivo: 'Está retirado', vence: null };
  if (x.estado === 'fuera_servicio')
    return { aptitud: 'fuera_servicio', motivo: 'Está fuera de servicio', vence: null };
  let buena: Actuacion | null = null;
  let r: { aptitud: Aptitud; motivo: string } = { aptitud: 'pendiente', motivo: 'Todavía no se ha calibrado' };
  for (const a of enOrden(actuaciones)) {
    if (a.fecha > dia) break;
    const que = a.tipo === 'verificacion' ? 'comprobación' : 'calibración';
    if (a.tipo === 'ajuste') [buena, r] = [null, { aptitud: 'pendiente', motivo: 'Se ajustó y falta calibrarlo' }];
    else if (a.resultado === 'no_conforme')
      [buena, r] = [null, { aptitud: 'no_apto', motivo: `En la última ${que} medía mal` }];
    else if (a.resultado === 'indeterminado')
      [buena, r] = [null, { aptitud: 'pendiente', motivo: `La última ${que} no permite decidir si mide bien` }];
    // Una comprobación que sale bien no sustituye a la calibración ni alarga su plazo.
    else if (a.tipo === 'calibracion') buena = a;
  }
  if (!buena) return { ...r, vence: null };
  const { vence } = buena;
  if (buena.error_maximo !== x.error_maximo || buena.regla !== x.regla)
    return {
      ...{ aptitud: 'pendiente', vence },
      motivo: 'Ha cambiado el error permitido o la forma de decidir desde la última calibración',
    };
  if (vence !== null && vence < dia) return { aptitud: 'vencido', motivo: 'Le ha caducado la calibración', vence };
  if (x.restriccion) return { aptitud: 'restringido', motivo: x.restriccion, vence };
  return { aptitud: 'apto', motivo: '', vence };
}

/** ¿Llegó midiendo mal? Entonces lo que se midió antes con él está en duda, aunque después se ajustara. */
export const llegoMal = (a: Pick<Actuacion, 'tipo' | 'resultado_antes'>): boolean =>
  a.tipo !== 'ajuste' && a.resultado_antes === 'no_conforme';

/** Desde cuándo está en duda: la última vez que salió bien antes de esa. Null si nunca había salido bien. */
export function dudaDesde(actuaciones: readonly Actuacion[], mala: Pick<Actuacion, 'id' | 'fecha'>): string | null {
  const antes = enOrden(actuaciones).filter(
    (a) =>
      a.tipo !== 'ajuste' &&
      a.resultado === 'conforme' &&
      (a.fecha < mala.fecha || (a.fecha === mala.fecha && a.id < mala.id)),
  );
  return antes.at(-1)?.fecha ?? null;
}

/** La vez que se vio que ese día ya medía mal, si la hay. Sirve para lo que se apunta con retraso. */
export function enDuda(actuaciones: readonly Actuacion[], dia: string): Actuacion | null {
  const siguiente = enOrden(actuaciones).find((a) => a.fecha > dia && a.tipo !== 'ajuste');
  return siguiente && llegoMal(siguiente) ? siguiente : null;
}

/** Fecha a los `meses` justos; si ese mes no tiene el día, el último que tenga. */
export function sumarMeses(fecha: string, meses: number): string {
  const [a, m, d] = fecha.split('-').map(Number) as [number, number, number];
  const ultimo = new Date(Date.UTC(a, m + meses, 0));
  ultimo.setUTCDate(Math.min(d, ultimo.getUTCDate()));
  return ultimo.toISOString().slice(0, 10);
}
