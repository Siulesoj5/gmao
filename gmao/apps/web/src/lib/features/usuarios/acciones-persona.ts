import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { mensajeDeError } from '#lib/api/client.ts';
import { copiar } from '#lib/ui/portapapeles.ts';
import { avisos } from '#lib/ui/toast.svelte.ts';
import type { AccionesPersona } from './menu-persona.ts';

/** Las acciones de verdad: ir a la ficha, abrirla aparte, copiar y pasar a ver como la persona (y al inicio). */
export function accionesPersona(verComo: (id: number) => Promise<void>): AccionesPersona {
  const ficha = (id: number) => resolve('/usuarios/[id]', { id: String(id) });
  return {
    abrir: (id) => void goto(resolve('/usuarios/[id]', { id: String(id) })),
    abrirAparte: (id) => window.open(ficha(id), '_blank', 'noopener'),
    copiar: (t, h) => void copiar(t, h),
    verComo: (id) =>
      void verComo(id).then(
        () => goto(resolve('/')),
        (e: unknown) => avisos.error(mensajeDeError(e)),
      ),
  };
}
