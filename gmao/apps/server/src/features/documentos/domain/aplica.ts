import { fail } from '../../../shared/errors.ts';

/**
 * Para qué máquinas vale un documento: para todas, para unas, para una clase o para un modelo, entero o solo unos
 * números de serie; y nunca para las que se han quitado a mano.
 *
 * Un número de serie se compara por su parte de letras y por el número del final («A-0990» es menor que «A-1200»).
 * Si el de la máquina falta o no tiene esa forma, no se sabe si vale: no se da por bueno.
 */
export interface Tramo {
  serie_desde: string;
  serie_hasta: string;
  prefijo: string;
  desde: number | null;
  hasta: number | null;
}

const partir = (serie: string) => {
  const m = /^(.*?)(\d{1,15})$/.exec(serie);
  return m ? { prefijo: m[1]!, numero: Number(m[2]) } : null;
};

/** Del primer número de serie al último. Vacíos los dos: todos. */
export function leerTramo(desde: string, hasta: string): Tramo {
  const [serie_desde, serie_hasta] = [desde.trim(), hasta.trim()];
  const a = serie_desde ? partir(serie_desde) : null;
  const b = serie_hasta ? partir(serie_hasta) : null;
  if ((serie_desde && !a) || (serie_hasta && !b)) fail(400, 'El número de serie tiene que acabar en cifras');
  if (a && b && a.prefijo.toUpperCase() !== b.prefijo.toUpperCase())
    fail(400, 'Los dos números de serie tienen que empezar igual');
  if (a && b && a.numero > b.numero) fail(400, 'El primer número de serie es mayor que el último');
  return {
    ...{ serie_desde, serie_hasta, prefijo: (a ?? b)?.prefijo.toUpperCase() ?? '' },
    ...{ desde: a?.numero ?? null, hasta: b?.numero ?? null },
  };
}

/** ¿Está la serie en el tramo? null: no se sabe. */
export function enTramo(t: Tramo, serie: string): boolean | null {
  if (t.desde === null && t.hasta === null) return true;
  const s = partir(serie.trim());
  if (!s) return null;
  if (s.prefijo.toUpperCase() !== t.prefijo) return false;
  return (t.desde === null || s.numero >= t.desde) && (t.hasta === null || s.numero <= t.hasta);
}

/** La misma regla en SQL: `t` es la fila de `documento_modelos` y `a`, la máquina. */
const serieVale = (t: string, a: string) => {
  const resto = `substr(upper(trim(${a}.numero_serie)), length(${t}.prefijo) + 1)`;
  return `((${t}.desde IS NULL AND ${t}.hasta IS NULL) OR (
    substr(upper(trim(${a}.numero_serie)), 1, length(${t}.prefijo)) = ${t}.prefijo AND length(${resto}) BETWEEN 1 AND 15
    AND ${resto} NOT GLOB '*[^0-9]*' AND CAST(${resto} AS INTEGER) BETWEEN COALESCE(${t}.desde, 0)
      AND COALESCE(${t}.hasta, 9007199254740991)))`;
};

/** Condición SQL: el documento `d` vale para la máquina `a`. */
export const valePara = (d = 'd', a = 'a'): string =>
  `((${d}.general = 1 OR EXISTS (SELECT 1 FROM documento_ambitos va WHERE va.documento_id = ${d}.id
      AND (va.activo_id = ${a}.id OR va.clase_id = ${a}.clase_id))
    OR EXISTS (SELECT 1 FROM documento_modelos vm WHERE vm.documento_id = ${d}.id AND vm.modelo_id = ${a}.modelo_id
      AND ${serieVale('vm', a)}))
  AND NOT EXISTS (SELECT 1 FROM documento_exclusiones ve WHERE ve.documento_id = ${d}.id AND ve.activo_id = ${a}.id))`;
