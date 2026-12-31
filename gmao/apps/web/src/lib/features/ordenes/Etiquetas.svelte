<script lang="ts">
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import SelectorMaestro from '#lib/features/maestros/SelectorMaestro.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';

  /** Las etiquetas de la orden. Solo sirven para juntarlas y encontrarlas; las pone quien planifica. */
  type Orden = Respuesta<'/api/ordenes/{id}'>;
  let { orden, planifica, alCambiar }: { orden: Orden; planifica: boolean; alCambiar: () => void } = $props();
  const puestas = $derived(orden.etiquetas.map((e) => e.codigo));
  let nueva = $state('');
  const form = new EstadoForm();

  const guardar = (etiquetas: string[]) =>
    void form.run(async () => {
      await api('PUT', '/api/ordenes/{id}/etiquetas', { params: { id: orden.id }, body: { etiquetas } });
      nueva = '';
      alCambiar();
    });
</script>

{#if puestas.length || planifica}
  <div class="etiquetas" role="group" aria-label="Etiquetas">
    {#each orden.etiquetas as e (e.codigo)}
      <span class="chapa gris sin-punto">
        {e.nombre}
        {#if planifica}
          <button
            type="button"
            aria-label="Quitar la etiqueta {e.nombre}"
            disabled={form.ocupado}
            onclick={() => guardar(puestas.filter((x) => x !== e.codigo))}
          >
            <Icono nombre="x" tamano={13} />
          </button>
        {/if}
      </span>
    {/each}
    {#if planifica && puestas.length < 10}
      <SelectorMaestro
        lista="etiquetas"
        vacio="Añadir etiqueta…"
        etiqueta="Añadir etiqueta"
        quitar={puestas}
        disabled={form.ocupado}
        bind:valor={nueva}
        alElegir={(v) => v && guardar([...puestas, v])}
      />
    {/if}
    {#if form.error}<span class="error" role="alert">{form.error}</span>{/if}
  </div>
{/if}

<style>
  .etiquetas {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    margin: 0 0 14px;
  }
  .etiquetas button {
    display: inline-flex;
    padding: 2px;
    border: 0;
    background: transparent;
    color: inherit;
    cursor: pointer;
  }
</style>
