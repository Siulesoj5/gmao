<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  type Ubicacion = Awaited<ReturnType<typeof cargar>>[number];
  const cargar = () => api('GET', '/api/ubicaciones');

  /**
   * Las ubicaciones en árbol (nave → zona → puesto). Las máquinas las eligen de un desplegable, así que aquí se crean
   * una sola vez y con un nombre que no se repite en el mismo sitio.
   */
  let version = $state(0);
  const ubicaciones = $derived.by(() => {
    void version;
    return cargar();
  });
  let editando = $state<number | null>(null);
  let nombre = $state('');
  let padre_id = $state(0);
  let descripcion = $state('');
  let nuevoNombre = $state('');
  let nuevoPadre = $state(0);
  const form = new EstadoForm();

  const nivel = (u: Ubicacion) => u.ruta.split(' › ').length - 1;

  async function guardar(u: Ubicacion, cambios: Partial<{ activo: boolean }> = {}) {
    const esta = editando === u.id;
    try {
      await api('PUT', '/api/ubicaciones/{id}', {
        params: { id: u.id },
        body: {
          nombre: esta ? nombre.trim() : u.nombre,
          padre_id: esta ? padre_id || null : u.padre_id,
          descripcion: esta ? descripcion : u.descripcion,
          activo: cambios.activo ?? Boolean(u.activo),
        },
      });
      avisos.ok('Guardado');
      editando = null;
      version++;
    } catch (e) {
      avisos.error(e instanceof Error ? e.message : 'No se ha podido guardar');
    }
  }

  async function borrar(u: Ubicacion) {
    try {
      await api('DELETE', '/api/ubicaciones/{id}', { params: { id: u.id } });
      avisos.ok('Borrada');
      version++;
    } catch (e) {
      avisos.error(e instanceof Error ? e.message : 'No se ha podido borrar');
    }
  }

  function anadir(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/ubicaciones', {
        body: { nombre: nuevoNombre.trim(), padre_id: nuevoPadre || null },
      });
      avisos.ok('Ubicación añadida');
      nuevoNombre = '';
      version++;
    });
  }

  const empezar = (u: Ubicacion) => {
    editando = u.id;
    nombre = u.nombre;
    padre_id = u.padre_id ?? 0;
    descripcion = u.descripcion;
  };
</script>

<Cargando promesa={ubicaciones}>
  {#snippet children(lista)}
    <p class="muted">
      Escribe cada sitio una sola vez. El programa no deja crear dos con el mismo nombre en el mismo sitio, aunque
      cambien las mayúsculas, las tildes o los espacios.
    </p>
    <table>
      <thead><tr><th>Ubicación</th><th>Descripción</th><th class="num">Máquinas</th><th></th></tr></thead>
      <tbody>
        {#each lista as u (u.id)}
          <tr class:inactiva={!u.activo}>
            {#if editando === u.id}
              <td>
                <div class="fila">
                  <input aria-label="Nombre" bind:value={nombre} />
                  <select aria-label="Dentro de" bind:value={padre_id}>
                    <option value={0}>(en lo más alto)</option>
                    {#each lista.filter((x) => x.id !== u.id) as p (p.id)}<option value={p.id}>{p.ruta}</option>{/each}
                  </select>
                </div>
              </td>
              <td><input aria-label="Descripción" bind:value={descripcion} /></td>
              <td class="num">{u.activos}</td>
              <td class="fila">
                <button class="btn" type="button" onclick={() => guardar(u)}>Guardar</button>
                <button class="btn sutil" type="button" onclick={() => (editando = null)}>Cancelar</button>
              </td>
            {:else}
              <td style:padding-left="{nivel(u) * 20}px">
                {nivel(u) ? '└ ' : ''}{u.nombre}{#if !u.activo}<span class="muted"> · de baja</span>{/if}
              </td>
              <td class="muted">{u.descripcion}</td>
              <td class="num">{u.activos}</td>
              <td class="fila">
                <button class="btn" type="button" onclick={() => empezar(u)}>Cambiar</button>
                <button class="btn sutil" type="button" onclick={() => guardar(u, { activo: !u.activo })}>
                  {u.activo ? 'Dar de baja' : 'Recuperar'}
                </button>
                {#if u.activos === 0}
                  <button class="btn sutil" type="button" onclick={() => borrar(u)}>Borrar</button>
                {/if}
              </td>
            {/if}
          </tr>
        {:else}
          <tr><td colspan="4" class="muted">Todavía no hay ubicaciones.</td></tr>
        {/each}
      </tbody>
    </table>
    <form class="fila nueva" onsubmit={anadir}>
      <label class="campo">
        <span>Nueva ubicación</span><input required maxlength="80" bind:value={nuevoNombre} />
      </label>
      <label class="campo">
        <span>Dentro de</span>
        <select bind:value={nuevoPadre}>
          <option value={0}>(en lo más alto)</option>
          {#each lista.filter((x) => x.activo) as p (p.id)}<option value={p.id}>{p.ruta}</option>{/each}
        </select>
      </label>
      <button class="btn primario" disabled={form.ocupado}>Añadir</button>
    </form>
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  {/snippet}
</Cargando>

<style>
  .nueva {
    margin-top: 12px;
    align-items: end;
  }
  td input {
    width: 100%;
  }
</style>
