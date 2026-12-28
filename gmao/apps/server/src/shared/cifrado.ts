import type { Env } from '../env.ts';

/**
 * Cifrado de los secretos que el programa tiene que poder leer después (a diferencia de una contraseña, de la que basta
 * el resumen). AES-GCM de 256 bits con la clave `CLAVE_SECRETOS`, que es un secreto del Worker y no está en la base de
 * datos: quien se lleve una copia de la base no se lleva los secretos.
 *
 * Sin esa clave (una instalación de desarrollo) se guardan sin cifrar, con la marca «claro:». Al ponerla, los que
 * había se siguen leyendo.
 */
const CIFRADO = 'gcm1:';
const CLARO = 'claro:';

const aBase64 = (b: Uint8Array): string => btoa(String.fromCharCode(...b));
const deBase64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function clave(texto: string): Promise<CryptoKey> {
  const material = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return crypto.subtle.importKey('raw', material, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function cifrar(env: Pick<Env, 'CLAVE_SECRETOS'>, texto: string): Promise<string> {
  if (!env.CLAVE_SECRETOS) return CLARO + texto;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const datos = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    await clave(env.CLAVE_SECRETOS),
    new TextEncoder().encode(texto),
  );
  return `${CIFRADO}${aBase64(iv)}:${aBase64(new Uint8Array(datos))}`;
}

/** Lanza un error si falta la clave o no es la que se usó al cifrar. */
export async function descifrar(env: Pick<Env, 'CLAVE_SECRETOS'>, guardado: string): Promise<string> {
  if (guardado.startsWith(CLARO)) return guardado.slice(CLARO.length);
  const [iv, datos] = guardado.startsWith(CIFRADO) ? guardado.slice(CIFRADO.length).split(':') : [];
  if (!iv || !datos) throw new Error('Secreto guardado con un formato desconocido');
  if (!env.CLAVE_SECRETOS) throw new Error('Falta CLAVE_SECRETOS para leer un secreto cifrado');
  const claro = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: deBase64(iv) },
    await clave(env.CLAVE_SECRETOS),
    deBase64(datos),
  );
  return new TextDecoder().decode(claro);
}
