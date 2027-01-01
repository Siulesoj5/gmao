<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import { type Comparacion, type Coste, loQueCambia, SALE, supuestos } from '#lib/features/costes/maquinas.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros, eurosRedondos, fechaHora, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Una máquina: lo que cuesta tenerla, y si sale mejor seguir con ella o cambiarla. */
  const gestiona = leerSesion().puede('costes.gestionar');
  const id = $derived(Number(page.params.id));
  let vez = $state(0);
  const datos = $derived(
    Promise.all([
      api('GET', '/api/costes/maquinas', { query: { anios: 3 } }),
      (void vez, api('GET', '/api/costes/maquinas/{id}/comparaciones', { params: { id } })),
    ]).then(([c, l]) => ({ maquina: c.maquinas.find((m) => m.id === id) ?? null, comparaciones: l })),
  );
  let f = $state<Record<
    'arreglo' | 'venta' | 'anual' | 'sube' | 'anios' | 'precio' | 'nAnual' | 'nAnios' | 'final' | 'interes',
    number | null
  > | null>(null);
  let notas = $state('');
  const form = new EstadoForm();
  /** Lo que se sabe de la máquina viene puesto. */
  function abrir(m: Coste | null) {
    f = {
      ...{ arreglo: null, venta: 0, anual: m ? Math.round(m.al_anio) : null, sube: 0, anios: null },
      ...{ precio: m?.valor_reposicion ?? null, nAnual: null, nAnios: null, final: 0, interes: 3 },
    };
    notas = '';
  }
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const x = $state.snapshot(f)!;
      await api('POST', '/api/costes/maquinas/{id}/comparaciones', {
        params: { id },
        body: {
          ...{ interes: x.interes ?? 0, seguir_arreglo: x.arreglo ?? 0, seguir_venta: x.venta ?? 0 },
          ...{ seguir_anual: x.anual ?? 0, seguir_sube: x.sube ?? 0, seguir_anios: x.anios ?? 0 },
          ...{ cambiar_precio: x.precio ?? 0, cambiar_anual: x.nAnual ?? 0, cambiar_anios: x.nAnios ?? 0 },
          ...{ cambiar_final: x.final ?? 0, notas: notas.trim() },
        },
      });
      f = null;
      vez++;
    });
  }

  let decidiendo = $state(0);
  let decision = $state<'seguir' | 'cambiar'>('seguir');
  let motivo = $state('');
  const decidir = new EstadoForm();
  function empezar(x: Comparacion) {
    decidiendo = x.id;
    decision = x.resultado.sale === 'cambiar' ? 'cambiar' : 'seguir';
    motivo = '';
    decidir.error = '';
  }
  function guardarDecision(e: SubmitEvent) {
    e.preventDefault();
    void decidir.run(async () => {
      await api('POST', '/api/costes/comparaciones/{id}/decidir', {
        params: { id: decidiendo },
        body: { decision, motivo: motivo.trim() },
      });
      avisos.ok('Guardado');
      decidiendo = 0;
      vez++;
    });
  }
  const quitar = (x: Comparacion) =>
    decidir.run(async () => {
      await api('DELETE', '/api/costes/comparaciones/{id}', { params: { id: x.id } });
      avisos.ok('Quitada');
      vez++;
    });
</script>

{#snippet campo(texto: string, clave: keyof NonNullable<typeof f>, obligatorio = false, entero = false)}
  <label>
    {texto}
    <input
      type="number"
      min={entero ? 1 : 0}
      max={entero ? 50 : undefined}
      step={entero ? 1 : 'any'}
      required={obligatorio}
      bind:value={f![clave]}
    />
  </label>
{/snippet}

<p><a href={resolve('/costes/maquinas')}>← Lo que cuesta cada máquina</a></p>
<Cargando promesa={datos}>
  {#snippet children(d)}
    {@const m = d.maquina}
    {#if m}
      <h1>{m.codigo} · {m.nombre}</h1>
      <p>
        {#if m.total}
          En los últimos {m.anios >= 2.99 ? '3 años' : `${numero(m.anios * 12, 0)} meses`} ha costado
          <strong>{eurosRedondos(m.total)}</strong>, {eurosRedondos(m.al_anio)} al año. En averías, {eurosRedondos(
            m.correctiva,
          )}{m.pct_valor === null ? '' : `. Cada año cuesta un ${numero(m.pct_valor, 1)} % de lo que vale nueva`}.
        {:else}No tiene costes en los últimos 3 años.{/if}
        <a href={resolve('/activos/[id]', { id: String(m.id) })}>Su ficha</a>
      </p>
    {/if}
    <h2>¿Arreglarla o cambiarla?</h2>
    {#if f}
      <form onsubmit={guardar}>
        <p class="muted">Todo en euros de hoy, sin contar lo que subirán los precios.</p>
        <fieldset>
          <legend>Seguir con ella</legend>
          {@render campo('Arreglarla ahora (€)', 'arreglo', true)}
          {@render campo('Lo que darían hoy por ella (€)', 'venta')}
          {@render campo('Mantenerla un año (€)', 'anual', true)}
          {@render campo('Cuánto sube eso cada año (%)', 'sube')}
          {@render campo('Años que aguantaría', 'anios', true, true)}
        </fieldset>
        <fieldset>
          <legend>Cambiarla</legend>
          {@render campo('La nueva, ya funcionando (€)', 'precio', true)}
          {@render campo('Mantenerla un año (€)', 'nAnual', true)}
          {@render campo('Años que duraría', 'nAnios', true, true)}
          {@render campo('Lo que valdría al final (€)', 'final')}
        </fieldset>
        <fieldset>
          <legend>Para las dos</legend>
          {@render campo('Interés del dinero, menos la inflación (%)', 'interes')}
          <label>De dónde salen los números <input maxlength="500" bind:value={notas} /></label>
        </fieldset>
        {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
        <div class="fila">
          <button class="btn primario" disabled={form.ocupado}>Comparar</button>
          <button class="btn" type="button" onclick={() => (f = null)}>Cancelar</button>
        </div>
      </form>
    {:else if gestiona}
      <p><button class="btn primario" type="button" onclick={() => abrir(m)}>Comparar</button></p>
    {/if}
    {#each d.comparaciones as x (x.id)}
      {@const [tono, sale] = SALE[x.resultado.sale]}
      <article>
        <p>
          <span class="chapa {tono}">{sale}</span>
          Seguir con ella cuesta <strong>{euros(x.resultado.seguir)}</strong> al año; cambiarla,
          <strong>{euros(x.resultado.cambiar)}</strong>.
        </p>
        <p>
          {x.resultado.empate === null
            ? 'Aunque mantener la vieja no costara nada, saldría mejor cambiarla.'
            : `Daría igual si mantener la vieja costara ${euros(x.resultado.empate)} el primer año.`}
          {loQueCambia(x.resultado)}
        </p>
        <details>
          <summary>Con qué números</summary>
          {#each supuestos(x) as s (s)}<p>{s}</p>{/each}
          {#if x.notas}<p>«{x.notas}»</p>{/if}
        </details>
        <p class="muted">{x.usuario ?? 'Alguien'}, {fechaHora(x.creado)}</p>
        {#if x.decision}
          <p>
            <strong>{x.decision === 'seguir' ? 'Se sigue con ella' : 'Se cambia por otra'}.</strong>
            «{x.decision_motivo}»
            <span class="muted">{x.decidido_por ?? 'Alguien'}, {fechaHora(x.decidido!)}</span>
          </p>
        {:else if decidiendo === x.id}
          <form class="decidir" onsubmit={guardarDecision}>
            <label>
              Qué se hace
              <select bind:value={decision}>
                <option value="seguir">Seguir con ella</option>
                <option value="cambiar">Cambiarla</option>
              </select>
            </label>
            <label>Por qué <input required maxlength="500" bind:value={motivo} /></label>
            {#if decidir.error}<p class="error" role="alert">{decidir.error}</p>{/if}
            <div class="fila">
              <button class="btn primario" disabled={decidir.ocupado}>Guardar</button>
              <button class="btn" type="button" onclick={() => (decidiendo = 0)}>Cancelar</button>
            </div>
          </form>
        {:else if gestiona}
          <div class="fila">
            <button class="btn" type="button" onclick={() => empezar(x)}>Decidir</button>
            <button class="btn sutil" type="button" onclick={() => void quitar(x)}>Quitar</button>
          </div>
        {/if}
      </article>
    {:else}
      {#if !f}<p class="muted">Todavía no se ha comparado.</p>{/if}
    {/each}
  {/snippet}
</Cargando>

<style>
  fieldset {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
    align-items: end;
    gap: 10px 14px;
    border: 0;
    margin: 0 0 18px;
    padding: 0;
    min-width: 0;
    max-width: 900px;
  }
  legend {
    font-weight: 600;
    margin-bottom: 8px;
  }
  label {
    display: grid;
    gap: 4px;
    font-size: 13px;
    color: var(--muted);
    min-width: 0;
  }
  input {
    width: 100%;
    min-width: 0;
  }
  article {
    border-top: 1px solid var(--border);
    padding: 12px 0;
    max-width: 820px;
  }
  .decidir {
    display: grid;
    gap: 10px;
    max-width: 480px;
  }
</style>
