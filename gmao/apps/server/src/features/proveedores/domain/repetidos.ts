import { normalizar } from '../../maestros/domain/normalizar.ts';
import { limpiarNif } from './nif.ts';

/**
 * Proveedores que parecen la misma empresa dada de alta dos veces. Solo avisa: los junta o los separa una persona. Se
 * parecen si tienen el mismo NIF, el mismo nombre sin contar la forma jurídica («Rodasur» y «Rodasur, S.L.») o el mismo
 * teléfono, correo o web. Con dos NIF distintos son dos empresas, aunque lo demás coincida.
 */
export interface Comparable {
  id: number;
  nombre: string;
  nif: string;
  telefono: string;
  email: string;
  web: string;
}
export type Porque = 'nif' | 'nombre' | 'contacto';

const FORMA = / (s ?l( ?[lpu])?|s ?a( ?[lu])?|s ?coop( ?v)?|s ?c|c ?b|sociedad (limitada|anonima)( unipersonal)?)$/;
export const nifSinPais = (v: string): string => limpiarNif(v).replace(/^ES(?=.{9}$)/, '');
const sinForma = (v: string) => normalizar(v).replace(FORMA, '');
/** Los 9 últimos números: «+34 961 234 567» y «961234567» son el mismo. */
const telefono = (v: string) => {
  const n = v.replace(/\D/g, '');
  return n.length >= 9 ? n.slice(-9) : '';
};
const sitio = (v: string) =>
  v
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/(www\.)?/, '')
    .replace(/\/+$/, '');

const ORDEN: Porque[] = ['nif', 'nombre', 'contacto'];
const clave = (a: number, b: number) => `${String(Math.min(a, b))}-${String(Math.max(a, b))}`;

/** Las parejas que se parecen, cada una una vez y por lo más claro. `separadas`: las que ya se dijo que no lo son. */
export function parejas<T extends Comparable>(
  todos: readonly T[],
  separadas: readonly { a_id: number; b_id: number }[] = [],
): { a: T; b: T; porque: Porque }[] {
  const fuera = new Set(separadas.map((s) => clave(s.a_id, s.b_id)));
  const vistas = new Map<string, { a: T; b: T; porque: Porque }>();
  const grupos = new Map<string, T[]>();
  const poner = (porque: Porque, k: string, x: T) => {
    if (!k) return;
    for (const o of grupos.get(`${porque} ${k}`) ?? []) {
      const [nifA, nifB] = [nifSinPais(o.nif), nifSinPais(x.nif)];
      const c = clave(o.id, x.id);
      if (o.id === x.id || fuera.has(c) || vistas.has(c) || (nifA && nifB && nifA !== nifB)) continue;
      vistas.set(c, { a: o, b: x, porque });
    }
    grupos.set(`${porque} ${k}`, [...(grupos.get(`${porque} ${k}`) ?? []), x]);
  };
  for (const x of todos) poner('nif', nifSinPais(x.nif), x);
  for (const x of todos) poner('nombre', sinForma(x.nombre), x);
  for (const x of todos)
    for (const k of [telefono(x.telefono), x.email.trim().toLowerCase(), sitio(x.web)]) poner('contacto', k, x);
  return [...vistas.values()].sort((x, y) => ORDEN.indexOf(x.porque) - ORDEN.indexOf(y.porque));
}
