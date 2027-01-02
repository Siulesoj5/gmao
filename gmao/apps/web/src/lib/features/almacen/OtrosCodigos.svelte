<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { type Codigo, TIPOS } from './codigos.ts';

  /** El código de barras del envase, los del proveedor y los que tuvo antes: con cualquiera se encuentra el repuesto. */
  let { repuestoId, puedeCambiar }: { repuestoId: number; puedeCambiar: boolean } = $props();
  let version = $state(0);
  const codigos = $derived.by(() => {
    void version;
    return api('GET', '/api/almacen/repuestos/{id}/codigos', { params: { id: repuestoId } });
  });
  let editando = $state(false);
  let filas = $state<{ codigo: string; tipo: Codigo['tipo']; nota: string }[]>([]);
  const form = new EstadoForm();
  const otra = () => ({ codigo: '', tipo: 'barras' as const, nota: '' });
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const body = { codigos: $state.snapshot(filas).filter((f) => f.codigo.trim()) };
      await api('PUT', '/api/almacen/repuestos/{id}/codigos', { params: { id: repuestoId }, body });
      avisos.ok('Códigos guardados');
      editando = false;
      version++;
    });
  }
</script>

<Cargando promesa={codigos} callado>
  {#snippet children(lista)}
    <h2 class="doc-seccion">
      <Icono nombre="hash" tamano={17} />Otros códigos
      {#if puedeCambiar && !editando}
        <button
          class="btn sutil"
          type="button"
          onclick={() => {
            filas = lista.map(({ codigo, tipo, nota }) => ({ codigo, tipo, nota }));
            if (!filas.length) filas.push(otra());
            editando = true;
          }}
        >
          {lista.length ? 'Cambiar' : 'Añadir'}
        </button>
      {/if}
    </h2>
    {#if editando}
      <form onsubmit={guardar}>
        {#each filas as f, i (i)}
          <div class="linea">
            <input aria-label="Código {i + 1}" placeholder="Escríbelo o léelo" maxlength="80" bind:value={f.codigo} />
            <select aria-label="Qué código es {i + 1}" bind:value={f.tipo}>
              {#each Object.entries(TIPOS) as [k, v] (k)}<option value={k}>{v}</option>{/each}
            </select>
            <button class="btn sutil" type="button" aria-label="Quitar {f.codigo}" onclick={() => filas.splice(i, 1)}>
              <Icono nombre="x" tamano={15} />
            </button>
          </div>
        {/each}
        {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
        <div class="fila">
          <button class="btn primario" disabled={form.ocupado}>Guardar</button>
          <button class="btn" type="button" onclick={() => filas.push(otra())}>Otro más</button>
          <button class="btn sutil" type="button" onclick={() => (editando = false)}>Cancelar</button>
        </div>
      </form>
    {:else if lista.length}
      <ul>
        {#each lista as x (x.codigo)}<li><b>{x.codigo}</b> <span class="muted">{TIPOS[x.tipo]}</span></li>{/each}
      </ul>
    {:else}<p class="muted">Ninguno. Con el de barras del envase se encuentra al leerlo.</p>{/if}
  {/snippet}
</Cargando>

<style>
  form {
    display: grid;
    gap: 8px;
  }
  .linea {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }
  .linea input {
    flex: 1 1 130px;
    min-width: 0;
  }
  .linea select {
    flex: 0 1 150px;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    padding: 4px 0;
    overflow-wrap: anywhere;
  }
</style>
