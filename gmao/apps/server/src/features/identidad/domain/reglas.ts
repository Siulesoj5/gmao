import { fail } from '../../../shared/errors.ts';
import { PERMISOS_CENTRALES, type EvaluacionPermisos, type Permiso } from '../../usuarios/domain/roles.ts';

/**
 * Identidad: reglas sin base de datos sobre la cuenta, las relaciones con las organizaciones, las delegaciones y las
 * preferencias. Ver docs/ingenieria/adr/0014-identidad-relaciones-y-cuentas.md.
 */

/** Estados de una cuenta. Solo una cuenta activa entra; la baja es definitiva (la persona y su historial quedan). */
export const ESTADOS_CUENTA = ['activa', 'suspendida', 'bloqueada', 'baja'] as const;
export type EstadoCuenta = (typeof ESTADOS_CUENTA)[number];

export const NOMBRE_ESTADO_CUENTA: Record<EstadoCuenta, string> = {
  activa: 'Activa',
  suspendida: 'Suspendida',
  bloqueada: 'Bloqueada',
  baja: 'De baja',
};

/** Comprueba un cambio de estado de la cuenta. Para dar de baja hay una operación propia (ver `baja`). */
export function comprobarEstadoCuenta(de: EstadoCuenta, a: EstadoCuenta, motivo: string): void {
  if (de === a) fail(409, `La cuenta ya está ${NOMBRE_ESTADO_CUENTA[a].toLowerCase()}`);
  if (de === 'baja') fail(409, 'Una cuenta dada de baja no se reactiva: da de alta una nueva o invita a la persona');
  if (a === 'baja') fail(400, 'Para dar de baja una cuenta usa «Dar de baja»: revoca todo y conserva el historial');
  if (a !== 'activa' && !motivo) fail(400, 'Hace falta un motivo');
}

/** ¿Vale aún algo que caduca? Las fechas van en UTC con el formato de SQLite («AAAA-MM-DD HH:MM:SS»). */
export const vigente = (hasta: string | null | undefined, ahora: string): boolean => !hasta || hasta > ahora;

/** La tipología del personal externo: su cuenta tiene que caducar y tener a alguien que responda de ella. */
export const TIPOLOGIA_EXTERNA = 'externo';
export const TIPOLOGIA_TECNICA = 'tecnica';

/** El personal externo es temporal: necesita una vigencia futura y un responsable. */
export function comprobarExterno(
  x: { tipologia: string; vigente_hasta: string | null; responsable_id: number | null },
  ahora: string,
): void {
  if (x.tipologia !== TIPOLOGIA_EXTERNA) return;
  if (!x.vigente_hasta) fail(400, 'El personal externo necesita una fecha de fin de acceso');
  if (x.vigente_hasta <= ahora) fail(400, 'La fecha de fin de acceso tiene que ser futura');
  if (!x.responsable_id) fail(400, 'El personal externo necesita un responsable');
}

/** Una relación de la persona con una organización, para decidir cuál cuenta en cada sitio. */
export interface RelacionVigente {
  organizacion_id: number;
  rol: string;
  hasta: string | null;
}

/**
 * La relación que cuenta en la organización `id`: la de esa organización o, si no tiene, la de la más cercana por
 * encima (el rol vale en la organización y en las que cuelgan de ella). Solo cuentan las vigentes. `profundidad`
 * dice a cuántos niveles de la raíz está cada organización; `cubre(id, de)` si `id` está dentro de `de`.
 */
export function relacionPara<R extends RelacionVigente>(
  relaciones: readonly R[],
  id: number,
  ahora: string,
  cubre: (id: number, de: number) => boolean,
  profundidad: (id: number) => number,
): R | null {
  let mejor: R | null = null;
  for (const r of relaciones) {
    if (!vigente(r.hasta, ahora) || !cubre(id, r.organizacion_id)) continue;
    if (!mejor || profundidad(r.organizacion_id) > profundidad(mejor.organizacion_id)) mejor = r;
  }
  return mejor;
}

/**
 * Lo que no se delega nunca: la administración (organizaciones, personas, ajustes, catálogos comunes y auditoría).
 * Para eso están los alcances de administración, que pone quien administra y quedan en la auditoría.
 */
export const NO_DELEGABLES: readonly Permiso[] = [
  'organizaciones.gestionar',
  'usuarios.gestionar',
  'ajustes.gestionar',
  'auditoria.ver',
  ...PERMISOS_CENTRALES,
];

/**
 * Los permisos que la persona puede delegar en una organización: los que tiene allí por su rol o por sus permisos
 * propios. No los que le han delegado (no se encadenan), ni los de un alcance de administración o del soporte, ni los
 * que nunca se delegan.
 */
export function delegables(e: EvaluacionPermisos): Permiso[] {
  return e.permisos.filter(
    (p) =>
      !NO_DELEGABLES.includes(p) &&
      (e.origenes[p] ?? []).some((o) => o.tipo === 'rol' || o.tipo === 'rol_propio' || o.tipo === 'propio'),
  );
}

/** Comprueba lo que se pide delegar: algo, sin repetir, y solo lo que el otorgante puede delegar. */
export function comprobarDelegacion(pedidos: readonly Permiso[], puede: readonly Permiso[]): void {
  if (!pedidos.length) fail(400, 'Elige al menos un permiso que delegar');
  for (const p of pedidos) {
    if (NO_DELEGABLES.includes(p)) fail(403, `«${p}» no se puede delegar`);
    if (!puede.includes(p)) fail(403, `No puedes delegar «${p}»: no lo tienes por tu rol ni por tus permisos propios`);
  }
}

/** Una delegación dura como mucho 90 días: para más tiempo, se cambia el rol o se da un permiso propio. */
export const DIAS_MAXIMOS_DELEGACION = 90;

/**
 * Preferencias personales permitidas y sus valores. Son solo de presentación: nada de aquí toca la seguridad
 * (contraseñas, permisos, sesiones). Lo que no está en la lista se rechaza.
 */
export const PREFERENCIAS = {
  // Los de la interfaz (apps/web/src/lib/i18n): el español es el del programa.
  idioma: ['es', 'ca', 'en'],
  tema: ['sistema', 'claro', 'oscuro'],
  densidad: ['normal', 'compacta'],
} as const;
export type Preferencias = { [K in keyof typeof PREFERENCIAS]?: (typeof PREFERENCIAS)[K][number] };

export function comprobarPreferencias(v: unknown): Preferencias {
  if (!v || typeof v !== 'object' || Array.isArray(v)) fail(400, 'Preferencias no válidas');
  const salida: Record<string, string> = {};
  for (const [k, valor] of Object.entries(v as Record<string, unknown>)) {
    if (!(k in PREFERENCIAS)) fail(400, `«${k}» no es una preferencia que se pueda cambiar`);
    const permitidos = PREFERENCIAS[k as keyof typeof PREFERENCIAS] as readonly string[];
    if (typeof valor !== 'string' || !permitidos.includes(valor)) fail(400, `Valor no válido para «${k}»`);
    salida[k] = valor;
  }
  return salida as Preferencias;
}

/** Lee las preferencias guardadas (JSON), quedándose solo con las que siguen siendo válidas. */
export function leerPreferencias(s: string | null | undefined): Preferencias {
  try {
    const v = JSON.parse(s || '{}') as Record<string, unknown>;
    return Object.fromEntries(
      Object.entries(v).filter(
        ([k, valor]) =>
          k in PREFERENCIAS &&
          (PREFERENCIAS[k as keyof typeof PREFERENCIAS] as readonly string[]).includes(String(valor)),
      ),
    ) as Preferencias;
  } catch {
    return {};
  }
}

/** Una invitación vale 7 días por defecto y como mucho 30. */
export const DIAS_INVITACION = 7;
export const DIAS_MAXIMOS_INVITACION = 30;

/** ¿Se puede usar una invitación? Si no, el motivo (para la persona que la abre). */
export function motivoInvitacionNoValida(i: { estado: string; caduca: string } | null, ahora: string): string | null {
  if (!i) return 'Esta invitación no existe';
  if (i.estado === 'aceptada') return 'Esta invitación ya se ha usado';
  if (i.estado === 'revocada') return 'Esta invitación se ha anulado';
  if (i.caduca <= ahora) return 'Esta invitación ha caducado: pide otra a quien te invitó';
  return null;
}
