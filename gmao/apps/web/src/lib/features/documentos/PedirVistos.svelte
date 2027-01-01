<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import Interruptor from '#lib/ui/Interruptor.svelte';

  /** A quién se pide el visto bueno antes de aprobar, y si es a todos a la vez o uno detrás de otro. */
  let {
    yo,
    elegidos = $bindable(),
    enOrden = $bindable(),
  }: { yo: number; elegidos: number[]; enOrden: boolean } = $props();
  let personas = $state.raw<{ id: number; nombre: string }[]>([]);
  void api('GET', '/api/asignables').then(
    (l) => (personas = l.filter((p) => p.id !== yo)),
    () => undefined,
  );
  const nombre = (id: number) => personas.find((p) => p.id === id)?.nombre ?? '…';
</script>

{#if personas.length}
  <div class="campo">
    <span><Icono nombre="user" tamano={16} />Quién lo mira antes</span>
    <div class="elegidos">
      {#each elegidos as id, i (id)}
        <button
          class="etiqueta"
          type="button"
          aria-label="Quitar a {nombre(id)}"
          onclick={() => (elegidos = elegidos.filter((x) => x !== id))}
        >
          {enOrden ? `${i + 1}. ` : ''}{nombre(id)}<Icono nombre="x" tamano={13} />
        </button>
      {/each}
      <select
        aria-label="Añadir a quien lo mira"
        value=""
        onchange={(e) => {
          const id = Number(e.currentTarget.value);
          e.currentTarget.value = '';
          if (id) elegidos = [...elegidos, id];
        }}
      >
        <option value="">Añadir persona</option>
        {#each personas.filter((p) => !elegidos.includes(p.id)) as p (p.id)}
          <option value={p.id}>{p.nombre}</option>
        {/each}
      </select>
    </div>
    <small class="muted">
      No hace falta poner a nadie. Si pones a alguien, no se aprueba hasta que dé su visto bueno.
    </small>
  </div>
  {#if elegidos.length > 1}
    <div class="campo">
      <span><Icono nombre="repeat" tamano={16} />Uno detrás de otro</span><Interruptor
        bind:marcado={enOrden}
        texto={enOrden ? 'Sí, en ese orden' : 'No, todos a la vez'}
        etiqueta="Uno detrás de otro"
      />
    </div>
  {/if}
{/if}

<style>
  .elegidos {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }
  .etiqueta {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    border: 0;
    font: inherit;
    cursor: pointer;
  }
</style>
