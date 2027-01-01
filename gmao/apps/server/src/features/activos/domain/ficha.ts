/**
 * Lo que tiene que decir la ficha de una máquina. Un dato que falta puede estar pendiente, no saberse (se ha mirado y no
 * hay manera) o no hacer falta: los dos últimos no cuentan como pendientes.
 */
export const CAMPOS_FICHA = {
  clase_id: 'Clase de equipo',
  ubicacion_id: 'Ubicación',
  fabricante: 'Fabricante',
  modelo: 'Modelo',
  anio: 'Año de fabricación',
  numero_serie: 'N.º de serie',
  fecha_puesta_servicio: 'Puesta en servicio',
  titularidad: 'De quién es',
  responsable_id: 'Quién la mantiene',
  operativo_id: 'Quién responde de su uso',
  foto_id: 'Foto principal',
} as const;
export type CampoFicha = keyof typeof CAMPOS_FICHA;
export const SIN_DATO = ['desconocido', 'no_aplica'] as const;
export type EstadoDato = 'relleno' | 'pendiente' | (typeof SIN_DATO)[number];

/** Cómo está cada dato. Lo que se rellena después de decir que no se sabía cuenta como relleno. */
export function estadoDeFicha(
  a: Readonly<Record<CampoFicha, unknown>>,
  sinDato: Readonly<Partial<Record<string, string>>>,
  ocultos: readonly string[] = [],
): { clave: CampoFicha; nombre: string; estado: EstadoDato }[] {
  return (Object.keys(CAMPOS_FICHA) as CampoFicha[])
    .filter((k) => !ocultos.includes(k))
    .map((clave) => {
      const lleno = a[clave] !== null && a[clave] !== '';
      const dicho = SIN_DATO.find((x) => x === sinDato[clave]);
      return { clave, nombre: CAMPOS_FICHA[clave], estado: lleno ? 'relleno' : (dicho ?? 'pendiente') };
    });
}
