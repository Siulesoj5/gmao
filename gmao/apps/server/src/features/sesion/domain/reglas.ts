/** Reglas de la sesión que no dependen de cookies ni de la base de datos. */

export const COOKIE_SESION = 'gmao_sesion';
export const COOKIE_VER_COMO = 'gmao_ver_como';
export const DIAS_SESION = 30;

/** Rutas que no necesitan sesión. */
export const RUTAS_PUBLICAS = new Set([
  '/api/salud',
  '/api/acerca',
  '/api/entrar',
  '/api/primera-cuenta',
  '/api/estado-inicial',
]);

/** Con la contraseña inicial solo se puede ver la propia cuenta, cambiar la contraseña o salir. */
const CON_CONTRASENA_TEMPORAL = new Set(['/api/yo', '/api/yo/contrasena', '/api/salir']);
export const permitidaConContrasenaTemporal = (path: string): boolean => CON_CONTRASENA_TEMPORAL.has(path);

/** En la «vista de usuario» solo se lee; lo único que se puede hacer es salir de ella o de la sesión. */
export function permitidaViendoComo(method: string, path: string): boolean {
  return method === 'GET' || method === 'HEAD' || path === '/api/ver-como' || path === '/api/salir';
}

/** La última conexión se apunta como mucho cada 5 minutos, para no escribir en cada petición. */
export const APUNTAR_CADA_MS = 5 * 60_000;
export function tocaApuntarConexion(ultima: string | null, ahora: number): boolean {
  const antes = ultima ? Date.parse(ultima.replace(' ', 'T') + 'Z') : 0;
  return ahora - antes >= APUNTAR_CADA_MS;
}
