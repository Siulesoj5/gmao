<script lang="ts">
  import type { Snippet } from 'svelte';
  import { traeArchivos } from './elegidos.ts';

  /**
   * Recuadro donde se sueltan archivos arrastrados desde el ordenador. Si se sueltan fuera de él no pasa nada: sin
   * esto, el navegador abriría la foto en lugar de la pantalla y se perdería lo escrito en el formulario.
   */
  let {
    activa = true,
    alSoltar,
    children,
  }: { activa?: boolean; alSoltar: (archivos: File[]) => void; children: Snippet } = $props();

  let encima = $state(false);

  function sobre(e: DragEvent) {
    if (!activa || !traeArchivos(e)) return;
    e.preventDefault();
    e.dataTransfer!.dropEffect = 'copy';
    encima = true;
  }
  function salir(e: DragEvent & { currentTarget: HTMLElement }) {
    // Pasar por encima de un botón o una foto de dentro no es salir del recuadro.
    if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) encima = false;
  }
  function soltar(e: DragEvent) {
    encima = false;
    if (!activa || !traeArchivos(e)) return;
    e.preventDefault();
    alSoltar([...e.dataTransfer!.files]);
  }
  function fueraSobre(e: DragEvent) {
    if (e.defaultPrevented || !traeArchivos(e)) return;
    e.preventDefault();
    e.dataTransfer!.dropEffect = 'none';
  }
  function fueraSoltar(e: DragEvent) {
    if (!e.defaultPrevented && traeArchivos(e)) e.preventDefault();
  }
</script>

<svelte:window ondragover={fueraSobre} ondrop={fueraSoltar} />

<div
  class="zona-soltar"
  class:encima={encima && activa}
  role="group"
  aria-label="Zona para soltar archivos"
  ondragover={sobre}
  ondragleave={salir}
  ondrop={soltar}
>
  {@render children()}
</div>

<style>
  .zona-soltar {
    border: 1px dashed var(--linea);
    border-radius: var(--radius);
    padding: 12px;
  }
  .encima {
    border-color: var(--accent);
    background: var(--accent-soft);
  }
  /* En el móvil no se arrastran archivos: sobra la indicación. */
  .zona-soltar :global(.solo-raton) {
    display: none;
  }
  @media (any-hover: hover) and (any-pointer: fine) {
    .zona-soltar :global(.solo-raton) {
      display: inline;
    }
  }
</style>
