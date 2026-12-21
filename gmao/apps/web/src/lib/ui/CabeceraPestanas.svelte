<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import type { NombreIcono } from '#lib/features/marco/iconos.ts';

  /**
   * Cabecera de una sección con varias páginas: el título, las herramientas de la página a la derecha y debajo las
   * pestañas, que son enlaces (cada una es una página o una vista con su dirección).
   */
  let {
    titulo,
    pestanas,
    actual,
    herramientas,
  }: {
    titulo: string;
    pestanas: readonly { valor: string; nombre: string; icono: NombreIcono; href: string }[];
    actual: string;
    herramientas?: Snippet;
  } = $props();
</script>

<div class="cabecera">
  <h1>{titulo}</h1>
  {#if herramientas}<div class="herramientas">{@render herramientas()}</div>{/if}
</div>
<nav class="pestanas" aria-label="Apartado">
  {#each pestanas as p (p.valor)}
    <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- quien llama pasa el enlace ya resuelto -->
    <a href={p.href} aria-current={p.valor === actual ? 'page' : undefined}>
      <Icono nombre={p.icono} tamano={15} />{p.nombre}
    </a>
  {/each}
</nav>
