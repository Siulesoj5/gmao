import type { Respuesta } from '#lib/api/client.ts';
import type { NombreIcono } from '#lib/features/marco/iconos.ts';

export type MiPanel = Respuesta<'/api/mi-panel'>;
export type Pieza = MiPanel['base'][number];
export type Bloque = Pieza['bloque'];
export type Tamano = Pieza['tamano'];

/** Cómo se llama cada pieza, qué enseña y dónde queda mejor. */
export const BLOQUES: Record<Bloque, { nombre: string; que: string; icono: NombreIcono; tamano: Tamano }> = {
  cifras: { nombre: 'Lo que espera, en números', que: 'Avisos, partes y trabajos', icono: 'hash', tamano: 'entero' },
  por_hacer: { nombre: 'Por hacer', que: 'Lo que te toca a ti', icono: 'clipboard-check', tamano: 'ancho' },
  mis_avisos: { nombre: 'Mis últimos avisos', que: 'Cómo acabaron', icono: 'averias', tamano: 'ancho' },
  preventivo: { nombre: 'Preventivo de la semana', que: 'Lo que toca estos días', icono: 'planes', tamano: 'ancho' },
  indicadores: { nombre: 'Cómo va el taller', que: 'Los últimos 30 días', icono: 'activity', tamano: 'estrecho' },
  accesos: { nombre: 'Accesos rápidos', que: 'Botones a lo que más usas', icono: 'arrow-up-right', tamano: 'entero' },
  urgentes: { nombre: 'Urgentes y atrasadas', que: 'De todo el taller', icono: 'circle-alert', tamano: 'ancho' },
  maquinas: { nombre: 'Máquinas paradas', que: 'Y cuántas funcionan', icono: 'activos', tamano: 'estrecho' },
  documentos: { nombre: 'Documentos', que: 'Lo que tienes que leer o mirar', icono: 'file-text', tamano: 'estrecho' },
  calidad: { nombre: 'Calidad', que: 'Lo pendiente, primero lo que corre prisa', icono: 'calidad', tamano: 'ancho' },
  almacen: { nombre: 'Almacén', que: 'Lo que se acaba', icono: 'repuestos', tamano: 'estrecho' },
  pedidos: { nombre: 'Pedidos a proveedores', que: 'Lo que tiene que llegar', icono: 'truck', tamano: 'ancho' },
  caducidades: { nombre: 'Lo que caduca', que: 'Carnés y calibraciones', icono: 'calendar-check', tamano: 'estrecho' },
  costes: { nombre: 'Coste del mes', que: 'Y lo de proveedores', icono: 'costes', tamano: 'estrecho' },
};

export const TAMANOS: Record<Tamano, string> = { entero: 'De lado a lado', ancho: 'Ancho', estrecho: 'Estrecho' };

/** Paneles ya pensados para cada trabajo, para empezar por uno y cambiarlo. */
export const MODELOS = {
  almacen: { nombre: 'Almacén', bloques: ['almacen', 'pedidos', 'por_hacer', 'caducidades'] },
  compras: { nombre: 'Compras', bloques: ['pedidos', 'almacen', 'costes', 'documentos'] },
  calidad: { nombre: 'Calidad', bloques: ['calidad', 'documentos', 'caducidades', 'por_hacer'] },
  planificacion: {
    nombre: 'Planificación',
    bloques: ['cifras', 'urgentes', 'preventivo', 'maquinas', 'caducidades', 'por_hacer'],
  },
  administracion: { nombre: 'Administración', bloques: ['accesos', 'costes', 'indicadores', 'pedidos', 'documentos'] },
} as const satisfies Record<string, { nombre: string; bloques: readonly Bloque[] }>;
export type Modelo = keyof typeof MODELOS;

/** Las piezas de un modelo que la persona puede poner, cada una con el ancho que mejor le va. */
export const piezasDeModelo = (m: Modelo, disponibles: readonly Bloque[]): Pieza[] =>
  MODELOS[m].bloques
    .filter((b) => disponibles.includes(b))
    .map((bloque) => ({ bloque, tamano: BLOQUES[bloque].tamano, fijo: false }));

/** El panel que se abre: el elegido o, si no hay ninguno, el de la organización. */
export const loQueVe = (p: MiPanel): { id: number | null; nombre: string; piezas: Pieza[] } => {
  const v = p.vistas.find((x) => x.elegida);
  return v ? { id: v.id, nombre: v.nombre, piezas: v.bloques } : { id: null, nombre: '', piezas: p.base };
};

export interface Tramo {
  entero: Bloque | null;
  anchas: Bloque[];
  estrechas: Bloque[];
}
/** Las piezas en tramos: una entera va sola; las demás que van seguidas comparten dos columnas. */
export function tramos(piezas: readonly Pieza[]): Tramo[] {
  const salida: Tramo[] = [];
  for (const p of piezas) {
    if (p.tamano === 'entero') {
      salida.push({ entero: p.bloque, anchas: [], estrechas: [] });
      continue;
    }
    let t = salida.at(-1);
    if (!t || t.entero) salida.push((t = { entero: null, anchas: [], estrechas: [] }));
    (p.tamano === 'ancho' ? t.anchas : t.estrechas).push(p.bloque);
  }
  return salida;
}

/** La pieza `i` un sitio más arriba (-1) o más abajo (1). */
export function mover<T>(lista: readonly T[], i: number, paso: -1 | 1): T[] {
  const j = i + paso;
  if (j < 0 || j >= lista.length) return [...lista];
  const l = [...lista];
  [l[i], l[j]] = [l[j]!, l[i]!];
  return l;
}
