import { type EstadoMaestro, posiblesDuplicados } from './gobierno.ts';
import type { Lista } from './listas.ts';

/** Qué hay que repasar en las tablas maestras (ADR 0195). Sin base de datos. */
export const CLASES_PEGA = ['por_validar', 'repetido', 'incompleto', 'retirado', 'rechazado', 'sin_usar'] as const;
export type ClasePega = (typeof CLASES_PEGA)[number];

export interface Ejemplo {
  id: number | null;
  codigo: string;
  nombre: string;
  /** Qué le pasa, si no lo dice ya la clase. */
  nota: string;
}
export interface Pega {
  clase: ClasePega;
  total: number;
  ejemplos: Ejemplo[];
}

const MAXIMO = 20;
/** Solo las que tienen algo, con los primeros ejemplos. */
export const juntarPegas = (x: Partial<Record<ClasePega, readonly Ejemplo[]>>): Pega[] =>
  CLASES_PEGA.flatMap((clase) => {
    const l = x[clase] ?? [];
    return l.length ? [{ clase, total: l.length, ejemplos: l.slice(0, MAXIMO) }] : [];
  });

export interface Repasable {
  codigo: string;
  nombre: string;
  detalle: string | null;
  numero: number | null;
  usos: number;
  estado: EstadoMaestro;
  sustituido_por: string | null;
  /** Solo en las unidades. */
  conversion: { dimension: string; factor: number | null } | null;
}

/** Lo que le falta a un código para estar completo. */
function falta(l: Lista, f: Repasable): string {
  return [
    l.detalle && !l.detalle.opcional && !f.detalle && l.detalle.nombre.toLowerCase(),
    l.numero && f.numero === null && l.numero.nombre.toLowerCase(),
    f.conversion && f.conversion.dimension !== 'cantidad' && f.conversion.factor === null && 'cómo se convierte',
  ]
    .filter(Boolean)
    .join(', ');
}

/**
 * Lo de una tabla: lo que espera que alguien lo valide, lo que parece repetido, lo que está a medias, lo retirado que
 * sigue puesto en algún sitio y lo que nunca se ha usado. Lo archivado no se mira: ya está fuera.
 */
export function repasarLista(
  l: Lista,
  filas: readonly Repasable[],
  rechazados: readonly Ejemplo[] = [],
): { cuantos: number; pegas: Pega[] } {
  const activos = filas.filter((f) => f.estado === 'activo');
  const de = (f: Repasable, nota = ''): Ejemplo => ({ id: null, codigo: f.codigo, nombre: f.nombre, nota });
  return {
    cuantos: activos.length,
    pegas: juntarPegas({
      por_validar: filas.filter((f) => f.estado === 'pendiente').map((f) => de(f)),
      repetido: posiblesDuplicados(activos).map((d) => de(d.a, `se parece a «${d.b.nombre}», ${d.b.codigo}`)),
      incompleto: activos.filter((f) => falta(l, f)).map((f) => de(f, `falta ${falta(l, f)}`)),
      retirado: filas
        .filter((f) => (f.estado === 'suspendido' || f.estado === 'obsoleto') && f.usos > 0)
        .map((f) =>
          de(
            f,
            `${f.usos} ${f.usos === 1 ? 'vez' : 'veces'}${f.sustituido_por ? `; ahora es ${f.sustituido_por}` : ''}`,
          ),
        ),
      rechazado: rechazados,
      sin_usar: activos.filter((f) => !f.usos && !l.fijos?.includes(f.codigo)).map((f) => de(f)),
    }),
  };
}
