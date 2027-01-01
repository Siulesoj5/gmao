import { fail } from '../../../shared/errors.ts';

/** Manuales, planos, certificados y procedimientos con revisiones. Ver docs/ingenieria/adr/0029-documentos-con-revisiones.md. */
export const TIPOS = [
  'manual',
  'plano',
  'esquema',
  'ficha',
  'certificado',
  'instruccion',
  'procedimiento',
  'protocolo',
  'software',
  'registro',
  'normativa',
  'otro',
] as const;
export type TipoDocumento = (typeof TIPOS)[number];

export const PROCEDENCIAS = ['interno', 'fabricante', 'proveedor', 'autoridad', 'externo', 'desconocido'] as const;
export type Procedencia = (typeof PROCEDENCIAS)[number];

export const IDIOMAS = ['es', 'ca', 'en', 'de', 'fr', 'it', 'pt', 'otro'] as const;
export type Idioma = (typeof IDIOMAS)[number];

export type EstadoRevision = 'borrador' | 'en_revision' | 'publicada';
export type TipoEvento = 'enviada' | 'devuelta' | 'publicada' | 'retirado' | 'descartada' | 'visto' | 'sin_visto';

export interface Vigencia {
  estado: EstadoRevision;
  vigor_desde: string | null;
  vigor_hasta: string | null;
  caduca: string | null;
}

/** ¿Vale la revisión ese día? El día de `vigor_hasta` ya no: es el primero de la siguiente. Que haya caducado es aparte. */
export const vale = (r: Vigencia, dia: string): boolean =>
  r.estado === 'publicada' &&
  r.vigor_desde !== null &&
  r.vigor_desde <= dia &&
  (r.vigor_hasta === null || dia < r.vigor_hasta);

/** La misma regla en SQL, para hoy (UTC). */
export const valeHoy = (r: string): string =>
  `(${r}.estado = 'publicada' AND ${r}.vigor_desde <= date('now') AND (${r}.vigor_hasta IS NULL OR ${r}.vigor_hasta > date('now')))`;

export type Situacion = 'vigente' | 'caducado' | 'programado' | 'retirado' | 'en_revision' | 'borrador';

/** Cómo está el documento ese día. Lo que vale manda sobre la revisión que se esté preparando. */
export function situacion(d: { retirado: string | null }, revisiones: readonly Vigencia[], dia: string): Situacion {
  const actual = revisiones.find((r) => vale(r, dia));
  if (actual) return actual.caduca !== null && actual.caduca < dia ? 'caducado' : 'vigente';
  if (d.retirado) return 'retirado';
  if (revisiones.some((r) => r.estado === 'publicada' && r.vigor_hasta === null)) return 'programado';
  return revisiones.some((r) => r.estado === 'en_revision') ? 'en_revision' : 'borrador';
}

/**
 * Comprueba las fechas con las que se aprueba una revisión. `ultima` es la publicada que no tiene fecha de fin: deja de
 * valer el día en que empieza la nueva, así que nunca hay dos a la vez.
 */
export function comprobarFechas(
  f: { vigor_desde: string; revisar: string | null; caduca: string | null },
  ultima: { numero: number; vigor_desde: string } | null,
  hoy: string,
): void {
  if (f.vigor_desde < hoy) fail(400, 'No puede empezar a valer en una fecha pasada');
  if (f.revisar && f.revisar <= f.vigor_desde)
    fail(400, 'La próxima revisión tiene que ser después de que empiece a valer');
  if (f.caduca && f.caduca <= f.vigor_desde) fail(400, 'La caducidad tiene que ser después de que empiece a valer');
  if (ultima && ultima.vigor_desde > hoy && f.vigor_desde <= ultima.vigor_desde)
    fail(409, `La revisión ${ultima.numero} empieza a valer el ${ultima.vigor_desde}: esta tiene que ser posterior`);
}

/** Una dirección de internet segura, o vacía. */
export function leerEnlace(v: unknown): string {
  const t = typeof v === 'string' ? v.trim() : '';
  if (!t) return '';
  if (t.length > 500 || !URL.canParse(t) || new URL(t).protocol !== 'https:')
    fail(400, 'El enlace tiene que ser una dirección que empiece por https://');
  return t;
}
