<script lang="ts">
  import { api, type Esquema } from '#lib/api/client.ts';
  import SelectorRepuesto from '#lib/features/almacen/SelectorRepuesto.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import type { Ficha } from './vista.ts';

  /** Los datos de un maletín y lo que tiene que llevar. */
  let {
    maletin = null,
    alGuardar,
    alCancelar,
  }: { maletin?: Ficha | null; alGuardar: (id: number) => void; alCancelar: () => void } = $props();
  // El formulario se abre con lo que hay; si cambia mientras tanto, manda lo que se escribe.
  // svelte-ignore state_referenced_locally
  const m = maletin;
  let nombre = $state(m?.nombre ?? '');
  let donde = $state(m?.donde ?? '');
  let persona_id = $state<number | null>(m?.persona_id ?? null);
  let cada_meses = $state(m?.cada_meses ?? 6);
  let lineas = $state(
    m?.lineas.map((n) => ({
      ...{ repuesto_id: n.repuesto_id ?? 0, instrumento_id: n.instrumento_id, cantidad: n.cantidad as number | null },
      aparato: n.instrumento_id !== null,
    })) ?? [{ repuesto_id: 0, instrumento_id: null as number | null, cantidad: 1 as number | null, aparato: false }],
  );
  let articulos = $state.raw<Esquema<'Repuesto'>[]>([]);
  void api('GET', '/api/almacen/repuestos')
    .then((l) => (articulos = l))
    .catch(() => undefined);
  const aparatos = api('GET', '/api/instrumentos').catch(() => []);
  const personas = api('GET', '/api/entregas')
    .then((l) => l.filter((p) => p.sigue || p.id === m?.persona_id))
    .catch(() => []);
  const form = new EstadoForm();
  const otra = (aparato: boolean) => lineas.push({ repuesto_id: 0, instrumento_id: null, cantidad: 1, aparato });

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const body = {
        ...{ nombre: nombre.trim(), donde: donde.trim(), persona_id, cada_meses },
        lineas: lineas
          .filter((n) => (n.aparato ? n.instrumento_id : n.repuesto_id))
          .map((n) =>
            n.aparato
              ? { instrumento_id: n.instrumento_id }
              : { repuesto_id: n.repuesto_id, cantidad: n.cantidad ?? 1 },
          ),
      };
      const id = m
        ? (await api('PUT', '/api/maletines/{id}', { params: { id: m.id }, body }), m.id)
        : (await api('POST', '/api/maletines', { body })).id;
      avisos.ok('Guardado');
      alGuardar(id);
    });
  }
</script>

<form class="formulario" onsubmit={guardar}>
  <label class="campo">
    Nombre <input required maxlength="120" placeholder="Maletín eléctrico 1" bind:value={nombre} />
  </label>
  <label class="campo">
    Dónde está <input maxlength="120" placeholder="Furgoneta, armario del taller…" bind:value={donde} />
  </label>
  <label class="campo">
    Quién lo lleva
    <select bind:value={persona_id}>
      <option value={null}>Nadie en concreto</option>
      {#await personas then ps}{#each ps as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}{/await}
    </select>
  </label>
  <label class="campo">
    Cada cuántos meses se cuenta lo que hay
    <input type="number" required min="1" max="60" bind:value={cada_meses} />
  </label>
  <fieldset>
    <legend>Qué tiene que llevar</legend>
    {#each lineas as n, i (n)}
      <div class="linea">
        {#if n.aparato}
          <select required aria-label="Aparato de medida" bind:value={n.instrumento_id}>
            <option value={null}>Un aparato de medida…</option>
            {#await aparatos then as}
              {#each as as a (a.id)}<option value={a.id}>{a.codigo} · {a.nombre}</option>{/each}
            {/await}
          </select>
        {:else}
          <SelectorRepuesto
            bind:lista={articulos}
            quitar={lineas.map((x) => x.repuesto_id)}
            vacio="Una herramienta o material…"
            bind:valor={n.repuesto_id}
          />
          <input
            type="number"
            aria-label="Cuántos"
            required
            min="0.001"
            step="any"
            max="10000"
            bind:value={n.cantidad}
          />
        {/if}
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
    <div class="fila">
      <button class="btn sutil" type="button" onclick={() => otra(false)}>
        <Icono nombre="plus" tamano={15} />Herramienta o material
      </button>
      <button class="btn sutil" type="button" onclick={() => otra(true)}>
        <Icono nombre="plus" tamano={15} />Aparato de medida
      </button>
    </div>
  </fieldset>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>Guardar</button>
    <button class="btn" type="button" onclick={alCancelar}>Cancelar</button>
  </div>
</form>

<style>
  form {
    max-width: 640px;
    margin: 12px 0 24px;
  }
  fieldset {
    display: grid;
    gap: 8px;
    border: 0;
    padding: 0;
    min-width: 0;
  }
  .linea {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .linea > :global(:first-child) {
    flex: 1 1 200px;
    min-width: 0;
    max-width: 100%;
  }
  .linea input {
    width: 80px;
  }
  .fila {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
</style>
