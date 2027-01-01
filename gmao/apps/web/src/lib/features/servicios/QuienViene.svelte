<script lang="ts">
  import { untrack } from 'svelte';
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import type { Visita } from './vista.ts';

  /** Elegir quién viene de los que el proveedor tiene apuntados. */
  let {
    orden,
    visita,
    alGuardar,
    alCancelar,
  }: { orden: number; visita: Visita; alGuardar: () => void; alCancelar: () => void } = $props();
  const v = untrack(() => visita);
  const datos = api('GET', '/api/papeles/de/{id}', { params: { id: v.proveedor_id } });
  let elegidas = $state(v.personas.map((p) => p.id));
  const form = new EstadoForm();
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('PUT', '/api/ordenes/{id}/visitas/{visita}/personas', {
        params: { id: untrack(() => orden), visita: v.id },
        body: { personas: [...elegidas] },
      });
      avisos.ok('Guardado');
      alGuardar();
    });
  }
</script>

<form class="formulario" onsubmit={guardar}>
  {#await datos then d}
    {#each d.personas as p (p.id)}
      <label>
        <input type="checkbox" value={p.id} bind:group={elegidas} />
        {p.nombre}
        {#if !p.autorizada}<span class="chapa alerta">No puede venir</span>
        {:else if p.faltan.length}<span class="chapa aviso">Falta: {p.faltan.join(', ')}</span>{/if}
      </label>
    {:else}
      <p class="muted">
        Este proveedor no tiene a nadie apuntado.
        <a href={resolve('/proveedores/[id]', { id: String(v.proveedor_id) })}>Ir a su ficha</a>
      </p>
    {/each}
  {/await}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>Guardar</button>
    <button class="btn sutil" type="button" onclick={alCancelar}>Cancelar</button>
  </div>
</form>

<style>
  form {
    display: grid;
    gap: 12px;
    margin-top: 12px;
  }
  label {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
</style>
