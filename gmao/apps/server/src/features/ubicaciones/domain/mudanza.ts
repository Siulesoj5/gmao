import { descendientes, type NodoUbicacion, rutas } from './arbol.ts';

/** Mover una ubicación dentro de otra, o juntarla con otra que es la misma. Reglas sin base de datos. */

export interface Mudanza {
  id: number;
  /** Null: a lo más alto. Al juntar, la que se queda. */
  destino: number | null;
  juntar: boolean;
}

/** El árbol como quedaría. Al juntar, lo que había dentro pasa a la que se queda. */
export function despuesDe<T extends NodoUbicacion>(filas: readonly T[], m: Mudanza): T[] {
  return m.juntar
    ? filas.filter((f) => f.id !== m.id).map((f) => (f.padre_id === m.id ? { ...f, padre_id: m.destino } : f))
    : filas.map((f) => (f.id === m.id ? { ...f, padre_id: m.destino } : f));
}

/** La ruta de antes y la de después de cada sitio que cambia: el que se mueve y todo lo que tiene dentro. */
export function rutasQueCambian(filas: readonly NodoUbicacion[], m: Mudanza) {
  const [antes, despues] = [rutas(filas), rutas(despuesDe(filas, m))];
  return [...descendientes(filas, m.id)].map((id) => ({
    id,
    antes: antes.get(id) ?? '',
    despues: despues.get(m.juntar && id === m.id ? (m.destino ?? 0) : id) ?? '',
  }));
}

/** Los sitios que contienen a uno, sin contarlo. */
function encima(filas: readonly NodoUbicacion[], id: number | null): Set<number> {
  const porId = new Map(filas.map((f) => [f.id, f]));
  const out = new Set<number>();
  for (let n = porId.get(id ?? 0)?.padre_id; n && !out.has(n); n = porId.get(n)?.padre_id) out.add(n);
  return out;
}

/** Los sitios que, sin moverse, pasan a tener más o menos cosas dentro. */
export function cambianDeContenido(filas: readonly NodoUbicacion[], m: Mudanza): number[] {
  const antes = encima(filas, m.id);
  const despues = encima(filas, m.destino);
  if (m.destino !== null) despues.add(m.destino);
  return [...new Set([...antes, ...despues])].filter((id) => antes.has(id) !== despues.has(id));
}
