<script lang="ts">
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros, numero } from '#lib/ui/formato.ts';
  import { faltaTexto } from './coste-previsto.ts';
  import { nombreMes } from './planes.ts';

  /** Qué pasaría haciendo unos planes más o menos a menudo, o con más o menos horas de equipo. No cambia ninguno. */
  let { meses }: { meses: number } = $props();
  type Plan = Respuesta<'/api/planes'>[number];
  type Cambio = { plan_id: number; frecuencia_tipo: Plan['frecuencia_tipo']; frecuencia_valor: number | null };
  type Resultado = Awaited<ReturnType<typeof api<'POST', '/api/planes/probar'>>>;
  let planes = $state.raw<Plan[]>([]);
  let cambios = $state<Cambio[]>([]);
  let horas = $state<number | null>(null);
  let elegido = $state(0);
  let r = $state.raw<Resultado | null>(null);
  const form = new EstadoForm();
  void api('GET', '/api/planes')
    .then((l) => (planes = l.filter((p) => p.activo)))
    .catch(() => {});
  const plan = (id: number) => planes.find((p) => p.id === id);
  const suma = (x: Resultado, cual: 'antes' | 'despues', que: 'coste' | 'horas') =>
    x.meses.reduce((s, m) => s + m[cual][que], 0);

  function anadir() {
    const p = plan(elegido);
    if (p) cambios.push({ plan_id: p.id, frecuencia_tipo: p.frecuencia_tipo, frecuencia_valor: p.frecuencia_valor });
    elegido = 0;
  }
  function probar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      r = await api('POST', '/api/planes/probar', {
        body: {
          meses,
          horas_semana: horas,
          cambios: cambios.map((x) => ({ ...x, frecuencia_valor: x.frecuencia_valor ?? 0 })),
        },
      });
    });
  }
  /** Se haría menos veces que ahora. */
  const menos = (p: Resultado['planes'][number]) => p.despues.veces < p.antes.veces;
  const veces = (n: number) => (n === 1 ? '1 vez' : `${numero(n)} veces`);
  const diferencia = (x: Resultado): number => suma(x, 'despues', 'coste') - suma(x, 'antes', 'coste');
</script>

{#snippet horasDe(m: { horas: number; capacidad: number })}
  {numero(m.horas)} h{m.capacidad ? ` de ${numero(m.capacidad)}` : ', sin técnicos'}
{/snippet}

<form onsubmit={probar}>
  <p class="muted">Cambia cada cuánto se hacen y mira qué pasa. Los planes se quedan como están.</p>
  {#each cambios as x, i (x.plan_id)}
    {@const p = plan(x.plan_id)}
    <div class="cambio">
      <span>{p?.titulo} <span class="sub">{p?.activo_codigo}</span></span>
      <span class="fila">
        cada
        <input aria-label="Cada cuánto" type="number" min="1" required bind:value={x.frecuencia_valor} />
        <select aria-label="Unidad de tiempo" bind:value={x.frecuencia_tipo}>
          <option value="dias">días</option>
          <option value="meses">meses</option>
          <option value="horas">horas de uso</option>
        </select>
        <button class="btn sutil" type="button" aria-label="Quitar" onclick={() => cambios.splice(i, 1)}>
          <Icono nombre="x" tamano={15} />
        </button>
      </span>
    </div>
  {/each}
  <div class="fila-campos">
    <label class="campo">
      <span>Plan</span>
      <select bind:value={elegido} onchange={anadir}>
        <option value={0}>Añadir un plan…</option>
        {#each planes.filter((p) => !cambios.some((x) => x.plan_id === p.id)) as p (p.id)}
          <option value={p.id}>{p.activo_codigo} · {p.titulo}</option>
        {/each}
      </select>
    </label>
    <label class="campo">
      <span>Horas del equipo a la semana</span>
      <input type="number" min="0" max="10000" step="any" placeholder="Las de ahora" bind:value={horas} />
    </label>
  </div>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <button class="btn primario" disabled={form.ocupado || (!cambios.length && horas === null)}>Probar</button>
</form>

{#if r}
  {@const d = diferencia(r)}
  <div class="resultado" role="status">
    <p class="grande">
      {#if Math.abs(d) < 0.01}Costaría lo mismo{:else}{euros(Math.abs(d))} {d > 0 ? 'más' : 'menos'}{/if}
      <span class="muted">
        en {r.meses.length} meses: de {euros(suma(r, 'antes', 'coste'))} a {euros(suma(r, 'despues', 'coste'))}
      </span>
    </p>
    {#each r.planes as p (p.id)}
      <p>
        <strong>{p.titulo}</strong> ({p.activo_codigo}): de {veces(p.antes.veces)} a {veces(p.despues.veces)}, de
        {euros(p.antes.coste)} a {euros(p.despues.coste)}.
        {#if p.falta.length}<span class="chapa aviso">Falta {faltaTexto(p.falta)}</span>{/if}
        {#if p.obligado && menos(p)}
          <span class="chapa alerta">Es obligatorio</span> Lo pide una ley, una norma o un contrato: mira si se puede hacer
          menos.
        {/if}
      </p>
    {/each}
    <div class="tabla-ancha">
      <table>
        <thead>
          <tr><th>Mes</th><th>Coste ahora</th><th>Coste probado</th><th>Horas ahora</th><th>Horas probadas</th></tr>
        </thead>
        <tbody>
          {#each r.meses as m (m.mes)}
            <tr>
              <td>{nombreMes(m.mes)}</td>
              <td>{euros(m.antes.coste)}</td>
              <td>{euros(m.despues.coste)}</td>
              <td>{@render horasDe(m.antes)}</td>
              <td>
                {@render horasDe(m.despues)}
                {#if m.despues.capacidad && m.despues.horas > m.despues.capacidad}
                  <span class="chapa alerta">No da abasto</span>
                {/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </div>
{/if}

<style>
  form {
    display: grid;
    gap: 12px;
    max-width: 720px;
    justify-items: start;
  }
  form > :global(*) {
    margin: 0;
  }
  .cambio {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 16px;
    width: 100%;
    padding-bottom: 8px;
    border-bottom: 1px solid var(--border);
  }
  .cambio input {
    width: 90px;
  }
  .cambio select {
    width: auto;
  }
  .fila-campos {
    width: 100%;
  }
  .resultado {
    margin-top: 20px;
  }
  .grande {
    font-size: 1.25rem;
    font-weight: 600;
  }
  .grande .muted {
    font-size: 1rem;
    font-weight: 400;
  }
  td {
    white-space: nowrap;
  }
</style>
