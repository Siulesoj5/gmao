<script lang="ts">
  import { untrack } from 'svelte';
  import { api } from '#lib/api/client.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaHora, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { aMomento, cuanto, deMomento, type Servicios } from './vista.ts';

  /** Cuándo se avisó al proveedor, cuándo llegó y cuándo lo resolvió, frente a lo que dice el contrato. */
  let {
    orden,
    tiempos,
    puede,
    alCambiar,
  }: { orden: number; tiempos: Servicios['tiempos']; puede: boolean; alCambiar: () => void } = $props();
  const t = untrack(() => tiempos);
  let abierto = $state(false);
  const ahora = deMomento(new Date().toISOString().slice(0, 19));
  let avisado = $state(t ? deMomento(t.avisado) : { ...ahora });
  let llega = $state(deMomento(t?.llega ?? null));
  let resuelve = $state(deMomento(t?.resuelve ?? null));
  let espera = $state<number | null>(t?.espera_horas || null);
  let motivo = $state(t?.espera_motivo ?? '');
  const form = new EstadoForm();
  const HITOS = [
    ['llega', 'llegada', 'Llegó', 'Sin llegar'],
    ['resuelve', 'solucion', 'Lo resolvió', 'Sin resolver'],
  ] as const;

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('PUT', '/api/ordenes/{id}/tiempos-proveedor', {
        params: { id: orden },
        body: {
          avisado: aMomento(avisado.dia, avisado.hora) ?? '',
          llega: aMomento(llega.dia, llega.hora),
          resuelve: aMomento(resuelve.dia, resuelve.hora),
          ...{ espera_horas: espera ?? 0, espera_motivo: motivo.trim() },
        },
      });
      avisos.ok('Guardado');
      alCambiar();
    });
  }
</script>

<section>
  <h2>Tiempos del proveedor</h2>
  {#if t}
    <ul>
      <li>Avisado el {fechaHora(t.avisado)}</li>
      {#each HITOS as [k, medida, hecho, falta] (k)}
        {@const m = t[medida]}
        <li>
          {t[k] ? `${hecho} el ${fechaHora(t[k])}` : falta}: {cuanto(m)}
          {#if m.estado === 'tarde'}<span class="chapa alerta">Fuera de plazo</span>
          {:else if m.estado === 'a_tiempo'}<span class="chapa bien">A tiempo</span>{/if}
        </li>
      {/each}
      {#if t.espera_horas}
        <li class="muted">
          Tardó {numero(t.solucion.horas, 1)} h en total. Se descuentan {numero(t.espera_horas, 1)} h por esperarnos: {t.espera_motivo}
        </li>
      {/if}
    </ul>
  {/if}
  {#if puede && !abierto}
    <button class="btn" type="button" onclick={() => (abierto = true)}>
      {t ? 'Apuntar o corregir' : 'Apuntar que se le ha avisado'}
    </button>
  {/if}
  {#if abierto}
    <form class="formulario" onsubmit={guardar}>
      {@render momento('Se le avisó', avisado, true)}
      {@render momento('Llegó', llega)}
      {@render momento('Lo resolvió', resuelve)}
      <label>
        Horas que ha esperado por nosotros
        <input type="number" min="0" step="0.25" placeholder="Ninguna" bind:value={espera} />
      </label>
      {#if espera}
        <label>
          Por qué ha esperado
          <input required maxlength="300" placeholder="La máquina no estaba parada" bind:value={motivo} />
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

{#snippet momento(nombre: string, m: { dia: string; hora: string }, required = false)}
  <div class="momento" role="group" aria-label={nombre}>
    <span>{nombre}</span>
    <CampoFecha aria-label="{nombre}, día" {required} bind:value={m.dia} />
    <input type="time" aria-label="{nombre}, hora" required={required || !!m.dia} bind:value={m.hora} />
    {#if !m.dia}
      <button class="btn" type="button" onclick={() => Object.assign(m, ahora)}>Ahora</button>
    {/if}
  </div>
{/snippet}

<style>
  form {
    display: grid;
    gap: 12px;
    margin-top: 12px;
  }
  ul {
    padding-left: 20px;
  }
  .momento {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .momento > span {
    flex: 0 0 100px;
  }
  form label {
    display: grid;
    gap: 4px;
  }
</style>
