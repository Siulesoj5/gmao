import { leerSesion } from '#lib/features/sesion/contexto.ts';

/**
 * Para traducir dentro de un componente: `const t = usarT();` al empezar y `t(texto en español)` donde se pinta.
 * Fuera de una sesión (por ejemplo, en la pantalla de entrar) deja el texto en español.
 */
export function usarT(): (texto: string) => string {
  const sesion = leerSesion() as ReturnType<typeof leerSesion> | undefined;
  return (texto) => sesion?.t(texto) ?? texto;
}
