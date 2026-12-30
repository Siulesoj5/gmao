<script lang="ts">
  import { untrack } from 'svelte';
  import { api } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { CRITERIOS, CRITERIOS_DE, type ModeloValoracion } from './valoracion.ts';

  /** Cuánto cuenta cada cosa. Lo ya guardado no cambia. */
  let { modelo, alGuardar, alCancelar }: { modelo: ModeloValoracion; alGuardar: () => void; alCancelar: () => void } =
    $props();
  const m = untrack(() => modelo);
  let pesos = $state<{ criterio: ModeloValoracion['criterios'][number]['criterio']; peso: number | null }[]>(
    CRITERIOS_DE[m.para].map((criterio) => ({
      criterio,
      peso: m.criterios.find((c) => c.criterio === criterio)?.peso ?? 0,
    })),
  );
  let meses = $state<number | null>(m.meses);
  let minimo = $state<number | null>(m.minimo);
  let bien = $state<number | null>(m.bien);
  let mal = $state<number | null>(m.mal);
  const suma = $derived(pesos.reduce((s, p) => s + (p.peso ?? 0), 0));
  const form = new EstadoForm();
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/valoraciones/modelos', {
        body: {
          ...{ para: m.para, meses: meses ?? 0, minimo: minimo ?? 0, bien: bien ?? 0, mal: mal ?? 0 },
          criterios: pesos.map((p) => ({ criterio: p.criterio, peso: p.peso ?? 0 })),
        },
      });
      avisos.ok('Guardado');
      alGuardar();
    });
  }
</script>

<form onsubmit={guardar}>
  {#each pesos as p (p.criterio)}
    <label>{CRITERIOS[p.criterio].nombre} <input type="number" min="0" max="100" bind:value={p.peso} /></label>
  {/each}
  <p class:error={suma !== 100}>Suman {suma}{suma === 100 ? '' : ', y tienen que sumar 100'}.</p>
  <label>Cuántos meses se miran <input type="number" min="1" max="60" required bind:value={meses} /></label>
  <label>
    Cuántos casos hacen falta para que algo cuente <input
      type="number"
      min="1"
      max="100"
      required
      bind:value={minimo}
    />
  </label>
  <label>Nota para seguir con él sin más <input type="number" min="0" max="100" required bind:value={bien} /></label>
  <label>
    Por debajo de esta, dejar de contar con él <input type="number" min="0" max="100" required bind:value={mal} />
  </label>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado || suma !== 100}>Guardar</button>
    <button class="btn sutil" type="button" onclick={alCancelar}>Cancelar</button>
  </div>
</form>

<style>
  form {
    display: grid;
    gap: 12px;
    max-width: 480px;
    margin-bottom: 20px;
  }
  label {
    display: grid;
    gap: 4px;
  }
  p {
    margin: 0;
  }
</style>
