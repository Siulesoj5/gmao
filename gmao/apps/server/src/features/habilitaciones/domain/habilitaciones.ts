/**
 * Habilitaciones por persona y máquina. Reglas sin base de datos.
 *
 * Una máquina puede pedir:
 * - tipos de habilitación (por ejemplo, trabajador cualificado en riesgo eléctrico, RD 614/2001), que la persona
 *   tiene que tener sin caducar;
 * - una lista de personas habilitadas para ella en concreto (por ejemplo, tras la formación del fabricante). Si la
 *   lista no está vacía, solo esas personas, sin caducar, pueden trabajar en la máquina.
 *
 * No se puede asignar una orden (ni poner de ayudante) a quien le falte alguna.
 */
export interface Vigencia {
  caduca: string | null;
}

/** Vale si no caduca o si `hoy` (AAAA-MM-DD) no ha pasado de la fecha. */
export const vigente = (h: Vigencia, hoy: string): boolean => h.caduca === null || h.caduca >= hoy;

/** Código que se devuelve cuando falta la habilitación para la máquina concreta. */
export const FALTA_EN_MAQUINA = '·maquina';

/**
 * Lo que le falta a una persona para trabajar en una máquina: los códigos de los tipos que no tiene (o tiene
 * caducados) y, si la máquina tiene lista de personas y no está en ella (o ha caducado), `FALTA_EN_MAQUINA`.
 */
export function faltanHabilitaciones(x: {
  requeridas: readonly string[];
  tiene: readonly (Vigencia & { tipo: string })[];
  enMaquina: readonly (Vigencia & { usuario_id: number })[];
  usuarioId: number;
  hoy: string;
}): string[] {
  const falta = x.requeridas.filter((t) => !x.tiene.some((h) => h.tipo === t && vigente(h, x.hoy)));
  if (x.enMaquina.length && !x.enMaquina.some((h) => h.usuario_id === x.usuarioId && vigente(h, x.hoy)))
    falta.push(FALTA_EN_MAQUINA);
  return falta;
}
