<script lang="ts">
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { eurosRedondos as euros, fecha } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Aprobar el presupuesto del año. Desde entonces cada cambio se explica, y se puede pasar dinero entre máquinas. */
  let {
    datos: d,
    anio,
    maquinas,
    alCambiar,
  }: {
    datos: Respuesta<'/api/costes/presupuestos/aprobacion'>;
    anio: number;
    /** Las máquinas, con su presupuesto de ahora. */
    maquinas: { id: number; codigo: string; nombre: string; importe: number }[];
    alCambiar: () => void;
  } = $props();
  let pasando = $state(false);
  let de = $state(0);
  let a = $state(0);
  let importe = $state<number | null>(null);
  let motivo = $state('');
  const form = new EstadoForm();
  const aprobar = () =>
    form.run(async () => {
      await api('POST', '/api/costes/presupuestos/aprobar', { body: { anio } });
      avisos.ok('Presupuesto aprobado');
      alCambiar();
    });
  function pasar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/costes/presupuestos/traspaso', { body: { anio, de, a, importe: importe ?? 0, motivo } });
      avisos.ok('Presupuesto pasado');
      [pasando, de, a, importe, motivo] = [false, 0, 0, null, ''];
      alCambiar();
    });
  }
</script>

{#if d.vigente || d.aprobado}
  <section>
    {#if d.aprobado}
      <p class="fila">
        <span class="chapa bien">Aprobado</span>
        <span>
          {d.aprobado_por ?? ''} el {fecha(d.aprobado)}.
          {d.inicial === d.vigente
            ? `Son ${euros(d.vigente)}`
            : `Eran ${euros(d.inicial)} y ahora son ${euros(d.vigente)}`}.
        </span>
        {#if !pasando}
          <button class="btn" type="button" onclick={() => (pasando = true)}>Pasar dinero entre máquinas</button>
        {/if}
      </p>
      {#if pasando}
        <form class="fila" onsubmit={pasar}>
          <select required aria-label="De qué máquina" bind:value={de}>
            <option value={0} disabled>De…</option>
            {#each maquinas.filter((m) => m.importe > 0) as m (m.id)}
              <option value={m.id}>{m.codigo} · {m.nombre} ({euros(m.importe)})</option>
            {/each}
          </select>
          <select required aria-label="A qué máquina" bind:value={a}>
            <option value={0} disabled>A…</option>
            {#each maquinas.filter((m) => m.id !== de) as m (m.id)}
              <option value={m.id}>{m.codigo} · {m.nombre}</option>
            {/each}
          </select>
          <input
            type="number"
            min="0.01"
            step="0.01"
            required
            aria-label="Euros"
            placeholder="€"
            bind:value={importe}
          />
          <input
            class="motivo"
            required
            maxlength="300"
            aria-label="Por qué"
            placeholder="Por qué"
            bind:value={motivo}
          />
          <button class="btn primario" disabled={form.ocupado || !de || !a}>Pasar</button>
          <button class="btn sutil" type="button" onclick={() => (pasando = false)}>Cancelar</button>
        </form>
      {/if}
      {#if d.cambios.length}
        <details>
          <summary>
            <Icono nombre="history" tamano={14} />
            {d.cambios.length === 1 ? 'Un cambio' : `${d.cambios.length} cambios`} desde que se aprobó
          </summary>
          <ul>
            {#each d.cambios as x (x.id)}
              <li>
                <b>{x.activo_codigo ? `${x.activo_codigo} · ${x.activo_nombre}` : 'Total del año'}</b>: de {euros(
                  x.antes,
                )} a {euros(x.despues)}. {x.motivo}
                <span class="muted">
                  ({x.creado_por ?? 'Alguien'}, {fecha(x.creado)}{x.traspaso ? ', entre máquinas' : ''})
                </span>
              </li>
            {/each}
          </ul>
        </details>
      {/if}
    {:else}
      <p class="fila">
        <span class="chapa gris">Sin aprobar</span>
        <span>Cuando se aprueba, cada cambio se explica y se sigue viendo cuánto era al principio.</span>
        <button class="btn" type="button" disabled={form.ocupado} onclick={() => void aprobar()}>
          Aprobar el presupuesto de {anio}
        </button>
      </p>
    {/if}
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  </section>
{/if}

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
  .fila span:not(.chapa) {
    flex: 0 1 auto;
  }
  select {
    max-width: 100%;
  }
  .motivo {
    flex: 1 1 200px;
  }
  input[type='number'] {
    width: 110px;
  }
  summary {
    cursor: pointer;
  }
  ul {
    margin: 8px 0 0;
    padding-left: 18px;
  }
</style>
