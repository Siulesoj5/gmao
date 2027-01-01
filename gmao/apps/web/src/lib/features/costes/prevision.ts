import type { Esquema } from '#lib/api/client.ts';

/** Lo que costará el mantenimiento los próximos años, según lo que se suponga. Los importes vienen a precios de hoy. */
export type Escenario = Esquema<'EscenarioGasto'>;
export type Anio = Esquema<'AnioPrevisto'>;
type Concepto = Anio['lineas'][number]['concepto'];

export const CONCEPTOS: Record<Concepto, string> = {
  preventivo: 'Preventivo',
  contratos: 'Cuotas de contratos',
  averias: 'Averías',
  mejoras: 'Mejoras',
  otros: 'Otros gastos',
};

const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Cada concepto y el total de un año. Los precios suben cada año lo mismo sobre el anterior, desde el año en que se hizo la
 * cuenta: 1000 € que suben un 10 % son 1100 € el primer año y 1210 € el segundo. Los imprevistos van sobre la suma.
 */
export function calcular(a: Anio, e: Escenario, desde: number) {
  const sube = (pct: number) => (1 + pct / 100) ** (a.anio - desde);
  const por = { mano_obra: sube(e.mano_obra), materiales: sube(e.materiales), externo: sube(e.externo) };
  const lineas = a.lineas.map((l) => ({
    concepto: l.concepto,
    importe: r2(
      (l.mano_obra * por.mano_obra + l.materiales * por.materiales + l.externo * por.externo) *
        (l.concepto === 'averias' ? 1 + e.averias / 100 : 1),
    ),
  }));
  const suma = lineas.reduce((s, l) => s + l.importe, 0);
  const imprevistos = r2((suma * e.imprevistos) / 100);
  return { anio: a.anio, lineas, imprevistos, total: r2(suma + imprevistos) };
}

/** Los casos con los que se empieza. Los números son un ejemplo: los pone quien los conoce. */
export const DE_PARTIDA: readonly Escenario[] = [
  { nombre: 'Como hasta ahora', mano_obra: 0, materiales: 0, externo: 0, averias: 0, imprevistos: 0 },
  { nombre: 'Si va mejor', mano_obra: 2, materiales: 2, externo: 2, averias: -10, imprevistos: 0 },
  { nombre: 'Si va peor', mano_obra: 4, materiales: 6, externo: 6, averias: 20, imprevistos: 5 },
];

export const CAMPOS = [
  { clave: 'mano_obra', nombre: 'Sube la mano de obra', corto: 'mano de obra', unidad: '% al año', min: -50, max: 100 },
  { clave: 'materiales', nombre: 'Suben los repuestos', corto: 'repuestos', unidad: '% al año', min: -50, max: 100 },
  { clave: 'externo', nombre: 'Suben los proveedores', corto: 'proveedores', unidad: '% al año', min: -50, max: 100 },
  { clave: 'averias', nombre: 'Más o menos averías', corto: 'averías', unidad: '%', min: -100, max: 300 },
  { clave: 'imprevistos', nombre: 'Para imprevistos', corto: 'imprevistos', unidad: '%', min: 0, max: 100 },
] as const;

/** Lo que se supuso, en una línea: «mano de obra +4 % al año · averías +20 %». */
export function loSupuesto(e: Escenario): string {
  const de = CAMPOS.filter((c) => e[c.clave] !== 0).map((c) => {
    const v = e[c.clave];
    return `${c.corto} ${v > 0 ? '+' : '−'}${Math.abs(v).toLocaleString('es-ES')} ${c.unidad}`;
  });
  return de.join(' · ') || 'todo como hasta ahora';
}
