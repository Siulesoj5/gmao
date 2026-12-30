import { fail } from '../../../shared/errors.ts';

/**
 * Los siete estados de una organización y qué se puede hacer en cada uno. Reglas sin base de datos.
 *
 *   alta ──▶ prueba ──▶ activa ⇄ suspendida
 *     │        │          │         │
 *     │        └──────────┴────┬────┘
 *     ▼                        ▼
 *  eliminada ◀── archivada ◀── baja ──▶ activa (reactivar)
 *
 * - alta: recién creada, se está configurando. Solo entra quien la administra.
 * - prueba: periodo de prueba o piloto. Funciona entera.
 * - activa: en uso normal.
 * - suspendida: parada temporalmente (por ejemplo, por una incidencia o un impago). Se puede mirar, no cambiar.
 * - baja: se ha pedido la baja. Se puede mirar y exportar durante el plazo de conservación, no cambiar.
 * - archivada: guardada sin uso. Solo quien la administra la puede mirar.
 * - eliminada: sus datos se han borrado. Nadie entra y ya no cambia de estado.
 */
export const ESTADOS_ORGANIZACION = [
  'alta',
  'prueba',
  'activa',
  'suspendida',
  'baja',
  'archivada',
  'eliminada',
] as const;
export type EstadoOrganizacion = (typeof ESTADOS_ORGANIZACION)[number];

export const NOMBRES_ESTADO: Record<EstadoOrganizacion, string> = {
  alta: 'En alta',
  prueba: 'En prueba',
  activa: 'Activa',
  suspendida: 'Suspendida',
  baja: 'En baja',
  archivada: 'Archivada',
  eliminada: 'Eliminada',
};

/** A qué estados se puede pasar desde cada uno. */
export const PASOS: Record<EstadoOrganizacion, readonly EstadoOrganizacion[]> = {
  alta: ['prueba', 'activa', 'eliminada'],
  prueba: ['activa', 'suspendida', 'baja'],
  activa: ['suspendida', 'baja'],
  suspendida: ['activa', 'baja'],
  baja: ['activa', 'archivada'],
  archivada: ['activa', 'eliminada'],
  eliminada: [],
};

export function comprobarPaso(de: EstadoOrganizacion, a: EstadoOrganizacion): void {
  if (!PASOS[de].includes(a)) fail(409, `Una organización ${NOMBRES_ESTADO[de].toLowerCase()} no puede pasar a «${a}»`);
}

/** Quién puede entrar: todos, solo quien la administra, o nadie. */
export function acceso(estado: EstadoOrganizacion): 'todos' | 'administracion' | 'nadie' {
  if (estado === 'eliminada') return 'nadie';
  if (estado === 'alta' || estado === 'archivada') return 'administracion';
  return 'todos';
}

/** En estos estados se puede mirar, pero no cambiar nada (salvo la propia administración de la organización). */
export const soloLectura = (estado: EstadoOrganizacion): boolean =>
  estado === 'suspendida' || estado === 'baja' || estado === 'archivada';

/** El preventivo automático solo genera órdenes en organizaciones en uso. */
export const enUso = (estado: EstadoOrganizacion): boolean => estado === 'prueba' || estado === 'activa';

export const esEstado = (v: unknown): v is EstadoOrganizacion =>
  typeof v === 'string' && (ESTADOS_ORGANIZACION as readonly string[]).includes(v);

/**
 * Pasos que no son del día a día (suspender, dar de baja, archivar, eliminar o reactivar): piden un motivo, que queda
 * en la auditoría.
 */
export function pideMotivo(de: EstadoOrganizacion, a: EstadoOrganizacion): boolean {
  if (a === 'suspendida' || a === 'baja' || a === 'archivada' || a === 'eliminada') return true;
  return a === 'activa' && (de === 'suspendida' || de === 'baja' || de === 'archivada');
}
