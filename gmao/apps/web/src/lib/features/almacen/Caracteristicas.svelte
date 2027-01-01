<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { valorTecnico } from '#lib/features/activos/tecnica.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Las medidas y demás características que se piden a la familia de este repuesto. */
  type Datos = Respuesta<'/api/almacen/repuestos/{id}/caracteristicas'>;
  let { id, gestiona }: { id: number; gestiona: boolean } = $props();
  const params = $derived({ id });
  let d = $state.raw<Datos | null>(null);
  let editando = $state(false);
  let valores = $state<Record<string, string | number | null>>({});
  const form = new EstadoForm();
  const leer = async () => {
    d = await api('GET', '/api/almacen/repuestos/{id}/caracteristicas', { params });
  };
  void form.run(leer);
  function editar() {
    valores = Object.fromEntries(d!.campos.map((x) => [x.clave, x.valor ?? '']));
    editando = true;
  }
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('PUT', '/api/almacen/repuestos/{id}/caracteristicas', {
        params,
        body: {
          familia: d!.familia,
          version: d!.version,
          valores: d!.campos.map(({ clave }) => ({ clave, valor: String(valores[clave] ?? '').trim() || null })),
        },
      });
      avisos.ok('Características guardadas');
      await leer();
      editando = false;
    });
  }
</script>

{#if d && (d.campos.length || d.anteriores.length)}
  <h2 class="doc-seccion"><Icono nombre="gauge" tamano={17} />Características</h2>
  {#if editando}
    <form onsubmit={guardar}>
      {#each d.campos as x (x.clave)}
        <label for="c-{x.clave}">{x.nombre}{x.unidad ? ` (${x.unidad})` : ''}{x.obligatorio ? ' *' : ''}</label>
        {#if x.tipo === 'numero'}
          <input
            id="c-{x.clave}"
            type="number"
            min={x.minimo}
            max={x.maximo}
            step={10 ** -x.decimales}
            bind:value={valores[x.clave]}
          />
        {:else if x.tipo === 'fecha'}
          <CampoFecha bind:value={() => String(valores[x.clave] ?? ''), (v) => (valores[x.clave] = v)} />
        {:else if x.tipo === 'texto'}<input id="c-{x.clave}" maxlength="200" bind:value={valores[x.clave]} />
        {:else}
          <select id="c-{x.clave}" bind:value={valores[x.clave]}>
            <option value="">Sin poner</option>
            {#if x.tipo === 'si_no'}<option value="1">Sí</option><option value="0">No</option>
            {:else}{#each x.opciones as o (o)}<option value={o}>{o}</option>{/each}{/if}
          </select>
        {/if}
      {/each}
      <div class="fila">
        <button class="btn primario" disabled={form.ocupado}>Guardar</button>
        <button class="btn sutil" type="button" onclick={() => (editando = false)}>Cancelar</button>
      </div>
    </form>
  {:else}
    <dl>
      {#each d.campos as x (x.clave)}
        <div>
          <dt>{x.nombre}</dt>
          <dd class:muted={x.valor === null}>
            {x.valor !== null ? valorTecnico(x, x.valor) : x.obligatorio ? 'Falta' : 'Sin poner'}
          </dd>
        </div>
      {/each}
    </dl>
    {#if d.anteriores.length}
      <details>
        <summary>Datos que ya no se piden ({d.anteriores.length})</summary>
        <ul>
          {#each d.anteriores as x (x.nombre + x.tipo + x.unidad)}<li>{x.nombre}: {valorTecnico(x, x.valor)}</li>{/each}
        </ul>
      </details>
    {/if}
    <p class="fila">
      {#if gestiona && d.campos.length}<button class="btn" type="button" onclick={editar}>Cambiar</button>{/if}
      {#if d.familia}
        <a href="{resolve('/almacen/familias')}?familia={d.familia}">Comparar con los de su familia</a>
      {/if}
    </p>
  {/if}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
{/if}

<style>
  form {
    display: grid;
    gap: 4px;
  }
  form label {
    margin-top: 8px;
    font-size: 13px;
    color: var(--muted);
  }
  dl {
    margin: 0;
  }
  dl div {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    padding: 6px 0;
    border-bottom: 1px solid var(--border);
  }
  dt {
    color: var(--muted);
  }
  dd {
    margin: 0;
    text-align: right;
  }
  .fila {
    margin-top: 12px;
  }
</style>
