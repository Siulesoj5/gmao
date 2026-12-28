/**
 * Códigos de un solo uso para el segundo factor, los de cualquier aplicación de autenticación:
 * - HOTP (RFC 4226, apartado 5.3): HMAC-SHA-1 de un contador, recortado a 6 cifras.
 * - TOTP (RFC 6238, apartado 4): el contador es el tiempo Unix partido por 30 segundos.
 *
 * Se admite el código del paso anterior y el del siguiente, por si el reloj del móvil no va exacto (RFC 6238, 5.2).
 * El secreto tiene 160 bits, lo que recomienda la RFC 4226 (apartado 4, R6), y se escribe en Base32 (RFC 4648).
 */
export const SEGUNDOS_PASO = 30;
export const CIFRAS = 6;
const BYTES_SECRETO = 20;
const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function aBase32(bytes: Uint8Array): string {
  let salida = '';
  let resto = 0;
  let bits = 0;
  for (const b of bytes) {
    resto = (resto << 8) | b;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      salida += ALFABETO[(resto >>> bits) & 31];
    }
    resto &= (1 << bits) - 1;
  }
  return bits ? salida + ALFABETO[(resto << (5 - bits)) & 31] : salida;
}

export function deBase32(texto: string): Uint8Array<ArrayBuffer> {
  const bytes: number[] = [];
  let resto = 0;
  let bits = 0;
  for (const letra of texto) {
    const v = ALFABETO.indexOf(letra);
    if (v < 0) throw new Error('No es Base32');
    resto = (resto << 5) | v;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((resto >>> bits) & 255);
    }
    resto &= (1 << bits) - 1;
  }
  return Uint8Array.from(bytes);
}

export const nuevoSecreto = (): string => aBase32(crypto.getRandomValues(new Uint8Array(BYTES_SECRETO)));

export async function hotp(secreto: Uint8Array<ArrayBuffer>, contador: number, cifras = CIFRAS): Promise<string> {
  const clave = await crypto.subtle.importKey('raw', secreto, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const mensaje = new DataView(new ArrayBuffer(8));
  mensaje.setBigUint64(0, BigInt(contador));
  const mac = new DataView(await crypto.subtle.sign('HMAC', clave, mensaje.buffer));
  const desde = mac.getUint8(19) & 15;
  const numero = (mac.getUint32(desde) & 0x7fffffff) % 10 ** cifras;
  return String(numero).padStart(cifras, '0');
}

export const pasoDe = (ms: number): number => Math.floor(ms / 1000 / SEGUNDOS_PASO);

/**
 * El paso al que corresponde el código, o null si no vale. `ultimoPaso` es el del último código aceptado: ni ese ni
 * los anteriores vuelven a valer (RFC 6238, 5.2).
 */
export async function pasoDelCodigo(
  secreto: string,
  codigo: string,
  ms: number,
  ultimoPaso: number,
): Promise<number | null> {
  if (!/^\d{6}$/.test(codigo)) return null;
  const bytes = deBase32(secreto);
  const ahora = pasoDe(ms);
  let bueno: number | null = null;
  for (const paso of [ahora - 1, ahora, ahora + 1])
    if ((await hotp(bytes, paso)) === codigo && paso > ultimoPaso) bueno ??= paso;
  return bueno;
}

/** La dirección que lleva el QR para dar de alta la cuenta en la aplicación de autenticación. */
export function uriAlta(secreto: string, email: string, emisor: string): string {
  const etiqueta = `${encodeURIComponent(emisor)}:${encodeURIComponent(email)}`;
  return `otpauth://totp/${etiqueta}?secret=${secreto}&issuer=${encodeURIComponent(emisor)}&algorithm=SHA1&digits=${CIFRAS}&period=${SEGUNDOS_PASO}`;
}

export const CODIGOS_RECUPERACION = 10;

/** Un código de recuperación de 80 bits, en cuatro grupos de cuatro: «ABCD-EFGH-IJKL-MNOP». */
export const nuevoCodigoRecuperacion = (): string =>
  aBase32(crypto.getRandomValues(new Uint8Array(10)))
    .match(/.{4}/g)!
    .join('-');

/** Lo que ha escrito la persona, sin espacios ni guiones y en mayúsculas. */
export const limpiarCodigo = (v: unknown): string =>
  String(v ?? '')
    .slice(0, 40)
    .replace(/[\s-]/g, '')
    .toUpperCase();

export const esCodigoRecuperacion = (limpio: string): boolean => /^[A-Z2-7]{16}$/.test(limpio);
