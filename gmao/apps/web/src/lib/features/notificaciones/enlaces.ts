import { resolve } from '$app/paths';

/**
 * Convierte el enlace de un aviso («/ordenes/12», «/almacen/pedidos/3»…) en una dirección de la pantalla. Solo se
 * aceptan las rutas conocidas: un enlace raro lleva al inicio.
 */
export function rutaDeAviso(enlace: string): string {
  const [ruta = '', consulta = ''] = enlace.split('?');
  const q = consulta ? `?${new URLSearchParams(consulta).toString()}` : '';
  let m: RegExpMatchArray | null;
  if ((m = ruta.match(/^\/ordenes\/(\d+)$/))) return resolve('/ordenes/[id]', { id: m[1]! });
  if ((m = ruta.match(/^\/almacen\/pedidos\/(\d+)$/))) return resolve('/almacen/pedidos/[id]', { id: m[1]! });
  if ((m = ruta.match(/^\/almacen\/(\d+)$/))) return resolve('/almacen/[id]', { id: m[1]! });
  if ((m = ruta.match(/^\/activos\/(\d+)$/))) return resolve('/activos/[id]', { id: m[1]! });
  const fijas = ['/preventivo', '/mejora', '/almacen', '/plan', '/ordenes'] as const;
  const fija = fijas.find((f) => f === ruta);
  return fija ? resolve(fija) + q : resolve('/');
}
