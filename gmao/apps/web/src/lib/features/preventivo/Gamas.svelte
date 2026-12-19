<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Gamas de mantenimiento: el procedimiento de un trabajo, con su checklist (comprobaciones y medidas con límites),
   * las horas previstas y los repuestos que lleva. Un plan preventivo apunta a una gama, y cada orden que genera copia
   * sus tareas y reserva sus repuestos en el almacén.
   */
  let { gestiona }: { gestiona: boolean } = $props();
  let version = $state(0);
  const gamas = $derived.by(() => {
    void version;
    return api('GET', '/api/gamas');
  });
  const repuestos = $derived(gestiona ? api('GET', '/api/almacen/repuestos').catch(() => []) : Promise.resolve([]));
  const especialidades = api('GET', '/api/maestros/{lista}', { params: { lista: 'especialidades' } })
    .then((m) => m.filas.filter((f) => f.activo))
    .catch(() => []);

  type Tarea = {
    texto: string;
    tipo: 'check' | 'medida';
    unidad: string;
    minimo: number | null;
    maximo: number | null;
  };
  type Linea = { repuesto_id: number; cantidad: number };
  let editando = $state<number | 'nueva' | null>(null);
  let codigo = $state('');
  let nombre = $state('');
  let descripcion = $state('');
  let horas = $state<number | null>(null);
  let especialidad = $state('');
  let activo = $state(true);
  let tareas = $state<Tarea[]>([]);
  let lineas = $state<Linea[]>([]);
  const form = new EstadoForm();

  const vacia = (): Tarea => ({ texto: '', tipo: 'check', unidad: '', minimo: null, maximo: null });

  async function abrir(id: number | 'nueva') {
    form.error = '';
    if (id === 'nueva') {
      [codigo, nombre, descripcion, horas, especialidad, activo] = ['', '', '', null, '', true];
      tareas = [vacia()];
      lineas = [];
    } else {
      const g = await api('GET', '/api/gamas/{id}', { params: { id } });
      [codigo, nombre, descripcion, horas, especialidad, activo] = [
        g.codigo,
        g.nombre,
        g.descripcion,
        g.horas_estimadas,
        g.especialidad,
        Boolean(g.activo),
      ];
      tareas = g.tareas.map((t) => ({ ...t }));
      lineas = g.repuestos.map((r) => ({ repuesto_id: r.repuesto_id, cantidad: r.cantidad }));
    }
    editando = id;
  }

  function mover(i: number, d: -1 | 1) {
    const j = i + d;
    if (j < 0 || j >= tareas.length) return;
    [tareas[i], tareas[j]] = [tareas[j]!, tareas[i]!];
  }

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const body = {
        codigo: codigo.trim(),
        nombre: nombre.trim(),
        descripcion,
        horas_estimadas: horas,
        especialidad,
        activo,
        tareas: tareas.filter((t) => t.texto.trim()),
        repuestos: lineas.filter((l) => l.repuesto_id),
      };
      if (editando === 'nueva') await api('POST', '/api/gamas', { body });
      else if (editando !== null) await api('PUT', '/api/gamas/{id}', { params: { id: editando }, body });
      avisos.ok('Gama guardada');
      editando = null;
      version++;
    });
  }
</script>

{#if gestiona && editando === null}
  <p><button class="btn primario" type="button" onclick={() => abrir('nueva')}>Nueva gama</button></p>
{/if}

{#if editando !== null}
  <form class="formulario gama" onsubmit={guardar}>
    <h2>{editando === 'nueva' ? 'Nueva gama' : `Gama ${codigo}`}</h2>
    <div class="rejilla">
      <label class="campo"><span>Código</span><input required maxlength="20" bind:value={codigo} /></label>
      <label class="campo"><span>Nombre</span><input required maxlength="160" bind:value={nombre} /></label>
      <label class="campo">
        <span>Horas previstas</span><input type="number" min="0" step="0.25" bind:value={horas} />
      </label>
      {#await especialidades then lista}
        <label class="campo">
          <span>Especialidad</span>
          <select bind:value={especialidad}>
            <option value="">Cualquiera</option>
            {#each lista as e (e.codigo)}<option value={e.codigo}>{e.nombre}</option>{/each}
          </select>
        </label>
      {/await}
    </div>
    <label class="campo">
      <span>Descripción e instrucciones generales</span><textarea bind:value={descripcion}></textarea>
    </label>

    <h3>Checklist</h3>
    <ol class="tareas">
      {#each tareas as t, i (i)}
        <li class="fila">
          <input class="texto" placeholder="Qué hay que hacer o comprobar" maxlength="300" bind:value={t.texto} />
          <select bind:value={t.tipo} aria-label="Tipo de tarea">
            <option value="check">Comprobar</option>
            <option value="medida">Medir</option>
          </select>
          {#if t.tipo === 'medida'}
            <input class="corto" placeholder="Unidad" maxlength="20" bind:value={t.unidad} />
            <input class="corto" type="number" step="any" placeholder="Mín." bind:value={t.minimo} />
            <input class="corto" type="number" step="any" placeholder="Máx." bind:value={t.maximo} />
          {/if}
          <button class="btn sutil" type="button" aria-label="Subir" onclick={() => mover(i, -1)}>↑</button>
          <button class="btn sutil" type="button" aria-label="Bajar" onclick={() => mover(i, 1)}>↓</button>
          <button class="btn sutil" type="button" onclick={() => tareas.splice(i, 1)}>Quitar</button>
        </li>
      {/each}
    </ol>
    <div><button class="btn" type="button" onclick={() => tareas.push(vacia())}>Añadir tarea</button></div>

    <h3>Repuestos que lleva</h3>
    {#await repuestos then lista}
      {#each lineas as l, i (i)}
        <div class="fila">
          <select bind:value={l.repuesto_id} aria-label="Repuesto">
            <option value={0}>Elige…</option>
            {#each lista.filter((r) => r.activo) as r (r.id)}<option value={r.id}>
                {r.codigo} · {r.descripcion}
              </option>{/each}
          </select>
          <input class="corto" type="number" min="0.001" step="any" aria-label="Cantidad" bind:value={l.cantidad} />
          <button class="btn sutil" type="button" onclick={() => lineas.splice(i, 1)}>Quitar</button>
        </div>
      {/each}
      <div>
        <button class="btn" type="button" onclick={() => lineas.push({ repuesto_id: 0, cantidad: 1 })}>
          Añadir repuesto
        </button>
      </div>
    {/await}
    {#if editando !== 'nueva'}
      <label class="fila"><input type="checkbox" bind:checked={activo} /> En uso</label>
    {/if}
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <div class="fila">
      <button class="btn primario" disabled={form.ocupado}>Guardar gama</button>
      <button class="btn sutil" type="button" onclick={() => (editando = null)}>Cancelar</button>
    </div>
  </form>
{/if}

<Cargando promesa={gamas}>
  {#snippet children(lista)}
    <table>
      <thead>
        <tr>
          <th>Código</th><th>Gama</th><th class="num">Horas</th><th class="num">Tareas</th><th class="num">
            Repuestos
          </th><th class="num">Planes</th><th></th>
        </tr>
      </thead>
      <tbody>
        {#each lista as g (g.id)}
          <tr class:inactiva={!g.activo}>
            <td>{g.codigo}</td>
            <td>{g.nombre}</td>
            <td class="num">{numero(g.horas_estimadas)}</td>
            <td class="num">{g.tareas}</td>
            <td class="num">{g.repuestos}</td>
            <td class="num">{g.planes}</td>
            <td>
              {#if gestiona}<button class="btn sutil" type="button" onclick={() => abrir(g.id)}>Editar</button>{/if}
            </td>
          </tr>
        {:else}
          <tr>
            <td colspan="7" class="muted">No hay gamas todavía. Una gama es el «cómo se hace» de un preventivo.</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/snippet}
</Cargando>

<style>
  .gama {
    display: grid;
    gap: 12px;
    margin-bottom: 24px;
  }
  h2,
  h3 {
    margin: 8px 0 0;
  }
  .tareas {
    display: grid;
    gap: 6px;
    padding-left: 20px;
    margin: 0;
  }
  .tareas li {
    flex-wrap: wrap;
  }
  .texto {
    flex: 1 1 260px;
  }
  .corto {
    width: 90px;
  }
</style>
