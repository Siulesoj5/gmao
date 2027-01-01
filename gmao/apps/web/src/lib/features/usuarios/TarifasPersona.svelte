<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros, fecha, fechaLocal, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Lo que cuesta la hora de una persona desde cada fecha: una subida de sueldo no cambia lo ya gastado. */
  let { persona, alCambiar }: { persona: number; alCambiar: () => void } = $props();
  const datos = $derived(api('GET', '/api/usuarios/{id}/tarifas', { params: { id: persona } }));
  const hoy = fechaLocal();
  const SIEMPRE = '2000-01-01';
  let abierto = $state(false);
  let como = $state<'hora' | 'anual'>('hora');
  let desde = $state(hoy);
  let coste = $state<number | null>(null);
  let anual = $state<number | null>(null);
  let horas = $state<number | null>(null);
  const sale = $derived(anual && horas ? Math.round((anual / horas) * 100) / 100 : null);
  const form = new EstadoForm();

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/usuarios/{id}/tarifas', {
        params: { id: persona },
        body: {
          desde,
          ...(como === 'hora' ? { coste_hora: coste ?? 0 } : { coste_anual: anual ?? 0, horas_anuales: horas ?? 0 }),
        },
      });
      avisos.ok('Coste por hora guardado');
      abierto = false;
      alCambiar();
    });
  }
</script>

<Cargando promesa={datos} callado>
  {#snippet children(d)}
    {#if d.puede || d.tarifas.length > 1}
      <details>
        <summary>Lo que cuesta su hora desde cada fecha</summary>
        <ul>
          {#each d.tarifas as t (t.id)}
            <li>
              {t.desde === SIEMPRE ? 'Desde el principio' : `Desde el ${fecha(t.desde)}`}:
              <strong>{t.coste_hora === null ? 'sin saber' : euros(t.coste_hora)}</strong>
              {#if t.desde > hoy}<span class="chapa">Más adelante</span>{/if}
              {#if t.coste_anual !== null && t.horas_anuales !== null}
                <span class="muted">({euros(t.coste_anual)} al año entre {numero(t.horas_anuales)} h)</span>
              {/if}
            </li>
          {:else}
            <li class="muted">Todavía no se ha dicho.</li>
          {/each}
        </ul>
        {#if abierto}
          <form onsubmit={guardar}>
            <div class="pestanas" role="group" aria-label="Cómo se dice">
              <button type="button" aria-pressed={como === 'hora'} onclick={() => (como = 'hora')}>Por hora</button>
              <button type="button" aria-pressed={como === 'anual'} onclick={() => (como = 'anual')}>
                Con lo que cuesta al año
              </button>
            </div>
            <label>Desde <CampoFecha required bind:value={desde} /></label>
            {#if como === 'hora'}
              <label>
                Coste por hora (€)
                <input required type="number" min="0" max="1000" step="0.01" bind:value={coste} />
              </label>
            {:else}
              <label>
                Lo que cuesta al año a la empresa (€)
                <input required type="number" min="1" max="1000000" step="0.01" bind:value={anual} />
              </label>
              <label>
                Horas que trabaja de verdad al año
                <input required type="number" min="1" max="4000" step="1" bind:value={horas} />
              </label>
              {#if sale !== null}<p>Sale a <strong>{euros(sale)}</strong> la hora.</p>{/if}
            {/if}
            {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
            <div class="fila">
              <button class="btn primario" disabled={form.ocupado}>Guardar</button>
              <button class="btn sutil" type="button" onclick={() => (abierto = false)}>Cancelar</button>
            </div>
          </form>
        {:else if d.puede}
          <button class="btn" type="button" onclick={() => (abierto = true)}>Cambiar desde una fecha</button>
        {/if}
      </details>
    {/if}
  {/snippet}
</Cargando>

<style>
  details {
    margin: 8px 0 16px;
  }
  summary {
    cursor: pointer;
    color: var(--link);
    min-height: 24px;
  }
  ul {
    margin: 8px 0;
    padding-left: 18px;
  }
  form {
    display: grid;
    gap: 10px;
  }
  form label {
    display: grid;
    gap: 4px;
  }
  p {
    margin: 0;
  }
</style>
