<script lang="ts">
  import { untrack } from 'svelte';
  import { api } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { eurosRedondos as euros, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { repartoComo } from './resumen.ts';

  /** Qué parte del presupuesto del año toca cada mes: una parada en agosto no se gasta como un mes normal. */
  let {
    anio,
    presupuesto,
    pct,
    anterior,
    aprobado,
    alCambiar,
  }: {
    anio: number;
    presupuesto: number;
    pct: number[] | null;
    /** Lo gastado cada mes del año anterior, para copiarlo. */
    anterior: readonly number[];
    aprobado: boolean;
    alCambiar: () => void;
  } = $props();
  const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  // 8,3 ocho veces y 8,4 cuatro: suman 100.
  const IGUALES = MESES.map((_, i) => (i % 3 === 2 ? 8.4 : 8.3));
  const como = $derived(repartoComo(anterior));
  let abierto = $state(false);
  let meses = $state<(number | null)[]>(untrack(() => pct ?? IGUALES));
  let motivo = $state('');
  const suma = $derived(Math.round(meses.reduce((s: number, x) => s + (x ?? 0), 0) * 10) / 10);
  const form = new EstadoForm();

  const guardar = (valor: number[] | null) =>
    form.run(async () => {
      await api('PUT', '/api/costes/presupuestos/meses', { body: { anio, meses: valor, motivo: motivo.trim() } });
      avisos.ok('Reparto guardado');
      alCambiar();
    });
</script>

<section>
  {#if !abierto}
    <p class="fila">
      <span>
        {pct
          ? 'Cada mes tiene su parte del presupuesto.'
          : 'El presupuesto se reparte a partes iguales entre los meses.'}
      </span>
      <button class="btn" type="button" onclick={() => (abierto = true)}>
        {pct ? 'Cambiar el reparto por meses' : 'Repartirlo de otra forma'}
      </button>
    </p>
  {:else}
    <form
      onsubmit={(e) => {
        e.preventDefault();
        void guardar(meses.map((x) => x ?? 0));
      }}
    >
      <h2>Qué parte del año toca cada mes</h2>
      <div class="fila">
        {#if como}
          <button class="btn" type="button" onclick={() => (meses = [...como])}>Como se gastó en {anio - 1}</button>
        {/if}
        {#if pct}
          <button
            class="btn"
            type="button"
            disabled={form.ocupado || (aprobado && !motivo.trim())}
            onclick={() => guardar(null)}
          >
            Volver a partes iguales
          </button>
        {/if}
      </div>
      <div class="meses">
        {#each MESES as m, i (m)}
          <label>
            {m} (%)
            <input type="number" min="0" max="100" step="0.1" required bind:value={meses[i]} />
            {#if presupuesto}<small class="muted">{euros((presupuesto * (meses[i] ?? 0)) / 100)}</small>{/if}
          </label>
        {/each}
      </div>
      <p class:error={suma !== 100}>
        Suman {numero(suma, 1)} %{suma === 100
          ? ''
          : suma < 100
            ? `: falta ${numero(100 - suma, 1)}`
            : `: sobra ${numero(suma - 100, 1)}`}.
      </p>
      {#if aprobado}
        <label>Por qué se cambia <input required maxlength="300" bind:value={motivo} /></label>
      {/if}
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      <div class="fila">
        <button class="btn primario" disabled={form.ocupado || suma !== 100}>Guardar el reparto</button>
        <button class="btn sutil" type="button" onclick={() => (abierto = false)}>Cancelar</button>
      </div>
    </form>
  {/if}
</section>

<style>
  section {
    margin-bottom: 14px;
  }
  .fila {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  form {
    display: grid;
    gap: 12px;
    max-width: 760px;
  }
  .meses {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(100px, 1fr));
    gap: 10px;
  }
  label {
    display: grid;
    gap: 4px;
  }
  .meses input {
    width: 100%;
  }
</style>
