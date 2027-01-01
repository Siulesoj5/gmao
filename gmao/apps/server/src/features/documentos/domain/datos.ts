import { fail } from '../../../shared/errors.ts';
import { isoDate } from '../../../shared/http.ts';
import type { TipoDocumento } from './documento.ts';

/** Los datos que cada organización añade a la ficha de sus documentos (ADR 0134). */
export const CLASES_DATO = ['texto', 'numero', 'fecha', 'lista', 'si_no', 'documento'] as const;
export const CUANDO = ['nunca', 'ficha', 'aprobar'] as const;

export interface Campo {
  id: number;
  nombre: string;
  clase: (typeof CLASES_DATO)[number];
  opciones: string[];
  tipo: TipoDocumento | null;
  cuando: (typeof CUANDO)[number];
  version: number;
}

/** Cómo se guarda lo que se ha escrito, o vacío si no se ha escrito nada. `antes`: lo que había, que sigue valiendo. */
export function leerDato(k: Pick<Campo, 'nombre' | 'clase' | 'opciones'>, v: unknown, antes: string): string {
  const s = typeof v === 'string' ? v.trim() : '';
  if (s === '' || s === antes) return s;
  const mal = (que: string): never => fail(400, `${k.nombre}: ${que}`);
  if (k.clase === 'numero') {
    const n = Number(s.replace(',', '.'));
    return Number.isFinite(n) ? String(n) : mal('tiene que ser un número');
  }
  if (k.clase === 'fecha') return isoDate(s) ?? mal('esa fecha no vale');
  if (k.clase === 'lista') return k.opciones.includes(s) ? s : mal('elige una de la lista');
  if (k.clase === 'si_no') return s === 'si' || s === 'no' ? s : mal('di sí o no');
  if (k.clase === 'documento') return /^[1-9]\d{0,9}$/.test(s) ? s : mal('elige un documento');
  return s.length <= 300 ? s : mal('es demasiado largo');
}

/** Los que no pueden faltar en ese momento y están vacíos. Al aprobar cuentan también los de la ficha. */
export const faltanDatos = (
  campos: readonly Campo[],
  puestos: ReadonlyMap<number, string>,
  momento: 'ficha' | 'aprobar',
): string[] =>
  campos.filter((k) => (k.cuando === 'ficha' || k.cuando === momento) && !puestos.get(k.id)).map((k) => k.nombre);
