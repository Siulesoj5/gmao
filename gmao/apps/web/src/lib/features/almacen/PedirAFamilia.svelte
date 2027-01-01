<script lang="ts">
  import { api, type Respuesta } from '#lib/api/client.ts';
  import ListaDatos, { aEditar, aEnviar, type DatoEditado } from '#lib/features/activos/ListaDatos.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Qué características se piden a una familia de repuestos. Se guarda por versiones y no borra nada de lo ya puesto. */
  let { familia, alGuardar }: { familia: string; alGuardar: () => void } = $props();
  const params = $derived({ familia });
  let pide = $state<Respuesta<'/api/almacen/familias/{familia}/caracteristicas'> | null>(null);
  let campos = $state<DatoEditado[]>([]);
  let motivo = $state('');
  let impacto = $state.raw<{ nombre: string; cambia: boolean; articulos: number }[] | null>(null);
  const form = new EstadoForm();
  const leer = async () => {
    pide = await api('GET', '/api/almacen/familias/{familia}/caracteristicas', { params });
    campos = aEditar(pide.campos);
    [motivo, impacto] = ['', null];
  };
  void form.run(leer);
  const enviar = () => aEnviar($state.snapshot(campos)).map((x) => ({ ...x, obligatorio: x.obligatorio === true }));

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      if (impacto === null) {
        impacto = await api('POST', '/api/almacen/familias/{familia}/caracteristicas/impacto', {
          ...{ params, body: { campos: enviar() } },
        });
        if (impacto.some((x) => x.articulos)) return;
      }
      await api('PUT', '/api/almacen/familias/{familia}/caracteristicas', {
        params,
        body: { version: pide!.version, campos: enviar(), motivo: motivo.trim() },
      });
      avisos.ok('Guardado. Los repuestos de esta familia ya piden estos datos');
      await leer();
      alGuardar();
    });
  }
  const afectados = $derived((impacto ?? []).filter((x) => x.articulos));
</script>

{#if pide}
  <p>Las medidas y demás características que tiene que tener cada repuesto de la familia.</p>
  <form onsubmit={guardar} oninput={() => (impacto = null)}>
    <ListaDatos bind:campos puedeCambiar={pide.puede_cambiar} conObligatorio alCambiar={() => (impacto = null)} />
    {#if pide.puede_cambiar}
      <label class="motivo">Por qué se cambia <input required maxlength="300" bind:value={motivo} /></label>
      {#if afectados.length}
        <div class="panel" role="status">
          <p>Esto ya está puesto en algún repuesto y dejaría de pedirse así:</p>
          <ul>
            {#each afectados as x (x.nombre)}
              <li>
                {x.nombre}: {x.articulos === 1 ? 'un repuesto' : `${x.articulos} repuestos`}{x.cambia
                  ? ', y habría que ponerlo otra vez'
                  : ''}
              </li>
            {/each}
          </ul>
          <p>No se borra: queda en la ficha como dato que ya no se pide.</p>
        </div>
      {/if}
      <button class="btn primario" disabled={form.ocupado}>
        {afectados.length ? 'Guardar igualmente' : 'Guardar'}
      </button>
    {:else}
      {#if !campos.length}<p>Todavía no se pide ninguna.</p>{/if}
      <p class="muted">Las cambia quien lleva las tablas comunes.</p>
    {/if}
  </form>
{/if}
{#if form.error}<p class="error" role="alert">{form.error}</p>{/if}

<style>
  .motivo {
    display: grid;
    gap: 4px;
    max-width: 520px;
    margin: 16px 0;
  }
</style>
