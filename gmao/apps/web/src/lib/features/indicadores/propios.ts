import type { Respuesta } from '#lib/api/client.ts';

export type Datos = Respuesta<'/api/indicadores/propios'>;
export type Propio = Datos['lista'][number];
export type Nivel = Propio['nivel'];
export type Sentido = Propio['sentido'];

export const NIVELES: Record<Nivel, string> = {
  operativo: 'El día a día del taller',
  tactico: 'Organizar el mantenimiento',
  estrategico: 'La dirección',
};
export const SENTIDOS: Record<Sentido, string> = {
  sube: 'Cuanto más, mejor',
  baja: 'Cuanto menos, mejor',
  sin: 'Solo se sigue',
};
export const ESTADOS = {
  borrador: { nombre: 'Sin publicar', tono: 'gris' },
  en_revision: { nombre: 'Esperando revisión', tono: 'aviso' },
  publicada: { nombre: 'Publicado', tono: 'bien' },
} as const;

/** Lo que se escribe de un indicador nuevo, sin personas: es lo que va en el archivo para llevarlo a otro sitio. */
export interface Receta {
  nombre: string;
  para_que: string;
  sentido: Sentido;
  decimales: number;
  nivel: Nivel;
  formula: string;
  porcentaje: boolean;
}
const ESQUEMA = 1;

export const aArchivo = (lista: readonly Propio[]) => ({
  tipo: 'gmao-indicadores',
  esquema: ESQUEMA,
  indicadores: lista.flatMap((x): Receta[] => {
    const v = x.versiones.find((f) => f.estado === 'publicada');
    if (!v || x.retirado) return [];
    const { nombre, para_que, sentido, decimales, nivel } = x;
    return [{ ...{ nombre, para_que, sentido, decimales, nivel }, formula: v.formula, porcentaje: v.porcentaje }];
  }),
});

/** Lee un archivo como los que se descargan. Solo se queda con lo que conoce: lo demás no entra. */
export function deArchivo(texto: string): Receta[] {
  let d: unknown;
  try {
    d = JSON.parse(texto);
  } catch {
    throw new Error('No es un archivo de indicadores');
  }
  const a = d as { tipo?: unknown; esquema?: unknown; indicadores?: unknown } | null;
  if (a?.tipo !== 'gmao-indicadores' || !Array.isArray(a.indicadores))
    throw new Error('No es un archivo de indicadores');
  if (a.esquema !== ESQUEMA) throw new Error('El archivo es de otra versión del programa y no se puede leer');
  return (a.indicadores as (Record<string, unknown> | null)[]).slice(0, 30).map((x) => {
    const campo = (k: string) => (typeof x?.[k] === 'string' ? x[k] : '');
    const decimales = Number(x?.['decimales']);
    return {
      ...{
        nombre: campo('nombre').slice(0, 120),
        para_que: campo('para_que').slice(0, 500),
        formula: campo('formula'),
      },
      sentido: campo('sentido') in SENTIDOS ? (campo('sentido') as Sentido) : 'sin',
      nivel: campo('nivel') in NIVELES ? (campo('nivel') as Nivel) : 'tactico',
      decimales: Number.isInteger(decimales) && decimales >= 0 && decimales <= 4 ? decimales : 1,
      porcentaje: x?.['porcentaje'] === true,
    };
  });
}
