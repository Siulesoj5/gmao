/** Para qué es cada organización (ADR 0068). Las que no son de producción son entornos de prueba. */
export const AMBITOS_ENTORNO = {
  produccion: 'Producción',
  desarrollo: 'Desarrollo',
  pruebas: 'Pruebas',
  preproduccion: 'Preproducción',
  formacion: 'Formación',
  simulacion: 'Simulación',
} as const;
export type AmbitoEntorno = keyof typeof AMBITOS_ENTORNO;
export type AmbitoNoProductivo = Exclude<AmbitoEntorno, 'produccion'>;

/** Lo que se añade al nombre de una organización que no es de producción: « (preproducción)». */
export const sufijoAmbito = (a: AmbitoEntorno): string =>
  a === 'produccion' ? '' : ` (${AMBITOS_ENTORNO[a].toLowerCase()})`;
