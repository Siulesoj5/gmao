<script lang="ts">
  import { api, type Esquema } from '#lib/api/client.ts';
  import SelectorRepuesto from '#lib/features/almacen/SelectorRepuesto.svelte';
  import SelectorMaestro from '#lib/features/maestros/SelectorMaestro.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CampoCodigo from '#lib/ui/CampoCodigo.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Crear o cambiar una gama de mantenimiento: el procedimiento de un trabajo, con su checklist (comprobaciones y
   * medidas con límites), las horas previstas y los repuestos que lleva. Un plan preventivo apunta a una gama, y cada
   * orden que genera copia sus tareas y reserva sus repuestos en el almacén.
   */
  let { id, alGuardar, alCancelar }: { id: number | 'nueva'; alGuardar: (id: number) => void; alCancelar: () => void } =
    $props();
  let repuestos = $state.raw<Esquema<'Repuesto'>[]>([]);
  void api('GET', '/api/almacen/repuestos')
    .then((l) => (repuestos = l))
    .catch(() => undefined);
  let gamas = $state.raw<{ codigo: string; nombre: string }[]>([]);
  void api('GET', '/api/gamas')
    .then((l) => (gamas = l))
    .catch(() => undefined);
  let codigoActual = $state('');

  type Tarea = {
    texto: string;
    tipo: 'check' | 'medida';
    unidad: string;
    minimo: number | null;
    maximo: number | null;
  };
  type Linea = { repuesto_id: number; cantidad: number };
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
    codigoActual = codigo;
    listo = true;
  }
  let listo = $state(false);
  $effect(() => {
    void abrir(id);
  });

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
      let guardada: number;
      if (id === 'nueva') guardada = (await api('POST', '/api/gamas', { body })).id;
      else {
        await api('PUT', '/api/gamas/{id}', { params: { id }, body });
        guardada = id;
      }
      avisos.ok('Gama guardada');
      alGuardar(guardada);
    });
  }
</script>

{#if listo}
  <form class="formulario gama" onsubmit={guardar}>
    <h2>{id === 'nueva' ? 'Nueva gama' : `Cambiar la gama ${codigo}`}</h2>
    <div class="rejilla">
      <CampoCodigo existentes={gamas} propio={codigoActual} bind:valor={codigo} />
      <label class="campo"><span>Nombre</span><input required maxlength="160" bind:value={nombre} /></label>
      <label class="campo">
        <span>Horas previstas</span><input type="number" min="0" step="0.25" bind:value={horas} />
      </label>
      <label class="campo">
        <span>Especialidad</span>
        <SelectorMaestro lista="especialidades" vacio="Cualquiera" bind:valor={especialidad} />
      </label>
    </div>
    <label class="campo">
      <span>Descripción e instrucciones generales</span><textarea bind:value={descripcion}></textarea>
    </label>

    <h3>Pasos</h3>
    <ol class="tareas">
      {#each tareas as t, i (i)}
        <li class="fila">
          <input class="texto" placeholder="Qué hay que hacer o comprobar" maxlength="300" bind:value={t.texto} />
          <select bind:value={t.tipo} aria-label="Tipo de tarea">
            <option value="check">Comprobar</option>
            <option value="medida">Medir</option>
          </select>
          {#if t.tipo === 'medida'}
            <SelectorMaestro
              lista="unidades"
              guarda="detalle"
              etiqueta="Unidad"
              vacio="Unidad…"
              texto={(u) => `${u.detalle} · ${u.nombre}`}
              bind:valor={t.unidad}
            />
            <input class="corto" type="number" step="any" placeholder="Mín." bind:value={t.minimo} />
            <input class="corto" type="number" step="any" placeholder="Máx." bind:value={t.maximo} />
          {/if}
          <button class="btn sutil" type="button" aria-label="Subir" onclick={() => mover(i, -1)}>↑</button>
          <button class="btn sutil" type="button" aria-label="Bajar" onclick={() => mover(i, 1)}>↓</button>
          <button class="btn sutil" type="button" onclick={() => tareas.splice(i, 1)}>Quitar</button>
        </li>
      {/each}
    </ol>
    <div>
      <button class="btn sutil" type="button" onclick={() => tareas.push(vacia())}>
        <Icono nombre="plus" tamano={15} />Añadir paso
      </button>
    </div>

    <h3>Repuestos que lleva</h3>
    {#each lineas as l, i (i)}
      <div class="fila">
        <SelectorRepuesto bind:valor={l.repuesto_id} bind:lista={repuestos} quitar={lineas.map((x) => x.repuesto_id)} />
        <input class="corto" type="number" min="0.001" step="any" aria-label="Cantidad" bind:value={l.cantidad} />
        <button class="btn sutil" type="button" onclick={() => lineas.splice(i, 1)}>Quitar</button>
      </div>
    {/each}
    <div>
      <button class="btn sutil" type="button" onclick={() => lineas.push({ repuesto_id: 0, cantidad: 1 })}>
        <Icono nombre="plus" tamano={15} />Añadir repuesto
      </button>
    </div>
    {#if id !== 'nueva'}
      <label class="fila"><input type="checkbox" bind:checked={activo} /> En uso</label>
    {/if}
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <div class="fila">
      <button class="btn primario" disabled={form.ocupado}>Guardar gama</button>
      <button class="btn sutil" type="button" onclick={alCancelar}>Cancelar</button>
    </div>
  </form>
{/if}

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
