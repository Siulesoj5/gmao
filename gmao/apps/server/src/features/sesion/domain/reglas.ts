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
  '/api/invitaciones/consultar',
  '/api/invitaciones/aceptar',
  // La abre el código de su enlace, que se comprueba en la propia ruta.
  '/api/pantalla',
]);

/** Con la contraseña inicial solo se puede ver la propia cuenta, cambiar la contraseña o salir. */
const CON_CONTRASENA_TEMPORAL = new Set(['/api/yo', '/api/yo/contrasena', '/api/entrar/segundo-factor', '/api/salir']);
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

/** La organización elegida en la pantalla, para las personas que trabajan en varias. */
export const COOKIE_ORGANIZACION = 'gmao_organizacion';

const ES_LECTURA = (method: string) => method === 'GET' || method === 'HEAD';
const empiezaPor = (path: string, rutas: readonly string[]) =>
  rutas.some((r) => path === r || path.startsWith(`${r}/`));
/** Lo que se puede hacer aunque no se pueda cambiar nada: salir, cambiar de organización o la propia contraseña. */
const SIEMPRE = [
  '/api/salir',
  '/api/organizacion-activa',
  '/api/yo/contrasena',
  '/api/yo/segundo-factor',
  '/api/yo/verificar',
  '/api/ver-como',
  '/api/soporte',
  '/api/emergencia',
];
/** La administración de las organizaciones sigue funcionando en una organización suspendida o en baja. */
const ADMINISTRACION = ['/api/organizaciones'];

/**
 * ¿Se puede hacer esta petición que cambia datos? Devuelve el motivo si no:
 * - con un acceso de soporte solo se mira, salvo que la organización le haya autorizado a cambiar algo (y entonces
 *   cada operación sigue pidiendo su permiso);
 * - en una organización suspendida, en baja o archivada solo se mira (salvo administrarla);
 * - con el derecho de uso caducado, suspendido o por empezar, solo se mira y se exporta (salvo administrarla, que es
 *   donde se arregla). `derecho` trae el motivo, o null si el derecho deja trabajar.
 */
export function bloqueoEscritura(
  method: string,
  path: string,
  x: { soloLectura: boolean; soporte: boolean; soporteEscribe?: boolean; derecho?: string | null },
): string | null {
  if (ES_LECTURA(method) || empiezaPor(path, SIEMPRE)) return null;
  if (x.soporte && !x.soporteEscribe) return 'Con el acceso de soporte solo se puede mirar';
  if (empiezaPor(path, ADMINISTRACION)) return null;
  if (x.soloLectura) return 'Esta organización está en solo lectura: no se puede cambiar nada';
  if (x.derecho) return x.derecho;
  return null;
}
