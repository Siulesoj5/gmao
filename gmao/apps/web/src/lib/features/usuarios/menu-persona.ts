import type { EntradaMenu } from '#lib/ui/menu.svelte.ts';

/**
 * El clic derecho sobre una persona (en la lista de personas y en los administradores de una organización): abrir su
 * ficha, verla aparte, copiar su correo y, para un administrador, ver el programa como ella sin cambiar nada.
 */
export interface PersonaMenu {
  id: number;
  nombre: string;
  email?: string | null;
}

export interface AccionesPersona {
  abrir: (id: number) => void;
  abrirAparte: (id: number) => void;
  copiar: (texto: string, hecho: string) => void;
  verComo: (id: number) => void;
}

export function menuPersona(
  p: PersonaMenu,
  quien: { yo?: number; administrador: boolean },
  a: AccionesPersona,
): EntradaMenu[] {
  const otra = p.id !== quien.yo;
  return [
    { titulo: p.nombre },
    { texto: 'Abrir la ficha', icono: 'user', hacer: () => a.abrir(p.id) },
    { texto: 'Abrir en una pestaña nueva', icono: 'external-link', hacer: () => a.abrirAparte(p.id) },
    quien.administrador &&
      otra && { texto: 'Ver el programa como esta persona', icono: 'user-round-search', hacer: () => a.verComo(p.id) },
    'raya',
    p.email && { texto: 'Copiar el correo', icono: 'mail', hacer: () => a.copiar(p.email!, 'Correo copiado') },
    { texto: 'Copiar el nombre', icono: 'copy', hacer: () => a.copiar(p.nombre, 'Nombre copiado') },
  ];
}
