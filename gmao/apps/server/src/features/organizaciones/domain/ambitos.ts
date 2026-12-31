/**
 * Ámbitos de entorno (ADR 0068). Lo que cuenta para la seguridad es si una organización es de producción o no
 * (`entorno`); el ámbito dice para qué es un entorno que no es de producción. Todos los que no son de producción
 * tienen las mismas barreras: no cambian lo común a la instalación, no reciben personas, órdenes ni integraciones de la
 * real y no tienen permisos centrales.
 */
export const AMBITOS_ENTORNO = {
  produccion: 'Producción',
  desarrollo: 'Desarrollo',
  pruebas: 'Pruebas',
  preproduccion: 'Preproducción',
  formacion: 'Formación',
  simulacion: 'Simulación',
} as const;
export type AmbitoEntorno = keyof typeof AMBITOS_ENTORNO;

/** Los ámbitos de un entorno que no es de producción. */
export const AMBITOS_NO_PRODUCTIVOS = ['desarrollo', 'pruebas', 'preproduccion', 'formacion', 'simulacion'] as const;
export type AmbitoNoProductivo = (typeof AMBITOS_NO_PRODUCTIVOS)[number];
