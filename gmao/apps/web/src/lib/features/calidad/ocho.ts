import type { Respuesta } from '#lib/api/client.ts';

export type Ocho = NonNullable<Respuesta<'/api/no-conformidades/{id}'>['ocho']>;

/** Los ocho pasos del método 8D, con palabras de taller. */
export const PASOS = [
  'Formar el equipo',
  'Explicar el problema',
  'Parar el daño',
  'Encontrar la causa',
  'Elegir cómo quitarla',
  'Hacerlo y comprobar que funciona',
  'Evitar que vuelva a pasar',
  'Guardar lo aprendido',
] as const;

export const hechos = (o: Ocho) => o.pasos.filter((p) => p.falta === null).length;
