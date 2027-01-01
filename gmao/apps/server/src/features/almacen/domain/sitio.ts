/**
 * Dónde se puede guardar cada cosa. Sin base de datos. Los peligros son los del etiquetado de productos químicos, el
 * Reglamento (CE) 1272/2008 (CLP). Qué se puede juntar lo decide cada organización al decir para qué está preparado
 * cada almacén: depende del producto (apartados 7 y 10 de su ficha de seguridad), no solo de su clase.
 */
export const PELIGROS = [
  'explosivo',
  'inflamable',
  'comburente',
  'gas',
  'corrosivo',
  'toxico',
  'salud',
  'ambiente',
] as const;
export type Peligro = (typeof PELIGROS)[number];

const DICHO: Record<Peligro, string> = {
  ...{ explosivo: 'explosivo', inflamable: 'inflamable', comburente: 'comburente', gas: 'un gas a presión' },
  ...{ corrosivo: 'corrosivo', toxico: 'tóxico', salud: 'peligroso para la salud' },
  ambiente: 'peligroso para el medio ambiente',
};

export interface Encaje {
  almacen: string;
  /** Lo que pide la pieza. */
  temp_min: number | null;
  temp_max: number | null;
  peligros: readonly Peligro[];
  /** Cómo es el almacén. */
  al_min: number | null;
  al_max: number | null;
  admite: readonly Peligro[];
  /** Cuánto habría y cuánto cabe en su sitio. */
  habria: number;
  cabe: number | null;
}

const grados = (n: number) => `${String(n).replace('.', ',')} °C`;
const cuanto = (n: number) => String(Math.round(n * 10_000) / 10_000).replace('.', ',');

/**
 * Por qué no va bien ahí, o null si va bien. `impide` es que no se puede ni diciendo por qué: un producto peligroso no
 * entra donde no están preparados para él.
 */
export function pegaDe(x: Encaje): { pega: string; impide: boolean } | null {
  const fuera = x.peligros.filter((p) => !x.admite.includes(p));
  const pegas = [
    fuera.length > 0 && `es ${fuera.map((p) => DICHO[p]).join(' y ')}, y ${x.almacen} no está preparado para eso`,
    x.temp_min !== null &&
      x.al_min !== null &&
      x.al_min < x.temp_min &&
      `necesita ${grados(x.temp_min)} o más, y ${x.almacen} puede bajar a ${grados(x.al_min)}`,
    x.temp_max !== null &&
      x.al_max !== null &&
      x.al_max > x.temp_max &&
      `no puede pasar de ${grados(x.temp_max)}, y ${x.almacen} puede subir a ${grados(x.al_max)}`,
    ((x.temp_min !== null && x.al_min === null) || (x.temp_max !== null && x.al_max === null)) &&
      `hay que cuidar su temperatura, y no se sabe a cuál está ${x.almacen}`,
    x.cabe !== null &&
      x.habria > x.cabe + 0.0001 &&
      `en su sitio de ${x.almacen} caben ${cuanto(x.cabe)} y habría ${cuanto(x.habria)}`,
  ].filter((p) => typeof p === 'string');
  return pegas.length ? { pega: pegas.join('; '), impide: fuera.length > 0 } : null;
}
