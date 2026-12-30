<script lang="ts">
  import { resolve } from '$app/paths';
  import { untrack } from 'svelte';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { CLASES, queCubre } from '#lib/features/coberturas/vista.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Si la máquina tenía contrato o garantía el día del aviso, lo dice antes de que alguien la abra o pague de más. */
  type Orden = Respuesta<'/api/ordenes/{id}'>;
  let { orden, alCambiar }: { orden: Orden; alCambiar: () => void } = $props();
  const o = untrack(() => orden);
  const c = o.cobertura;
  const sesion = leerSesion();
  const decide =
    sesion.puede('ordenes.planificar') &&
    sesion.tieneModulo('externos') &&
    !['cerrada', 'cancelada'].includes(o.estado);
  const enlaza = sesion.puede('proveedores.ver') && sesion.tieneModulo('externos');
  let abierto = $state(false);
  let cual = $state(c.id ?? c.posibles[0]?.id ?? 0);
  let alcance = $state(c.alcance ?? (c.posibles.length ? 'total' : 'no'));
  let motivo = $state(c.motivo);
  const form = new EstadoForm();
  const opciones = c.posibles.length
    ? ({ total: 'Lo cubre entero', parcial: 'Cubre una parte', no: 'No se usa' } as const)
    : ({ no: 'No se usa' } as const);

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('PUT', '/api/ordenes/{id}/cobertura', {
        params: { id: o.id },
        body: { alcance, cobertura_id: alcance === 'no' ? null : cual, motivo: motivo.trim() },
      });
      avisos.ok('Guardado');
      alCambiar();
    });
  }
</script>

{#if c.alcance || c.posibles.length || c.garantia_ficha}
  <section class:llama={!c.alcance}>
    <h2>Contrato o garantía</h2>
    {#if c.id}
      <p>
        <strong>{c.clase && CLASES[c.clase]}:</strong>
        {#if enlaza}<a href={resolve('/contratos/[id]', { id: String(c.id) })}>{c.titulo}</a>{:else}{c.titulo}{/if}
        de {c.proveedor}.
        {c.alcance === 'parcial' ? `Cubre una parte. No entra: ${c.motivo}` : 'Lo cubre entero.'}
      </p>
    {:else if c.alcance === 'no'}
      <p>No se usa: {c.motivo}</p>
    {:else}
      <p>Esta máquina estaba cubierta el día del aviso. Mira si le toca a otro antes de repararla.</p>
      <ul>
        {#each c.posibles as x (x.id)}
          <li>
            <strong>{CLASES[x.clase]}:</strong>
            {#if enlaza}<a href={resolve('/contratos/[id]', { id: String(x.id) })}>{x.titulo}</a>{:else}{x.titulo}{/if}
            de {x.proveedor}{x.vence ? `, hasta el ${fecha(x.vence)}` : ''}. Cubre: {queCubre(x)}.
            {#if x.excluye}<span class="muted">No incluye: {x.excluye}</span>{/if}
          </li>
        {/each}
        {#if c.garantia_ficha}<li>Su ficha dice que está en garantía hasta el {fecha(c.garantia_ficha)}.</li>{/if}
      </ul>
    {/if}
    {#if decide && !abierto}
      <button class="btn" type="button" onclick={() => (abierto = true)}>{c.alcance ? 'Cambiar' : 'Decidir'}</button>
    {/if}
    {#if abierto}
      <form class="formulario" onsubmit={guardar}>
        <div class="pestanas" role="group" aria-label="Qué se hace">
          {#each Object.entries(opciones) as [v, n] (v)}
            <button type="button" aria-pressed={alcance === v} onclick={() => (alcance = v as typeof alcance)}>
              {n}
            </button>
          {/each}
        </div>
        {#if alcance !== 'no' && c.posibles.length > 1}
          <label>
            Cuál
            <select bind:value={cual}>
              {#each c.posibles as x (x.id)}<option value={x.id}>{x.titulo} · {x.proveedor}</option>{/each}
            </select>
          </label>
        {/if}
        {#if alcance !== 'total'}
          <label>
            {alcance === 'no' ? 'Por qué no se usa' : 'Qué no entra'}
            <input required maxlength="300" bind:value={motivo} />
          </label>
        {/if}
        {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
        <div class="fila">
          <button class="btn primario" disabled={form.ocupado}>Guardar</button>
          <button class="btn sutil" type="button" onclick={() => (abierto = false)}>Cancelar</button>
        </div>
      </form>
    {/if}
  </section>
{/if}

<style>
  .llama {
    padding: 0 16px 16px;
    border: 1px solid var(--warn);
    border-radius: var(--radius);
  }
  form label {
    display: grid;
    gap: 4px;
  }
  ul {
    padding-left: 20px;
  }
</style>
