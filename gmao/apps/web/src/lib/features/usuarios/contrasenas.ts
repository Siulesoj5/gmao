/** Letras y números que no se confunden al copiarlos a mano: sin 0/O, 1/l/I ni 2/Z. */
const SIGNOS = 'abcdefghjkmnpqrstuvwxyz3456789';

/**
 * Una contraseña al azar de un solo uso, fácil de dictar: cuatro grupos de cuatro («k7fm-p3xa-…»). Son 30 signos en 16
 * sitios, unas 2^78 combinaciones. Los bytes que harían salir más unos signos que otros se descartan.
 */
export function contrasenaAlAzar(azar = (n: number) => crypto.getRandomValues(new Uint8Array(n))): string {
  const tope = 256 - (256 % SIGNOS.length);
  let t = '';
  while (t.length < 16) for (const b of azar(24)) if (b < tope && t.length < 16) t += SIGNOS.charAt(b % SIGNOS.length);
  return t.replace(/(.{4})(?=.)/g, '$1-');
}
