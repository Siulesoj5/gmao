import { fail } from '../../../shared/errors.ts';

/**
 * Fotos y documentos que se adjuntan a órdenes (la foto de la avería, el certificado de una inspección) y a máquinas
 * (la placa, un certificado), y los archivos de cada revisión de un documento. Se guardan en la base de datos, así que el tamaño está limitado: las fotos se
 * reducen en el móvil antes de subirlas.
 */
export const DE_CALIDAD = ['control', 'no_conformidad', 'auditoria', 'calibracion', 'proyecto', 'diagnostico'] as const;
export const ENTIDADES = ['orden', 'activo', 'revision', 'habilitacion', ...DE_CALIDAD] as const;
export type Entidad = (typeof ENTIDADES)[number];

export const TIPOS_ADMITIDOS = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] as const;

/** 1,5 MB por archivo. */
export const TAMANO_MAXIMO = 1_572_864;

/** Decodifica el contenido en base64 y comprueba el tipo, el tamaño y que lo que llega es lo que dice ser. */
export function leerArchivo(
  tipo: unknown,
  base64: unknown,
): { tipo: (typeof TIPOS_ADMITIDOS)[number]; datos: Uint8Array<ArrayBuffer> } {
  if (typeof tipo !== 'string' || !(TIPOS_ADMITIDOS as readonly string[]).includes(tipo))
    fail(400, 'Solo se admiten fotos (JPEG, PNG, WebP) y PDF');
  if (typeof base64 !== 'string' || !base64) fail(400, 'Falta el archivo');
  if (base64.length > Math.ceil((TAMANO_MAXIMO * 4) / 3) + 4) fail(413, 'El archivo pasa de 1,5 MB');
  let bin: string;
  try {
    bin = atob(base64);
  } catch {
    fail(400, 'El archivo no llega bien codificado');
  }
  const datos = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
  if (datos.length > TAMANO_MAXIMO) fail(413, 'El archivo pasa de 1,5 MB');
  if (tipoReal(datos) !== tipo) fail(400, 'El contenido del archivo no coincide con su tipo');
  return { tipo: tipo as (typeof TIPOS_ADMITIDOS)[number], datos };
}

/** El tipo por los primeros bytes («números mágicos»), para no guardar otra cosa con extensión cambiada. */
export function tipoReal(d: Uint8Array): string | null {
  const empieza = (...b: number[]) => b.every((x, i) => d[i] === x);
  if (empieza(0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (empieza(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (empieza(0x52, 0x49, 0x46, 0x46) && d[8] === 0x57 && d[9] === 0x45 && d[10] === 0x42 && d[11] === 0x50)
    return 'image/webp';
  if (empieza(0x25, 0x50, 0x44, 0x46, 0x2d)) return 'application/pdf';
  return null;
}

/** Un nombre de archivo sin rutas ni caracteres raros, para guardarlo y para la cabecera de descarga. */
export function nombreLimpio(v: unknown): string {
  const n = (typeof v === 'string' ? v : '')
    .split(/[\\/]/)
    .pop()!
    .replace(/[^\p{L}\p{N} ._()-]/gu, '_')
    .trim()
    .slice(0, 120);
  return n || 'archivo';
}
