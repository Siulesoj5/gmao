<script lang="ts">
  import { untrack } from 'svelte';
  import { api } from '#lib/api/client.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { alcanceDeHoy, type Sistema } from './vista.ts';

  /** Qué abarca el sistema de calidad y qué se deja fuera. Cambiarlo no borra lo que decía antes. */
  let { datos, alCambiar }: { datos: Sistema; alCambiar: () => void } = $props();
  const vale = $derived(alcanceDeHoy(datos));
  const otros = $derived(datos.alcances.filter((a) => a !== vale));
  let cambiando = $state(false);
  let e = $state({ alcance: '', centros: '', exclusiones: '', desde: untrack(() => datos.hoy) });
  const form = new EstadoForm();
  const abrir = () => {
    e = {
      ...{ alcance: vale?.alcance ?? '', centros: vale?.centros ?? '', exclusiones: vale?.exclusiones ?? '' },
      desde: datos.hoy,
    };
    cambiando = true;
  };
  function guardar(ev: SubmitEvent) {
    ev.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/sistema-calidad/alcance', { body: { ...$state.snapshot(e), desde: e.desde || null } });
      avisos.ok('Guardado');
      cambiando = false;
      alCambiar();
    });
  }
</script>

<section>
  <h2>Qué abarca</h2>
  {#if cambiando}
    <form onsubmit={guardar}>
      <label>
        Qué se hace
        <textarea
          required
          maxlength="2000"
          placeholder="El mantenimiento y la reparación de las máquinas del taller"
          bind:value={e.alcance}></textarea>
      </label>
      <label>En qué centros <input maxlength="1000" bind:value={e.centros} /></label>
      <label>
        Qué se deja fuera, y por qué
        <textarea maxlength="2000" bind:value={e.exclusiones}></textarea>
      </label>
      <label>Desde cuándo <CampoFecha required bind:value={e.desde} /></label>
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      <div class="fila">
        <button class="btn primario" disabled={form.ocupado}>Guardar</button>
        <button class="btn sutil" type="button" onclick={() => (cambiando = false)}>Cancelar</button>
      </div>
    </form>
  {:else}
    {#if vale}
      <p class="texto">{vale.alcance}</p>
      {#if vale.centros}<p>Centros: {vale.centros}</p>{/if}
      {#if vale.exclusiones}<p class="texto">Se deja fuera: {vale.exclusiones}</p>{/if}
      <p class="muted">Desde el {fecha(vale.desde)}{vale.usuario ? `. Lo apuntó ${vale.usuario}` : ''}.</p>
    {:else}
      <p class="muted">Todavía no se ha dicho.</p>
    {/if}
    {#if datos.puede}<button class="btn" type="button" onclick={abrir}>{vale ? 'Cambiar' : 'Decirlo'}</button>{/if}
    {#if otros.length}
      <details>
        <summary>{otros.length === 1 ? 'Otra versión' : `Otras ${otros.length} versiones`}</summary>
        <ul>
          {#each otros as a (a.id)}
            <li class="texto">
              <strong>Desde el {fecha(a.desde)}:</strong>
              {a.alcance}{a.exclusiones ? ` Fuera: ${a.exclusiones}` : ''}
            </li>
          {/each}
        </ul>
      </details>
    {/if}
  {/if}
</section>

<style>
  section {
    margin-bottom: 24px;
  }
  form {
    display: grid;
    gap: 12px;
    max-width: 560px;
  }
  label {
    display: grid;
    gap: 4px;
  }
  .texto {
    white-space: pre-line;
    max-width: 80ch;
  }
  details {
    margin-top: 12px;
  }
  summary {
    cursor: pointer;
  }
</style>
