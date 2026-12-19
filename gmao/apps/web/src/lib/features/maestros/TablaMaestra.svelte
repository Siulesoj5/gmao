<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  type Lista = 'especialidades' | 'familias' | 'magnitudes' | 'modos' | 'mecanismos' | 'causas' | 'deteccion';

  /**
   * Una tabla maestra sencilla (código, nombre y, en algunas, un dato más). El administrador añade códigos, cambia los
   * nombres y da de baja; un código que no se ha usado nunca se puede borrar. El código no cambia, porque lo guardan
   * las órdenes y las averías.
   */
  let { lista, editable, titulo = true }: { lista: Lista; editable: boolean; titulo?: boolean } = $props();
  let version = $state(0);
  const datos = $derived.by(() => {
    void version;
    return api('GET', '/api/maestros/{lista}', { params: { lista } });
  });
  let verBajas = $state(false);
  let editando = $state<string | null>(null);
  let nombre = $state('');
  let detalle = $state('');
  let nuevoCodigo = $state('');
  let nuevoNombre = $state('');
  let nuevoDetalle = $state('');
  const form = new EstadoForm();

  async function guardar(codigo: string, activo: boolean, n = nombre, d = detalle) {
    try {
      await api('PUT', '/api/maestros/{lista}/{codigo}', {
        params: { lista, codigo },
        body: { nombre: n.trim(), ...(d ? { detalle: d.trim() } : {}), activo },
      });
      avisos.ok('Guardado');
      editando = null;
      version++;
    } catch (e) {
      avisos.error(e instanceof Error ? e.message : 'No se ha podido guardar');
    }
  }

  async function borrar(codigo: string) {
    try {
      await api('DELETE', '/api/maestros/{lista}/{codigo}', { params: { lista, codigo } });
      avisos.ok('Borrado');
      version++;
    } catch (e) {
      avisos.error(e instanceof Error ? e.message : 'No se ha podido borrar');
    }
  }

  function anadir(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/maestros/{lista}', {
        params: { lista },
        body: {
          codigo: nuevoCodigo.trim(),
          nombre: nuevoNombre.trim(),
          ...(nuevoDetalle ? { detalle: nuevoDetalle.trim() } : {}),
        },
      });
      avisos.ok('Añadido');
      nuevoCodigo = nuevoNombre = nuevoDetalle = '';
      version++;
    });
  }
</script>

<Cargando promesa={datos}>
  {#snippet children(d)}
    {@const filas = d.filas.filter((f) => verBajas || f.activo)}
    <div class="fila cabeza">
      {#if titulo}<h2>{d.nombre}</h2>{/if}
      {#if d.filas.some((f) => !f.activo)}
        <label class="fila muted">
          <input type="checkbox" bind:checked={verBajas} /> Ver también las dadas de baja
        </label>
      {/if}
    </div>
    <table>
      <thead>
        <tr>
          <th>Código</th><th>Nombre</th>{#if d.detalle}<th>{d.detalle}</th>{/if}<th class="num">Usos</th>
          {#if editable}<th></th>{/if}
        </tr>
      </thead>
      <tbody>
        {#each filas as f (f.codigo)}
          <tr class:inactiva={!f.activo}>
            <td><strong>{f.codigo}</strong></td>
            {#if editando === f.codigo}
              <td><input aria-label="Nombre" bind:value={nombre} /></td>
              {#if d.detalle}<td><input aria-label={d.detalle} bind:value={detalle} /></td>{/if}
              <td class="num">{f.usos}</td>
              <td class="fila">
                <button class="btn" type="button" onclick={() => guardar(f.codigo, Boolean(f.activo))}>Guardar</button>
                <button class="btn sutil" type="button" onclick={() => (editando = null)}>Cancelar</button>
              </td>
            {:else}
              <td>
                {f.nombre}{#if !f.activo}<span class="muted"> · de baja</span>{/if}
              </td>
              {#if d.detalle}<td>{f.detalle}</td>{/if}
              <td class="num">{f.usos}</td>
              {#if editable}
                <td class="fila">
                  <button
                    class="btn"
                    type="button"
                    onclick={() => {
                      editando = f.codigo;
                      nombre = f.nombre;
                      detalle = f.detalle ?? '';
                    }}
                  >
                    Cambiar
                  </button>
                  <button
                    class="btn sutil"
                    type="button"
                    onclick={() => guardar(f.codigo, !f.activo, f.nombre, f.detalle ?? '')}
                  >
                    {f.activo ? 'Dar de baja' : 'Recuperar'}
                  </button>
                  {#if f.usos === 0}
                    <button class="btn sutil" type="button" onclick={() => borrar(f.codigo)}>Borrar</button>
                  {/if}
                </td>
              {/if}
            {/if}
          </tr>
        {/each}
      </tbody>
    </table>
    {#if editable}
      <form class="fila nuevo" onsubmit={anadir}>
        <label class="campo"><span>Código</span><input required maxlength="20" bind:value={nuevoCodigo} /></label>
        <label class="campo ancho">
          <span>Nombre</span><input required maxlength="120" bind:value={nuevoNombre} />
        </label>
        {#if d.detalle}
          <label class="campo">
            <span>{d.detalle}</span><input required maxlength="60" bind:value={nuevoDetalle} />
          </label>
        {/if}
        <button class="btn primario" disabled={form.ocupado}>Añadir</button>
      </form>
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    {/if}
  {/snippet}
</Cargando>

<style>
  .nuevo {
    margin-top: 12px;
    align-items: end;
  }
  .ancho {
    flex: 1 1 240px;
  }
  td input {
    width: 100%;
  }
</style>
