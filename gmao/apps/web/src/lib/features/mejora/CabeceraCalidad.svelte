<script lang="ts">
  import type { Snippet } from 'svelte';
  import { resolve } from '$app/paths';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { PESTANAS_CALIDAD, type PestanaCalidad } from './vistas.ts';

  /**
   * Cabecera común de Gestión de calidad: el título, las herramientas de la pestaña a la derecha y las tres pestañas
   * (causa raíz, acciones y buzón), que son páginas distintas. Cada persona ve las que su permiso le deja.
   */
  let { actual, herramientas }: { actual: PestanaCalidad; herramientas?: Snippet } = $props();
  const sesion = leerSesion();
  const veMejora = sesion.puede('ordenes.ver_todas');
  const veBuzon = sesion.puede('sugerencias.enviar') || sesion.puede('sugerencias.gestionar');
  const enlace = (p: PestanaCalidad) =>
    p === 'sugerencias'
      ? resolve('/sugerencias')
      : p === 'acciones'
        ? `${resolve('/mejora')}?pestana=acciones`
        : resolve('/mejora');
  const visibles = PESTANAS_CALIDAD.filter((p) => (p.valor === 'sugerencias' ? veBuzon : veMejora));
</script>

<div class="cabecera">
  <h1>Gestión de calidad</h1>
  {#if herramientas}<div class="herramientas">{@render herramientas()}</div>{/if}
</div>
<nav class="pestanas" aria-label="Apartado">
  {#each visibles as p (p.valor)}
    <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- el enlace sale de resolve() -->
    <a href={enlace(p.valor)} aria-current={p.valor === actual ? 'page' : undefined}>
      <Icono nombre={p.icono} tamano={15} />{p.nombre}
    </a>
  {/each}
</nav>
