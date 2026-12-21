/**
 * Intentos fallidos al entrar: con 5 seguidos en 15 minutos para un mismo email, o 30 desde una misma conexión,
 * no se deja entrar durante 15 minutos, aunque la contraseña sea buena.
 */
export const VENTANA = '-15 minutes';
export const MAX_FALLOS_EMAIL = 5;
export const MAX_FALLOS_CONEXION = 30;

export function demasiadosFallos(porEmail: number, porConexion: number): boolean {
  return porEmail >= MAX_FALLOS_EMAIL || porConexion >= MAX_FALLOS_CONEXION;
}
