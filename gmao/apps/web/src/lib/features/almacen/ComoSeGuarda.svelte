<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import Condiciones from './Condiciones.svelte';
  import { type Guardado, type Peligro, PELIGROS, temperaturas } from './sitio.ts';

  /** Cómo hay que guardar un repuesto y cuánto cabe en cada almacén. */
  let { id, unidad, gestiona }: { id: number; unidad: string; gestiona: boolean } = $props();
  const params = $derived({ id });
  let d = $state.raw<Guardado | null>(null);
  let editando = $state(false);
  let temp_min = $state<number | null>(null);
  let temp_max = $state<number | null>(null);
  let peligros = $state<Peligro[]>([]);
  let nota = $state('');
  let cabe = $state<Record<number, number | null>>({});
  const form = new EstadoForm();
  const leer = async () => {
    d = await api('GET', '/api/almacen/repuestos/{id}/guardado', { params });
  };
  void form.run(leer);
  function editar(x: Guardado) {
    ({ temp_min, temp_max, nota } = x);
    peligros = [...x.peligros];
    cabe = Object.fromEntries(x.sitios.map((s) => [s.almacen_id, s.cabe]));
    editando = true;
  }
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const sitios = Object.entries(cabe).map(([a, n]) => ({ almacen_id: Number(a), cabe: n ?? null }));
      const body = { temp_min: temp_min ?? null, temp_max: temp_max ?? null, peligros, nota: nota.trim(), sitios };
      await api('PUT', '/api/almacen/repuestos/{id}/guardado', { params, body });
      avisos.ok('Guardado');
      await leer();
      editando = false;
    });
  }
  const dicho = (x: Guardado) => [
    temperaturas(x.temp_min, x.temp_max),
    x.peligros.map((p) => PELIGROS[p]).join(', '),
    x.nota,
    ...x.sitios.filter((s) => s.cabe !== null).map((s) => `En ${s.almacen} caben ${numero(s.cabe!)} ${unidad}`),
  ];
</script>

{#if d}
  {@const lineas = dicho(d).filter(Boolean)}
  {#if lineas.length || gestiona}
    <h2 class="doc-seccion">
      <Icono nombre="package" tamano={17} />Cómo se guarda
      {#if gestiona && !editando}
        <button class="btn sutil peq" type="button" onclick={() => editar(d!)}>Cambiar</button>
      {/if}
    </h2>
    {#if editando}
      <form onsubmit={guardar}>
        <Condiciones bind:temp_min bind:temp_max bind:peligros titulo="Qué peligros tiene" />
        <label class="largo">
          Nota <input maxlength="500" placeholder="Tumbado, lejos del sol" bind:value={nota} />
        </label>
        {#each d.sitios as s (s.almacen_id)}
          <label class="largo">
            Cuánto cabe en {s.almacen} ({unidad})
            <input type="number" min="0.001" max="1000000" step="any" bind:value={cabe[s.almacen_id]} />
          </label>
        {/each}
        <div class="fila">
          <button class="btn primario" disabled={form.ocupado}>Guardar</button>
          <button class="btn sutil" type="button" onclick={() => (editando = false)}>Cancelar</button>
        </div>
      </form>
    {:else}
      <ul>
        {#each lineas as l (l)}<li>{l}</li>{:else}<li class="muted">Sin nada especial.</li>{/each}
        {#each d.sitios.filter((s) => s.pega) as s (s.almacen_id)}
          <li class="mal">Lo que hay en {s.almacen} no está en su sitio: {s.pega}.</li>
        {/each}
      </ul>
    {/if}
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  {/if}
{/if}

<style>
  form,
  .largo {
    display: grid;
    gap: 4px;
  }
  form {
    gap: 12px;
  }
  ul {
    display: grid;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .mal {
    color: var(--warn);
  }
</style>
