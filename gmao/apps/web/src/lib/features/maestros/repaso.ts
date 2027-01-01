import type { Respuesta } from '#lib/api/client.ts';

export type Grupo = Respuesta<'/api/maestros/repaso'>[number];
export type Clase = Grupo['pegas'][number]['clase'];

/** Cómo se llama cada cosa por repasar. Lo que no se ha usado va aparte: muchas veces es normal. */
export const CLASES: Record<Exclude<Clase, 'sin_usar'>, string> = {
  por_validar: 'Por validar',
  repetido: 'Parecen repetidos',
  incompleto: 'A medias',
  retirado: 'Retirados que siguen puestos',
  rechazado: 'Cambios no aceptados',
};

/** Lo que de verdad hay que mirar, lo que más tiene primero. */
export const porRepasar = (l: readonly Grupo[]) =>
  l
    .map((g) => {
      const pegas = g.pegas.filter((p) => p.clase !== 'sin_usar');
      return { ...g, pegas, total: pegas.reduce((s, p) => s + p.total, 0) };
    })
    .filter((g) => g.total > 0)
    .sort((a, b) => b.total - a.total);

export const sinUsar = (l: readonly Grupo[]) =>
  l.flatMap((g) => g.pegas.filter((p) => p.clase === 'sin_usar').map((p) => ({ ...g, ...p })));
