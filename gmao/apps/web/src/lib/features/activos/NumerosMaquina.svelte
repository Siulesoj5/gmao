<script lang="ts">
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Los números que la máquina tiene en otros sitios. El buscador la encuentra por ellos. */
  type Numero = Respuesta<'/api/activos/{id}/externos'>[number];
  let { activo, puedeEditar }: { activo: number; puedeEditar: boolean } = $props();
  const TIPOS: Record<Numero['tipo'], string> = {
    erp: 'Programa de la empresa',
    inventario: 'Inventario',
    etiqueta: 'Etiqueta antigua',
    fabricante: 'Fabricante',
    otro: 'Otro',
  };
  let version = $state(0);
  let anadiendo = $state(false);
  let tipo = $state<Numero['tipo']>('inventario');
  let origen = $state('');
  let valor = $state('');
  const form = new EstadoForm();
  const params = $derived({ id: activo });
  const datos = $derived((void version, api('GET', '/api/activos/{id}/externos', { params })));
  const anadir = () =>
    form.run(async () => {
      await api('POST', '/api/activos/{id}/externos', { params, body: { tipo, origen, valor } });
      avisos.ok('Apuntado');
      [anadiendo, origen, valor] = [false, '', ''];
      version++;
    });
  const quitar = (x: Numero) =>
    form.run(async () => {
      await api('DELETE', '/api/activos/{id}/externos/{externo}', { params: { id: activo, externo: x.id } });
      const body = { tipo: x.tipo, origen: x.origen, valor: x.valor };
      avisos.hecho(
        'Quitado',
        () => api('POST', '/api/activos/{id}/externos', { params: { id: activo }, body }),
        () => version++,
      );
      version++;
    });
</script>

<section>
  <h2>Sus números en otros sitios</h2>
  <Cargando promesa={datos}>
    {#snippet children(lista)}
      {#if lista.length}
        <ul>
          {#each lista as x (x.id)}
            <li>
              <span>
                <strong>{x.valor}</strong>
                <span class="muted">{TIPOS[x.tipo]}{x.origen ? ` · ${x.origen}` : ''}</span>
              </span>
              {#if puedeEditar}
                <button
                  class="btn sutil"
                  type="button"
                  disabled={form.ocupado}
                  aria-label="Quitar {x.valor}"
                  onclick={() => quitar(x)}
                >
                  Quitar
                </button>
              {/if}
            </li>
          {/each}
        </ul>
      {:else}<p class="muted">Ninguno. Si los apuntas, el buscador la encuentra por ellos.</p>{/if}
    {/snippet}
  </Cargando>
  {#if anadiendo}
    <form
      onsubmit={(e) => {
        e.preventDefault();
        void anadir();
      }}
    >
      <label>
        De qué es
        <select bind:value={tipo}>
          {#each Object.entries(TIPOS) as [v, n] (v)}<option value={v}>{n}</option>{/each}
        </select>
      </label>
      <label>De dónde (opcional) <input maxlength="60" placeholder="SAP, contabilidad" bind:value={origen} /></label>
      <label>Número <input required maxlength="60" bind:value={valor} /></label>
      <div class="fila">
        <button class="btn primario" disabled={form.ocupado}>Guardar</button>
        <button class="btn sutil" type="button" onclick={() => (anadiendo = false)}>Cancelar</button>
      </div>
    </form>
  {:else if puedeEditar}
    <button class="btn" type="button" onclick={() => (anadiendo = true)}>Añadir</button>
  {/if}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
</section>

<style>
  section {
    margin-top: 32px;
  }
  ul {
    max-width: 760px;
    margin: 0 0 12px;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 8px 0;
    border-bottom: 1px solid var(--border);
  }
  form {
    display: grid;
    gap: 12px;
    max-width: 560px;
  }
  label {
    display: grid;
    gap: 4px;
  }
</style>
