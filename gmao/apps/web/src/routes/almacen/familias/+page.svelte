<script lang="ts">
  import { untrack } from 'svelte';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import CompararFamilia from '#lib/features/almacen/CompararFamilia.svelte';
  import PedirAFamilia from '#lib/features/almacen/PedirAFamilia.svelte';
  import type { Familia } from '#lib/features/almacen/comparar.ts';
  import SelectorVista from '#lib/ui/SelectorVista.svelte';

  /** Los repuestos de una familia, uno al lado del otro con sus medidas, y qué medidas se piden a esa familia. */
  let familias = $state.raw<Respuesta<'/api/almacen/familias'>>([]);
  let familia = $state(page.url.searchParams.get('familia') ?? '');
  let vista = $state<'comparar' | 'pedir'>(page.url.searchParams.get('ver') === 'pedir' ? 'pedir' : 'comparar');
  let datos = $state.raw<Familia | null>(null);
  let error = $state('');
  let version = $state(0);
  api('GET', '/api/almacen/familias').then(
    (l) => {
      familias = l;
      if (!familia) familia = (l.find((x) => x.articulos) ?? l[0])?.codigo ?? '';
    },
    (e: unknown) => (error = mensajeDeError(e)),
  );
  $effect(() => {
    void version;
    const f = familia;
    untrack(() => (error = ''));
    if (!f) return;
    let sigue = true;
    api('GET', '/api/almacen/familias/{familia}/articulos', { params: { familia: f } }).then(
      (d) => sigue && (datos = d),
      (e: unknown) => sigue && (error = mensajeDeError(e)),
    );
    return () => (sigue = false);
  });
</script>

<p><a href={resolve('/almacen')}>← Repuestos</a></p>
<h1>Comparar repuestos</h1>
<div class="fila">
  <label>
    Familia
    <select bind:value={familia}>
      {#each familias as f (f.codigo)}<option value={f.codigo}>{f.nombre} ({f.articulos})</option>{/each}
    </select>
  </label>
  <SelectorVista
    etiqueta="Qué se ve"
    opciones={[
      { valor: 'comparar', nombre: 'Comparar', icono: 'filter' },
      { valor: 'pedir', nombre: 'Qué se pide', icono: 'gauge' },
    ]}
    valor={vista}
    cambiar={(v) => (vista = v)}
  />
</div>
{#if error}<p class="error" role="alert">{error}</p>{/if}
{#if familia && vista === 'pedir'}
  {#key familia}<PedirAFamilia {familia} alGuardar={() => version++} />{/key}
{:else if datos}
  {#key familia}<CompararFamilia {datos} alPedir={() => (vista = 'pedir')} />{/key}
{/if}
