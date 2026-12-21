<script lang="ts">
  import { ICONOS, type NombreIcono } from './iconos.ts';

  /** Un icono del menú, del color del texto que lo rodea. Es decorativo: el nombre de la sección ya va al lado. */
  let { nombre, tamano = 18 }: { nombre: NombreIcono; tamano?: number } = $props();
</script>

<svg
  width={tamano}
  height={tamano}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="1.8"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
>
  {#each ICONOS[nombre] as [etiqueta, atributos], i (i)}
    <svelte:element this={etiqueta} {...atributos} />
  {/each}
</svg>
