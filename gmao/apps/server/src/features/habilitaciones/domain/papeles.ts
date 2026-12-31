/** Títulos, carnés y autorizaciones de cada persona. Reglas sin base de datos (ADR 0093). */
export const CLASES = ['titulo', 'norma', 'empresa', 'otra'] as const;
export const ESTADOS = ['pendiente', 'valida', 'suspendida', 'retirada'] as const;
export type EstadoPapel = (typeof ESTADOS)[number];

/** A qué se puede pasar. Lo retirado no vuelve: se apunta otro. */
const PASOS: Record<EstadoPapel, readonly EstadoPapel[]> = {
  pendiente: ['valida', 'retirada'],
  valida: ['suspendida', 'retirada'],
  suspendida: ['valida', 'retirada'],
  retirada: [],
};
export const puedePasar = (de: EstadoPapel, a: EstadoPapel): boolean => PASOS[de].includes(a);

/** Días de antelación con los que se avisa. */
export const AVISAR = [7, 30, 60, 90] as const;

/**
 * El aviso que toca hoy: 90, 60, 30 o 7 días antes, 0 si ya ha caducado y `null` si queda más. Cada uno se manda una vez,
 * también si un día no se hizo el repaso.
 */
export function avisoQueToca(caduca: string, hoy: string): number | null {
  const dias = Math.round((Date.parse(caduca) - Date.parse(hoy)) / 86_400_000);
  return dias < 0 ? 0 : (AVISAR.find((n) => dias <= n) ?? null);
}
