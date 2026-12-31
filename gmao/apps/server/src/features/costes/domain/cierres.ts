/** Los meses de gasto cerrados, sin base de datos. */

const PARTIDAS = ['mano_obra', 'repuestos', 'otros_materiales', 'externo'] as const;
export type Gasto = Record<(typeof PARTIDAS)[number], number>;

const r2 = (n: number) => Math.round(n * 100) / 100;
const total = (g: Gasto) => PARTIDAS.reduce((s, p) => s + g[p], 0);

/**
 * Los doce meses de un año, con los cerrados como estaban al cerrarlos. Lo que ha cambiado después en ellos (una factura
 * que llega tarde, unas horas corregidas) no los toca: cuenta en el primer mes sin cerrar, como un ajuste. Así la suma
 * del año es siempre lo gastado de verdad. Si están cerrados todos, lo que cambia después va aparte.
 *
 * `cerrados[i]` es lo que se guardó del mes i; los meses se cierran en orden, así que los abiertos van al final.
 */
export function conCierres<T extends Gasto>(
  vivos: readonly T[],
  cerrados: readonly (Gasto & { ajuste: number })[],
): { meses: (T & { total: number; cerrado: boolean; ajuste: number })[]; despues: number } {
  const pendiente: Gasto = { mano_obra: 0, repuestos: 0, otros_materiales: 0, externo: 0 };
  let despues = 0;
  const meses = vivos.map((vivo, i) => {
    const cierre = cerrados[i];
    const m = { ...vivo };
    let ajuste = 0;
    if (cierre) {
      for (const p of PARTIDAS) {
        pendiente[p] += vivo[p] - cierre[p];
        m[p] = cierre[p] as T[typeof p];
      }
      ajuste = cierre.ajuste;
      despues = r2(total(pendiente));
    } else if (i === cerrados.length) {
      for (const p of PARTIDAS) m[p] = r2(vivo[p] + pendiente[p]) as T[typeof p];
      ajuste = despues;
      despues = 0;
    }
    return { ...m, total: r2(total(m)), cerrado: Boolean(cierre), ajuste };
  });
  return { meses, despues };
}
