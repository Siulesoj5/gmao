import type { Especialidad, Rol } from '../features/usuarios/domain/roles.ts';

/**
 * La persona que ha iniciado sesión, tal como la lee el servidor en cada petición.
 * Los campos 0/1 vienen así de SQLite; se comprueban con `Boolean(u.activo)`.
 */
export interface SessionUser {
  id: number;
  email: string;
  nombre: string;
  rol: Rol;
  especialidad: Especialidad | '';
  debe_cambiar_contrasena: 0 | 1;
  ultima_conexion: string | null;
  /** Solo en la «vista de usuario»: el administrador que está viendo el programa como esta persona. */
  viendo_por?: { id: number; nombre: string };
}
