import type { Esquema, Respuesta } from '#lib/api/client.ts';

export type Peligro = Esquema<'PeligroAlmacen'>;
export type Guardado = Respuesta<'/api/almacen/repuestos/{id}/guardado'>;

/** Los peligros del etiquetado de productos químicos. */
export const PELIGROS: Record<Peligro, string> = {
  explosivo: 'Explosivo',
  inflamable: 'Inflamable',
  comburente: 'Comburente',
  gas: 'Gas a presión',
  corrosivo: 'Corrosivo',
  toxico: 'Tóxico',
  salud: 'Peligroso para la salud',
  ambiente: 'Peligroso para el medio ambiente',
};

const g = (n: number) => `${String(n).replace('.', ',')} °C`;
/** «Entre 5 °C y 25 °C», o vacío si no se ha dicho. */
export function temperaturas(min: number | null, max: number | null): string {
  if (min !== null && max !== null) return `Entre ${g(min)} y ${g(max)}`;
  if (min !== null) return `Desde ${g(min)}`;
  return max === null ? '' : `Hasta ${g(max)}`;
}
