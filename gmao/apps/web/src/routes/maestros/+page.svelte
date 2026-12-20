<script lang="ts">
  import { resolve } from '$app/paths';
  import Almacenes from '#lib/features/maestros/Almacenes.svelte';
  import TablaMaestra from '#lib/features/maestros/TablaMaestra.svelte';
  import Ubicaciones from '#lib/features/maestros/Ubicaciones.svelte';

  /**
   * Tablas maestras: los datos de referencia que usan los desplegables del resto del programa. Solo el
   * administrador las cambia. Los proveedores y la codificación de averías tienen su propia pantalla.
   */
  const PESTANAS = {
    ubicaciones: 'Ubicaciones',
    almacenes: 'Almacenes',
    especialidades: 'Especialidades',
    familias: 'Familias de repuestos',
    magnitudes: 'Magnitudes de medida',
    centros_coste: 'Centros de coste',
    monedas: 'Monedas',
    motivos_externalizacion: 'Motivos para encargar fuera',
    habilitaciones: 'Habilitaciones',
    niveles_organizacion: 'Niveles de organización',
  } as const;
  let pestana = $state<keyof typeof PESTANAS>('ubicaciones');
</script>

<h1>Tablas maestras</h1>
<p class="muted">
  También son tablas maestras los <a href={resolve('/proveedores')}>proveedores</a>, la
  <a href={resolve('/taxonomia')}>codificación de averías</a> y las <a href={resolve('/usuarios')}>personas</a>.
</p>
<div class="pestanas" role="group" aria-label="Tabla">
  {#each Object.entries(PESTANAS) as [k, n] (k)}
    <button type="button" aria-pressed={pestana === k} onclick={() => (pestana = k as keyof typeof PESTANAS)}>
      {n}
    </button>
  {/each}
</div>

{#if pestana === 'ubicaciones'}
  <Ubicaciones />
{:else if pestana === 'almacenes'}
  <Almacenes />
{:else}
  {#key pestana}<TablaMaestra lista={pestana} editable titulo={false} />{/key}
{/if}
