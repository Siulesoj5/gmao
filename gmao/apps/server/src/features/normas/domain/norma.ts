import { sumarMeses } from '../../preventivo/domain/vencimiento.ts';

/** Leyes, normas y requisitos con sus versiones. Reglas sin base de datos (ADR 0094). */
export const ORIGENES = ['ley', 'norma', 'cliente', 'fabricante', 'propio'] as const;
export type Origen = (typeof ORIGENES)[number];

export interface Version {
  id: number;
  desde: string;
  aprobada: string | null;
}

/** La que vale ese día: de las aprobadas que ya han empezado, la que empezó más tarde. */
export function laQueVale<T extends Version>(versiones: readonly T[], dia: string): T | null {
  return versiones
    .filter((v) => v.aprobada !== null && v.desde <= dia)
    .reduce<T | null>((a, b) => (!a || b.desde > a.desde || (b.desde === a.desde && b.id > a.id) ? b : a), null);
}

export type Situacion = 'vale' | 'por_empezar' | 'sin_aprobar' | 'retirada';
export function situacion(retirada: string | null, versiones: readonly Version[], dia: string): Situacion {
  if (retirada !== null && retirada <= dia) return 'retirada';
  if (laQueVale(versiones, dia)) return 'vale';
  return versiones.some((v) => v.aprobada !== null) ? 'por_empezar' : 'sin_aprobar';
}

/** El día en que toca volver a mirar si sigue igual: desde la última vez, o desde que se apuntó. */
export const tocaMirar = (ultima: string | null, creado: string, cadaMeses: number): string =>
  sumarMeses(ultima ?? creado.slice(0, 10), cadaMeses);
