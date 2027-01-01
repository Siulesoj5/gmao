import { cuentaDesde, diaDeHoras, type PlanVencimiento, proxima, sumarDias } from './vencimiento.ts';

/**
 * Lo que va a tocar en los próximos meses, suponiendo que cada vez se hace el día que toca. Es una previsión: no crea
 * órdenes ni cambia los planes.
 */

export interface PlanPrevision extends PlanVencimiento {
  horas_uso: number;
  /** Uso medio de la máquina, en horas al día. */
  horas_dia: number;
}

/**
 * Los días en que tocará un plan de `hoy` a `hasta`, ambos incluidos. Lo atrasado cuenta hoy. Null si va solo por horas y no
 * se sabe cuánto se usa la máquina.
 */
export function vecesPrevistas(plan: PlanPrevision, hoy: string, hasta: string, tope = 1000): string[] | null {
  const { horas_uso, horas_dia } = plan;
  const p: PlanVencimiento = { ...plan };
  const dias: string[] = [];
  let desde = hoy;
  while (dias.length < tope) {
    const n = proxima(p);
    const porHoras = n.horas === null ? null : diaDeHoras(n.horas, horas_uso, horas_dia, hoy);
    if (n.fecha === null && porHoras === null) return horas_dia > 0 || dias.length ? dias : null;
    const toca = [n.fecha, porHoras].filter((d) => d !== null).sort()[0]!;
    // La siguiente no cae nunca el mismo día.
    const dia = toca < desde ? desde : toca;
    if (dia > hasta) break;
    dias.push(dia);
    desde = sumarDias(dia, 1);
    p.ultima_fecha = cuentaDesde(p, dia);
    p.ultimas_horas = horas_uso + horas_dia * diasEntre(hoy, dia);
    p.aplazado_a = null;
  }
  return dias;
}

const diasEntre = (a: string, b: string): number => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

/** Los meses (AAAA-MM) desde el de `hoy`, y el último día del último. */
export function mesesDesde(hoy: string, cuantos: number): { meses: string[]; hasta: string } {
  const [a, m] = hoy.split('-').map(Number) as [number, number];
  const mes = (i: number) => new Date(Date.UTC(a, m - 1 + i, 1)).toISOString().slice(0, 7);
  return {
    meses: Array.from({ length: cuantos }, (_, i) => mes(i)),
    hasta: sumarDias(`${mes(cuantos)}-01`, -1),
  };
}

/** Horas que puede dar el equipo cada mes: sus horas por semana entre 7, por los días que quedan de ese mes. */
export const capacidadPorMes = (meses: string[], hoy: string, horasSemana: number): number[] =>
  meses.map((mes, i) => {
    const fin = mesesDesde(`${mes}-01`, 1).hasta;
    const dias = diasEntre(i === 0 ? hoy : `${mes}-01`, fin) + 1;
    return Math.round((horasSemana / 7) * dias);
  });

/**
 * El primer día en que no llega lo que hay, sacando cada día lo que hace falta. `disponible` ya lleva quitado lo
 * reservado para otras órdenes y sumado lo que está pedido.
 */
export function primeraFalta(usos: readonly { fecha: string; cantidad: number }[], disponible: number): string | null {
  let queda = disponible;
  for (const u of [...usos].sort((a, b) => a.fecha.localeCompare(b.fecha))) {
    queda -= u.cantidad;
    if (queda < -1e-9) return u.fecha;
  }
  return null;
}
