<script lang="ts">
  import { api, type Esquema } from '#lib/api/client.ts';
  import SelectorRepuesto from '#lib/features/almacen/SelectorRepuesto.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import SelectorMaestro from '#lib/features/maestros/SelectorMaestro.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import type { Dotacion, Persona } from './vista.ts';

  /** Lo que tiene que tener quien hace cada trabajo, y quién lo hace. */
  let { personas, alCambiar }: { personas: readonly Persona[]; alCambiar: () => unknown } = $props();
  interface Linea {
    epi: string;
    repuesto_id: number;
    cantidad: number | null;
  }
  let lista = $state.raw<Dotacion[]>([]);
  let articulos = $state.raw<Esquema<'Repuesto'>[]>([]);
  let abierta = $state<number | 'nueva' | null>(null);
  let nombre = $state('');
  let motivo = $state('');
  let lineas = $state<Linea[]>([]);
  let quienes = $state<number[]>([]);
  const form = new EstadoForm();
  const leer = async () => {
    lista = await api('GET', '/api/entregas/dotaciones');
  };
  $effect(() => void leer());
  void api('GET', '/api/almacen/repuestos')
    .then((l) => (articulos = l.filter((r) => r.clase === 'herramienta' || r.clase === 'epi')))
    .catch(() => undefined);
  const nombreDe = (id: number) => personas.find((p) => p.id === id)?.nombre;

  function abrir(d: Dotacion | null) {
    abierta = d?.id ?? 'nueva';
    [nombre, motivo] = [d?.nombre ?? '', d?.motivo ?? ''];
    lineas = d?.lineas.map((n) => ({ epi: n.epi ?? '', repuesto_id: n.repuesto_id ?? 0, cantidad: n.cantidad })) ?? [
      { epi: '', repuesto_id: 0, cantidad: 1 },
    ];
    quienes = [...(d?.personas ?? [])];
    form.error = '';
  }
  const hacer = (que: () => Promise<unknown>, dicho: string) =>
    form.run(async () => {
      await que();
      avisos.ok(dicho);
      abierta = null;
      await leer();
      await alCambiar();
    });
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    const body = {
      ...{ nombre: nombre.trim(), motivo: motivo.trim(), personas: quienes },
      lineas: lineas
        .filter((n) => n.epi || n.repuesto_id)
        .map((n) => ({
          ...(n.epi ? { epi: n.epi } : { repuesto_id: n.repuesto_id }),
          cantidad: n.cantidad ?? 1,
        })),
    };
    const id = abierta;
    void hacer(
      () =>
        typeof id === 'number'
          ? api('PUT', '/api/entregas/dotaciones/{id}', { params: { id }, body })
          : api('POST', '/api/entregas/dotaciones', { body }),
      'Guardado',
    );
  }
</script>

<p class="muted">
  Lo que tiene que tener quien suelda, quien trabaja con electricidad… Con esto se ve a quién le falta algo. Sale de
  vuestra evaluación de riesgos: aquí no se decide, solo se apunta.
</p>
{#each lista as d (d.id)}
  <article>
    <strong>{d.nombre}</strong>
    <div>{d.lineas.map((n) => (n.cantidad === 1 ? n.nombre : `${n.nombre} (${numero(n.cantidad)})`)).join(', ')}</div>
    <div class="muted">
      {d.personas.map(nombreDe).filter(Boolean).join(', ') || 'Nadie todavía'}. Sale de: {d.motivo}
    </div>
    <div class="fila">
      <button class="btn" type="button" aria-label="Cambiar {d.nombre}" onclick={() => abrir(d)}>Cambiar</button>
      <button
        class="btn sutil"
        type="button"
        disabled={form.ocupado}
        aria-label="Quitar {d.nombre}"
        onclick={() =>
          void hacer(() => api('DELETE', '/api/entregas/dotaciones/{id}', { params: { id: d.id } }), 'Quitado')}
      >
        Quitar
      </button>
    </div>
  </article>
{:else}
  <p class="muted">No hay ninguna.</p>
{/each}

{#if abierta === null}
  <div><button class="btn" type="button" onclick={() => abrir(null)}>Añadir una</button></div>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
{:else}
  <form class="formulario" onsubmit={guardar}>
    <label class="campo">
      Para quién <input required maxlength="120" placeholder="Quien suelda" bind:value={nombre} />
    </label>
    <label class="campo">
      De dónde sale
      <input
        required
        maxlength="300"
        placeholder="Evaluación de riesgos de 2026, puesto de soldadura"
        bind:value={motivo}
      />
    </label>
    <fieldset>
      <legend>Qué tiene que tener</legend>
      {#each lineas as n, i (n)}
        <div class="linea">
          {#if !n.repuesto_id}
            <SelectorMaestro lista="epis" vacio="Un EPI…" etiqueta="EPI" bind:valor={n.epi} />
          {/if}
          {#if !n.epi}
            <SelectorRepuesto lista={articulos} vacio="o una herramienta…" bind:valor={n.repuesto_id} />
          {/if}
          <input
            type="number"
            aria-label="Cuántos"
            required
            min="0.001"
            step="any"
            max="1000"
            bind:value={n.cantidad}
          />
          <button
            class="btn sutil"
            type="button"
            aria-label="Quitar esta cosa"
            onclick={() => (lineas = lineas.filter((_, j) => j !== i))}
          >
            <Icono nombre="x" tamano={15} />
          </button>
        </div>
      {/each}
      <div>
        <button class="btn sutil" type="button" onclick={() => lineas.push({ epi: '', repuesto_id: 0, cantidad: 1 })}>
          <Icono nombre="plus" tamano={15} />Otra cosa
        </button>
      </div>
    </fieldset>
    <fieldset>
      <legend>Quién</legend>
      <div class="personas">
        {#each personas.filter((p) => p.sigue || quienes.includes(p.id)) as p (p.id)}
          <label class="opcion"><input type="checkbox" value={p.id} bind:group={quienes} />{p.nombre}</label>
        {/each}
      </div>
    </fieldset>
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <div class="fila">
      <button class="btn primario" disabled={form.ocupado}>Guardar</button>
      <button class="btn" type="button" onclick={() => (abierta = null)}>Cancelar</button>
    </div>
  </form>
{/if}

<style>
  article {
    display: grid;
    gap: 6px;
    padding: 12px 0;
    border-bottom: 1px solid var(--border);
    max-width: 820px;
  }
  form {
    max-width: 640px;
    margin-top: 16px;
  }
  fieldset {
    display: grid;
    gap: 8px;
    border: 0;
    padding: 0;
  }
  .linea {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .linea input {
    width: 80px;
  }
  .personas,
  .fila {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 16px;
  }
  .opcion {
    display: inline-flex;
    gap: 6px;
    align-items: center;
  }
</style>
