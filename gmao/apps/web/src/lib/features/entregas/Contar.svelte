<script lang="ts">
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { deQue } from './vista.ts';

  /** Decir cuántos hay de una cosa en un recuento. */
  let { linea, alGuardar }: { linea: Respuesta<'/api/entregas/recuentos/mios'>[number]; alGuardar: () => unknown } =
    $props();
  let otra = $state(false);
  let hay = $state<number | null>(null);
  let nota = $state('');
  const form = new EstadoForm();
  const enviar = (n: number) =>
    form.run(async () => {
      await api('POST', '/api/entregas/recuentos/{id}/lineas/{linea}/contar', {
        params: { id: linea.recuento_id, linea: linea.id },
        body: { hay: n, nota: nota.trim() },
      });
      avisos.ok('Apuntado');
      otra = false;
      await alGuardar();
    });
</script>

{#if otra}
  <form
    class="formulario"
    onsubmit={(e) => {
      e.preventDefault();
      void enviar(hay ?? 0);
    }}
  >
    <label class="campo">
      Cuántos hay de {deQue(linea)}
      <input type="number" required min="0" max="100000" step="any" bind:value={hay} />
    </label>
    <label class="campo">Qué ha pasado <input maxlength="300" placeholder="Se rompió en…" bind:value={nota} /></label>
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <div class="fila">
      <button class="btn primario" disabled={form.ocupado}>Guardar</button>
      <button class="btn" type="button" onclick={() => (otra = false)}>Cancelar</button>
    </div>
  </form>
{:else}
  <span class="fila">
    <button
      class="btn"
      type="button"
      disabled={form.ocupado}
      aria-label="Está bien: {deQue(linea)}"
      onclick={() => void enviar(linea.quedan)}
    >
      {linea.quedan === 1 ? 'Está' : `Están los ${numero(linea.quedan)}`}
    </button>
    <button
      class="btn sutil"
      type="button"
      aria-label="No cuadra: {deQue(linea)}"
      onclick={() => {
        hay = 0;
        otra = true;
      }}
    >
      No cuadra
    </button>
  </span>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
{/if}

<style>
  form {
    width: 100%;
    max-width: 480px;
  }
  .fila {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
</style>
