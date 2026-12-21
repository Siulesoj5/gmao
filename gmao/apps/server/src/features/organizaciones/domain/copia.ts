import { fail } from '../../../shared/errors.ts';

/**
 * Entornos de prueba: una organización aparte (entorno «prueba») a la que se copian los datos de una real para
 * probar sin miedo. Los datos van siempre de la real a la de prueba; nunca de una de prueba a una real, para que lo
 * que se ensaya no acabe mezclado con los datos de verdad. Reglas sin base de datos.
 */
export interface OrgCopia {
  id: number;
  entorno: 'produccion' | 'prueba' | string;
  origen_id: number | null;
}

/** Se puede copiar de `origen` a `destino` solo si el destino es el entorno de prueba de ese origen. */
export function comprobarCopia(origen: OrgCopia, destino: OrgCopia): void {
  if (destino.entorno !== 'prueba') fail(409, 'Solo se copian datos a un entorno de prueba, nunca a uno real');
  if (origen.entorno !== 'produccion') fail(409, 'Los datos se copian desde una organización real');
  if (destino.origen_id !== origen.id) fail(409, 'Ese entorno de prueba no es de esta organización');
}

/** Un entorno de prueba no puede tener a su vez entornos de prueba (sería copiar datos de prueba). */
export function comprobarOrigen(origen: OrgCopia): void {
  if (origen.entorno !== 'produccion') fail(409, 'Un entorno de prueba no puede tener otro entorno de prueba');
}

/**
 * Los códigos de máquina y de almacén son únicos en toda la instalación, así que en la copia llevan un sufijo con el
 * número del entorno: «TOR-01» pasa a ser «TOR-01-P7». Se recorta el código para que quepa.
 */
export function codigoEnPrueba(codigo: string, destinoId: number, max = 40): string {
  const sufijo = `-P${destinoId}`;
  return codigo.slice(0, max - sufijo.length) + sufijo;
}
