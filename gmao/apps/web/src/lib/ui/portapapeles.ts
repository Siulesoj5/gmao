import { avisos } from './toast.svelte.ts';

/** Copia un texto al portapapeles y lo avisa. */
export async function copiar(texto: string, hecho = 'Copiado'): Promise<void> {
  try {
    await navigator.clipboard.writeText(texto);
    avisos.ok(hecho);
  } catch {
    avisos.error('No se ha podido copiar');
  }
}
