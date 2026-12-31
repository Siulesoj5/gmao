import { fail } from '../../../shared/errors.ts';
import { ESTADOS } from '../../ordenes/domain/estados.ts';
import { TIPOS } from '../../ordenes/domain/cierre.ts';
import { type Rol, ROLES } from '../../usuarios/domain/roles.ts';

const numero = (v: string) => /^[1-9]\d{0,9}$/.test(v);
const uno = (l: readonly string[]) => (v: string) => l.includes(v);

/** Los filtros de la lista de órdenes que se pueden guardar y qué valores admite cada uno. */
const FILTROS: Record<string, (v: string) => boolean> = {
  estado: uno([...ESTADOS, 'todas']),
  tipo: uno(TIPOS),
  mias: uno(['1']),
  activo_id: numero,
  asignado_id: numero,
  etiqueta: (v) => /^[\w-]{1,40}$/.test(v),
  q: (v) => v.length <= 100,
};

/** Deja solo los filtros conocidos, siempre en el mismo orden. */
export function limpiarConsulta(consulta: unknown): string {
  const pedida = new URLSearchParams(typeof consulta === 'string' ? consulta.slice(0, 1000) : '');
  const limpia = new URLSearchParams();
  for (const [k, vale] of Object.entries(FILTROS)) {
    const v = pedida.get(k)?.trim();
    if (!v) continue;
    if (!vale(v)) fail(400, 'Alguno de los filtros no es válido');
    limpia.set(k, v);
  }
  return limpia.size ? limpia.toString() : fail(400, 'Pon algún filtro antes de guardar la búsqueda');
}

/** Quién la ve: vacío (solo quien la guarda), «todos» o un rol. */
export function leerPara(v: unknown): '' | 'todos' | Rol {
  const para = v ?? '';
  if (para === '' || para === 'todos' || (ROLES as readonly unknown[]).includes(para)) return para as Rol;
  return fail(400, 'Elige quién puede ver la búsqueda');
}
