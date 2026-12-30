import type { Respuesta } from '#lib/api/client.ts';

/** Nombres para la pantalla de los inventarios de máquinas. */
export type Inventario = Respuesta<'/api/inventarios/{id}'>;
export type Linea = Inventario['lineas'][number];

export const RESULTADOS = {
  localizada: { nombre: 'En su sitio', tono: 'bien' },
  otro_sitio: { nombre: 'En otro sitio', tono: 'aviso' },
  no_localizada: { nombre: 'No está', tono: 'alerta' },
} as const;
export const CONDICIONES = { '': 'Sin mirar', bien: 'Bien', danada: 'Dañada', no_funciona: 'No funciona' } as const;
export const RESOLUCIONES = {
  traslado: 'Trasladada en el programa',
  investigar: 'Por investigar',
  baja: 'Propuesta de baja',
  correcta: 'Está bien así',
} as const;

/** Lo que alguien tiene que decidir. Una máquina sin mirar no lo es: no significa que se haya perdido. */
export const noCuadra = (l: Pick<Linea, 'resultado' | 'prevista'>): boolean =>
  l.resultado !== null && (l.resultado !== 'localizada' || !l.prevista);

export const mensaje = (r: {
  codigo: string;
  nombre: string;
  resultado: keyof typeof RESULTADOS;
  prevista: boolean;
  de_baja: boolean;
}): string => {
  const donde = r.prevista ? RESULTADOS[r.resultado].nombre.toLowerCase() : 'encontrada, pero no estaba en la lista';
  return `${r.codigo} · ${r.nombre}: ${donde}${r.de_baja ? '. Ojo: está dada de baja' : ''}`;
};
