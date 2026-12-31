import type { AmbitoEntorno } from '../features/organizaciones/domain/ambitos.ts';
import type { EstadoDerecho } from '../features/derechos/domain/reglas.ts';
import type { Modulo } from '../features/organizaciones/domain/herencia.ts';
import type { EstadoOrganizacion } from '../features/organizaciones/domain/estados.ts';
import type { Especialidad, Permiso, Rol } from '../features/usuarios/domain/roles.ts';

/**
 * La persona que ha iniciado sesión, tal como sale de la base de datos.
 * Los campos 0/1 vienen así de SQLite; se comprueban con `Boolean(u.activo)`.
 */
export interface PersonaSesion {
  id: number;
  email: string;
  nombre: string;
  rol: Rol;
  especialidad: Especialidad | '';
  debe_cambiar_contrasena: 0 | 1;
  ultima_conexion: string | null;
  /** La organización de su relación principal. Puede tener relación con otras (ver `relaciones`). */
  organizacion_id: number;
  /** 1 si es una cuenta técnica (una integración): entra con su credencial, no con contraseña. */
  tecnica: 0 | 1;
}

/** Lo que se sabe de la sesión abierta, además de quién es. Los sellos van en UTC. */
export interface SesionAbierta {
  token_hash: string;
  /** Tiene el segundo factor configurado. */
  factor_configurado: 0 | 1;
  /** Cuándo se comprobó el segundo factor en esta sesión. */
  segundo_factor: string | null;
  /** Cuándo confirmó por última vez que es ella. */
  verificada: string | null;
  ultima_actividad: string | null;
}

/** La organización en la que está trabajando la persona en esta petición. */
export interface OrganizacionActiva {
  id: number;
  codigo: string;
  nombre: string;
  estado: EstadoOrganizacion;
  entorno: 'produccion' | 'prueba';
  /** Para qué es: producción, o el ámbito del entorno de prueba (ADR 0068). */
  ambito: AmbitoEntorno;
}

/** Lo que la persona necesita saber del derecho de uso de su organización. */
export interface DerechoContexto {
  estado: EstadoDerecho;
  modalidad: string | null;
  /** Organización de práctica (formación, demostración): no cambia los catálogos comunes. */
  ficticia: boolean;
  /** Los módulos que entran en el derecho, o null si todos. */
  modulos: Modulo[] | null;
  hasta: string | null;
  fin_gracia: string | null;
}

/** Lo que el servidor calcula en cada petición: dónde trabaja la persona y qué puede hacer allí. */
export interface ContextoPersona {
  /** null si no puede entrar en ninguna organización (por ejemplo, la suya está archivada). */
  org: OrganizacionActiva | null;
  /** El rol de su relación con esa organización (o con la más cercana por encima); si no tiene, el de su cuenta. */
  rol_aqui: Rol;
  /** Sus permisos en esa organización (rol, alcances de administración, soporte y permisos propios). */
  permisos: Permiso[];
  /** Los módulos que puede usar: activados en la configuración y dentro del derecho de uso. */
  modulos: Record<Modulo, boolean>;
  /** El derecho de uso que vale hoy en esa organización (ver features/derechos). */
  derecho: DerechoContexto;
  /** Lo que pide la organización para entrar (ajustes de configuración). */
  seguridad: { segundo_factor_para_todos: boolean; minutos_inactividad: number };
  /** Las máquinas a las que está limitada (permisos por activo), o null si ve todas las de la organización. */
  activos: number[] | null;
  /** Entra solo gracias a un acceso de soporte autorizado: solo lectura y todo queda en la auditoría. */
  soporte: boolean;
  /** Con ese acceso de soporte, la organización le ha autorizado expresamente a cambiar algo (ADR 0201). */
  soporte_escritura: boolean;
  /**
   * El acceso de emergencia: si la persona está designada en esta organización, si lo está en alguna y hasta cuándo
   * lo tiene activado aquí (null: no lo tiene).
   */
  emergencia: { designada: boolean; en_alguna: boolean; hasta: string | null };
  /** Las organizaciones que puede administrar (tiene `organizaciones.gestionar` en ellas). */
  administra: number[];
  /** Las organizaciones cuya auditoría puede consultar (tiene `auditoria.ver` en ellas). */
  audita: number[];
  /** Las organizaciones en las que puede trabajar, para cambiar de una a otra. */
  organizaciones: {
    id: number;
    nombre: string;
    ruta: string;
    estado: EstadoOrganizacion;
    entorno: 'produccion' | 'prueba';
    ambito: AmbitoEntorno;
  }[];
}

export interface SessionUser extends PersonaSesion, ContextoPersona {
  /** Solo en la «vista de usuario»: el administrador que está viendo el programa como esta persona. */
  viendo_por?: { id: number; nombre: string };
}
