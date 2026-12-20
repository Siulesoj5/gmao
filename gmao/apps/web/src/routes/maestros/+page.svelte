<script lang="ts">
  import { resolve } from '$app/paths';
  import Almacenes from '#lib/features/maestros/Almacenes.svelte';
  import TablaMaestra from '#lib/features/maestros/TablaMaestra.svelte';
  import Ubicaciones from '#lib/features/maestros/Ubicaciones.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';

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
  type Clave = keyof typeof PESTANAS;
  // Las ubicaciones y los almacenes son de cada organización; el resto, común a toda la instalación, solo lo cambia
  // la organización central (el servidor lo comprueba igualmente). Quien solo cuida las tablas comunes no ve las
  // propias de cada organización.
  const sesion = leerSesion();
  const centrales = $derived(sesion.puede('catalogos.gestionar'));
  const propias = $derived(sesion.puede('maestros.gestionar'));
  const visibles = $derived(
    (Object.entries(PESTANAS) as [Clave, string][]).filter(
      ([k]) => propias || (k !== 'ubicaciones' && k !== 'almacenes'),
    ),
  );
  let elegida = $state<Clave | null>(null);
  const pestana = $derived(elegida ?? visibles[0]?.[0] ?? 'ubicaciones');
</script>

<h1>Tablas maestras</h1>
<p class="muted">
  También son tablas maestras los <a href={resolve('/proveedores')}>proveedores</a>, la
  <a href={resolve('/taxonomia')}>codificación de averías</a> y las <a href={resolve('/usuarios')}>personas</a>.
</p>
<div class="pestanas" role="group" aria-label="Tabla">
  {#each visibles as [k, n] (k)}
    <button type="button" aria-pressed={pestana === k} onclick={() => (elegida = k)}>
      {n}
    </button>
  {/each}
</div>

{#if pestana === 'ubicaciones'}
  <Ubicaciones />
{:else if pestana === 'almacenes'}
  <Almacenes />
{:else}
  {#if !centrales}
    <p class="muted">Esta tabla es común a toda la instalación: solo se cambia desde la organización central.</p>
  {/if}
  {#key pestana}<TablaMaestra lista={pestana} editable={centrales} titulo={false} />{/key}
{/if}
