import type { Esquema } from '#lib/api/client.ts';

/**
 * Lo que se copia de una máquina para dar de alta otra como ella. Lo que es solo suyo se queda en blanco: su código, su
 * número de serie, cuándo se compró y se puso en marcha, su garantía, quién responde de ella y hasta cuándo es prestada.
 * Sus horas, sus medidas y su historial tampoco pasan, porque no son de la ficha.
 */
export function otraComo(a: Esquema<'Activo'>): Partial<Esquema<'Activo'>> {
  const { nombre, clase_id, fabricante, modelo, modelo_id, anio, ubicacion_id, criticidad, proveedor_id } = a;
  const { valor_reposicion, ciclo_ideal_s, padre_id, centro_coste, titularidad, vendedor_id } = a;
  return {
    ...{ nombre, clase_id, fabricante, modelo, modelo_id, anio, ubicacion_id, criticidad, proveedor_id },
    ...{ valor_reposicion, ciclo_ideal_s, padre_id, centro_coste, titularidad, vendedor_id },
  };
}
