import type { Respuesta } from '#lib/api/client.ts';

export type Cuadro = Respuesta<'/api/almacen/cuadro'>;
export type Cifra = Cuadro['cifras'][number];

/** Cómo se llama cada cifra, en qué se mide, hacia dónde es mejor y cómo se calcula. */
export const CIFRAS: Record<
  Cifra['clave'],
  { nombre: string; unidad: '' | '€' | '%' | 'días'; mejor?: 'sube' | 'baja'; como: string; base?: string }
> = {
  articulos: { nombre: 'Repuestos con existencias', unidad: '', como: 'De cuántos queda alguno.' },
  valor: {
    nombre: 'Valor de lo propio',
    unidad: '€',
    como: 'Lo que hay, a su precio medio. Sin lo que está en consigna ni lo de otros.',
  },
  bajo: {
    nombre: 'Por debajo del mínimo',
    unidad: '',
    mejor: 'baja',
    como: 'Repuestos en uso con menos del mínimo o de lo imprescindible.',
    base: 'repuestos con mínimo',
  },
  agotados: {
    nombre: 'Agotados',
    unidad: '',
    mejor: 'baja',
    como: 'Repuestos con mínimo de los que no queda ninguno.',
    base: 'repuestos con mínimo',
  },
  reservas: {
    nombre: 'Reservas sin sacar',
    unidad: '',
    como: 'Repuestos guardados para órdenes abiertas que siguen en la estantería.',
  },
  tarde: {
    nombre: 'Pedidos que se retrasan',
    unidad: '',
    mejor: 'baja',
    como: 'Pedidos sin recibir del todo cuyo día previsto ya ha pasado.',
  },
  gastado: { nombre: 'Gastado', unidad: '€', como: 'Lo que ha salido menos lo devuelto, al precio de cada día.' },
  rotacion: {
    nombre: 'Veces que se renueva al año',
    unidad: '',
    como: 'Lo gastado, pasado a un año, entre la media de lo que había al empezar y al acabar, al precio de ahora.',
  },
  roturas: {
    nombre: 'Veces que algo se ha agotado',
    unidad: '',
    mejor: 'baja',
    como: 'Veces que un repuesto con mínimo se ha quedado a cero.',
    base: 'repuestos con mínimo',
  },
  sin_roturas: {
    nombre: 'No se han agotado nunca',
    unidad: '%',
    mejor: 'sube',
    como: 'De los repuestos con mínimo, los que no se han quedado a cero ni una vez.',
    base: 'repuestos con mínimo',
  },
  exactitud: {
    nombre: 'Recuentos que cuadran',
    unidad: '%',
    mejor: 'sube',
    como: 'De lo contado, en cuánto había lo que decía el programa.',
    base: 'repuestos contados',
  },
  a_tiempo: {
    nombre: 'Pedidos recibidos a tiempo',
    unidad: '%',
    mejor: 'sube',
    como: 'Recibidos del todo no más tarde del día previsto.',
    base: 'pedidos con día previsto',
  },
  espera: {
    nombre: 'Lo que tarda un pedido',
    unidad: 'días',
    mejor: 'baja',
    como: 'Media de días desde que se pide hasta que llega entero.',
    base: 'pedidos recibidos',
  },
};
export const AHORA: readonly Cifra['clave'][] = ['articulos', 'valor', 'bajo', 'agotados', 'reservas', 'tarde'];
