import type { paths } from '@gmao/contracts';
import { api, ApiError } from '#lib/api/client.ts';
import { esOtro } from './elegidos.ts';

/** Lado mayor de las fotos al subirlas: suficiente para ver una avería y pesa poco (unos 200-400 kB). */
const LADO_MAXIMO = 1600;
const TAMANO_MAXIMO = 1_572_864;

/** De qué puede ser un archivo. */
export type Entidad = paths['/api/adjuntos']['post']['requestBody']['content']['application/json']['entidad'];

type Tipo = paths['/api/adjuntos']['post']['requestBody']['content']['application/json']['tipo'];

function aBase64(datos: ArrayBuffer): string {
  const bytes = new Uint8Array(datos);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** Reduce una foto a JPEG de como mucho 1600 px de lado. Las fotos del móvil pasan de 4 MB a unos cientos de kB. */
async function reducir(archivo: File): Promise<Blob> {
  const img = await createImageBitmap(archivo).catch(() => {
    throw new ApiError(400, 'El navegador no puede leer esta foto: prueba con JPG o PNG');
  });
  const escala = Math.min(1, LADO_MAXIMO / Math.max(img.width, img.height));
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.round(img.width * escala);
  lienzo.height = Math.round(img.height * escala);
  lienzo.getContext('2d')!.drawImage(img, 0, 0, lienzo.width, lienzo.height);
  img.close();
  return new Promise((ok, mal) =>
    lienzo.toBlob((b) => (b ? ok(b) : mal(new Error('No se ha podido leer la foto'))), 'image/jpeg', 0.82),
  );
}

/**
 * Sube una foto (reducida antes en el propio móvil) u otro archivo a su sitio. Devuelve por qué se ha retenido,
 * o '' si se puede abrir. `tarea_id`: el paso de la orden del que es la foto.
 */
export async function subirArchivo(entidad: Entidad, id: number, archivo: File, tarea_id?: number): Promise<string> {
  let blob: Blob = archivo;
  let tipo: Tipo;
  let nombre = archivo.name || 'foto.jpg';
  if (archivo.type === 'application/pdf') tipo = 'application/pdf';
  // Un plano de AutoCAD dice ser «image/…» en algunos navegadores: manda su terminación.
  else if (esOtro(archivo)) tipo = 'application/octet-stream';
  else if (archivo.type.startsWith('image/')) {
    blob = await reducir(archivo);
    tipo = 'image/jpeg';
    nombre = nombre.replace(/\.[^.]+$/, '') + '.jpg';
  } else throw new ApiError(400, 'Ese tipo de archivo no se admite');
  if (blob.size > TAMANO_MAXIMO) throw new ApiError(413, 'El archivo pasa de 1,5 MB');
  const r = await api('POST', '/api/adjuntos', {
    body: { entidad, entidad_id: id, nombre, tipo, datos: aBase64(await blob.arrayBuffer()), tarea_id },
  });
  return r.retenido;
}
