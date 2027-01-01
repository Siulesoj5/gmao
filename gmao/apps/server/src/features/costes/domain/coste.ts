/**
 * Coste de una orden de trabajo, por partidas, como se suele desglosar el coste de mantenimiento (UNE-EN 15341:2019
 * +A1:2022, indicadores económicos E: mano de obra propia, materiales y servicios contratados):
 *
 * - Mano de obra propia: horas × coste por hora de cada persona, más el recargo si son horas extra, de noche o en festivo. Si la orden tiene partes de horas, cuentan los
 *   partes; si no, las horas del cierre con el coste por hora de la persona asignada.
 * - Repuestos del almacén: lo sacado menos lo devuelto, a su precio medio.
 * - Otros materiales: lo comprado aparte (coste de materiales del cierre menos los repuestos, que ya van incluidos).
 * - Servicios externos: lo que ha cobrado el proveedor.
 */
export interface DatosCoste {
  partes: { horas: number; coste_hora: number | null; recargo_pct?: number }[];
  horas_trabajo: number | null;
  coste_hora_asignado: number | null;
  repuestos: number;
  coste_materiales: number | null;
  coste_externo: number | null;
}

export interface Partidas {
  mano_obra: number;
  repuestos: number;
  otros_materiales: number;
  externo: number;
  total: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export function partidas(d: DatosCoste): Partidas {
  const mano_obra = d.partes.length
    ? d.partes.reduce((s, p) => s + p.horas * (p.coste_hora ?? 0) * (1 + (p.recargo_pct ?? 0) / 100), 0)
    : (d.horas_trabajo ?? 0) * (d.coste_hora_asignado ?? 0);
  const otros = Math.max(0, (d.coste_materiales ?? 0) - d.repuestos);
  const p = {
    mano_obra: r2(mano_obra),
    repuestos: r2(d.repuestos),
    otros_materiales: r2(otros),
    externo: r2(d.coste_externo ?? 0),
  };
  return { ...p, total: r2(p.mano_obra + p.repuestos + p.otros_materiales + p.externo) };
}

/**
 * Lo mismo en SQL, para sumar muchas órdenes en la base de datos (alias de la orden: `o`). La hora cuesta lo
 * que costaba cuando se trabajó; si entonces no se sabía, lo que cuesta ahora.
 */
export const manoObraSql = (alias = 'o'): string => SQL_MANO_OBRA.replace(/\bo\./g, `${alias}.`);
export const SQL_MANO_OBRA = `COALESCE(
  (SELECT SUM(pa.horas * COALESCE(pa.coste_hora, up.coste_hora, 0) * (1 + pa.recargo_pct / 100.0)) FROM orden_partes pa JOIN usuarios up ON up.id = pa.usuario_id
   WHERE pa.orden_id = o.id),
  COALESCE(o.horas_trabajo, 0) * COALESCE(o.coste_hora, (SELECT ua.coste_hora FROM usuarios ua WHERE ua.id = o.asignado_id), 0))`;
export const SQL_REPUESTOS = `COALESCE((SELECT SUM(-m.cantidad * m.precio) FROM movimientos m WHERE m.orden_id = o.id), 0)`;
export const SQL_COSTE_TOTAL = `(${SQL_MANO_OBRA} + COALESCE(o.coste_materiales, 0) + COALESCE(o.coste_externo, 0))`;

/** Presupuesto de un mes: el anual entre 12. */
export const presupuestoMensual = (anual: number): number => r2(anual / 12);

/**
 * Lo que toca cada mes con un reparto en % que suma 100. Se redondea lo acumulado, no cada mes: así los doce suman el
 * presupuesto entero, sin perder céntimos.
 */
export function presupuestoPorMeses(anual: number, pct: readonly number[] | null): number[] {
  if (!pct) return Array.from({ length: 12 }, () => presupuestoMensual(anual));
  let suma = 0;
  let puesto = 0;
  return pct.map((p, i) => {
    suma += p;
    const hasta = i === 11 ? r2(anual) : r2((anual * suma) / 100);
    const mes = r2(hasta - puesto);
    puesto = hasta;
    return mes;
  });
}

/** Desviación frente al presupuesto, en %: positiva si se gasta más. null si no hay presupuesto. */
export const desviacion = (real: number, presupuesto: number): number | null =>
  presupuesto > 0 ? Math.round(((real - presupuesto) / presupuesto) * 1000) / 10 : null;

/** La tarifa de una especialidad: la media de quienes la tienen o, si no hay nadie, la de todo el equipo. */
export function tarifaDe(
  equipo: readonly { especialidad: string; coste_hora: number }[],
  especialidad: string,
): number | null {
  const suyos = equipo.filter((x) => especialidad && x.especialidad === especialidad);
  const quienes = suyos.length ? suyos : equipo;
  return quienes.length ? quienes.reduce((s, x) => s + x.coste_hora, 0) / quienes.length : null;
}

/**
 * Lo que cuesta la hora de una persona a partir de lo que cuesta al año a la empresa (salario más seguridad social),
 * entre las horas que trabaja de verdad, sin vacaciones, festivos ni bajas.
 */
export const costeHora = (anual: number, horas: number): number => r2(anual / horas);
