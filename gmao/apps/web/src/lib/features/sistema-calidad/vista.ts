import type { Respuesta } from '#lib/api/client.ts';

export type Sistema = Respuesta<'/api/sistema-calidad'>;
export type Proceso = Sistema['procesos'][number];
export type Requisito = Respuesta<'/api/sistema-calidad/requisitos'>[number];
export type Riesgo = Respuesta<'/api/sistema-calidad/riesgos'>[number];
export type FichaRiesgo = Respuesta<'/api/sistema-calidad/riesgos/{id}'>;

export const TIPOS_PROCESO: Record<Proceso['tipo'], { nombre: string; que: string }> = {
  direccion: { nombre: 'De dirección', que: 'Deciden hacia dónde se va y reparten los medios.' },
  principal: { nombre: 'Principales', que: 'Hacen lo que recibe el cliente.' },
  apoyo: { nombre: 'De apoyo', que: 'Hacen falta para que los demás funcionen.' },
};
export const ORIGENES: Record<Requisito['origen'], string> = {
  cliente: 'Un cliente',
  fabricante: 'Un fabricante',
  organizacion: 'La propia organización',
  norma: 'Una norma o una ley',
};
export const NIVELES: Record<Riesgo['nivel'], { nombre: string; tono: string; bueno: string }> = {
  bajo: { nombre: 'Bajo', tono: 'bien', bueno: 'gris' },
  medio: { nombre: 'Medio', tono: 'aviso', bueno: '' },
  alto: { nombre: 'Alto', tono: 'alerta', bueno: 'bien' },
};
export const PROBABILIDAD = ['Muy raro', 'Poco probable', 'Puede pasar', 'Probable', 'Casi seguro'];
export const IMPACTO = ['Apenas se nota', 'Poco', 'Bastante', 'Mucho', 'Muchísimo'];

/** Que un riesgo sea alto es malo; que lo sea una oportunidad, no. */
export const tonoDe = (x: Pick<Riesgo, 'tipo' | 'nivel'>): string =>
  x.tipo === 'riesgo' ? NIVELES[x.nivel].tono : NIVELES[x.nivel].bueno;

/** El que vale hoy: el último que ya ha empezado. Vienen del más nuevo al más antiguo. */
export const alcanceDeHoy = (s: Pick<Sistema, 'alcances' | 'hoy'>) => s.alcances.find((a) => a.desde <= s.hoy) ?? null;

/** Qué recibe un proceso de los demás. */
export const recibeDe = (id: number, ps: readonly Proceso[]) =>
  ps.flatMap((p) => p.da_a.filter((e) => e.proceso_id === id).map((e) => ({ de: p, que: e.que })));

/** Cómo está un requisito: lo que no aplica o ya acabó no hay que cumplirlo. */
export function estadoRequisito(
  x: Pick<Requisito, 'aplica' | 'desde' | 'hasta' | 'revisar'>,
  hoy: string,
): { nombre: string; tono: string } {
  if (!x.aplica) return { nombre: 'No aplica', tono: 'gris' };
  if (x.hasta !== null && x.hasta < hoy) return { nombre: 'Ya no vale', tono: 'gris' };
  if (x.desde !== null && x.desde > hoy) return { nombre: 'Todavía no', tono: 'violeta' };
  if (x.revisar !== null && x.revisar < hoy) return { nombre: 'Toca repasarlo', tono: 'alerta' };
  return { nombre: 'En vigor', tono: 'bien' };
}
