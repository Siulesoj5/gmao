import type { Respuesta } from '#lib/api/client.ts';
import { normalizar } from '#lib/ui/texto.ts';

export type Marca = Respuesta<'/api/marcas'>['marcas'][number];
export type Relacion = Marca['proveedores'][number]['relacion'];

export const RELACIONES: Record<Relacion, string> = {
  fabricante: 'La fabrica',
  distribuidor: 'La vende',
  representante: 'La representa',
  servicio_tecnico: 'La repara',
};

/** Las marcas con ficha y las ya escritas que no son otra forma de escribir una de ellas, por orden. */
export function juntarOpciones(
  escritas: readonly string[],
  fichas: readonly { nombre: string; nombres: readonly string[]; activo: 0 | 1 }[],
): { opciones: string[]; otros: Record<string, readonly string[]> } {
  const vivas = fichas.filter((f) => f.activo);
  const conocidas = new Set(vivas.flatMap((f) => [f.nombre, ...f.nombres]).map(normalizar));
  const sueltas = escritas.filter((e) => !conocidas.has(normalizar(e)));
  return {
    opciones: [...vivas.map((f) => f.nombre), ...sueltas].sort((a, b) => a.localeCompare(b, 'es')),
    otros: Object.fromEntries(vivas.filter((f) => f.nombres.length).map((f) => [f.nombre, f.nombres])),
  };
}

const cuantos = (n: number, uno: string, varios: string) => (n ? `${n} ${n === 1 ? uno : varios}` : '');

/** «3 máquinas y 12 repuestos», o «Nada todavía». */
export function loQueHay(x: Pick<Marca, 'maquinas' | 'repuestos' | 'modelos' | 'documentos'>): string {
  const l = [
    cuantos(x.maquinas, 'máquina', 'máquinas'),
    cuantos(x.repuestos, 'repuesto', 'repuestos'),
    cuantos(x.modelos, 'modelo', 'modelos'),
    cuantos(x.documentos, 'documento', 'documentos'),
  ].filter(Boolean);
  return l.length > 1 ? `${l.slice(0, -1).join(', ')} y ${l.at(-1)!}` : (l[0] ?? 'Nada todavía');
}

/** ¿Sigue llevándola hoy? */
export const vigente = (p: { desde: string | null; hasta: string | null }, hoy: string) =>
  (!p.desde || p.desde <= hoy) && (!p.hasta || p.hasta >= hoy);
