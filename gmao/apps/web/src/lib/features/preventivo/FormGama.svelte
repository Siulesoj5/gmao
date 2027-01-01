<script lang="ts">
  import { untrack } from 'svelte';
  import { cantidadDe } from '#lib/ui/valores-campo.ts';
  import PaginaFormulario from '#lib/ui/PaginaFormulario.svelte';
  import Interruptor from '#lib/ui/Interruptor.svelte';
  import { api, type Esquema } from '#lib/api/client.ts';
  import SelectorRepuesto from '#lib/features/almacen/SelectorRepuesto.svelte';
  import SelectorMaestro from '#lib/features/maestros/SelectorMaestro.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import type { Sesion } from '#lib/features/sesion/sesion.svelte.ts';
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
    exige_aparato: boolean;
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
  const sesion = leerSesion() as Sesion | undefined;
  const conAparatos = sesion?.tieneModulo('mejora');
  const form = new EstadoForm();
  const cuerpo = () => ({
    codigo: codigo.trim(),
    nombre: nombre.trim(),
    descripcion,
    horas_estimadas: horas,
    especialidad,
    activo,
    tareas: $state.snapshot(tareas).filter((t) => t.texto.trim()),
    repuestos: $state.snapshot(lineas).filter((l) => l.repuesto_id),
  });
  /** Lo que había al abrir el formulario, para poder deshacer. */
  let antes = cuerpo();

  const vacia = (): Tarea => ({
    texto: '',
    tipo: 'check',
    unidad: '',
    minimo: null,
    maximo: null,
    exige_aparato: false,
  });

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
      tareas = g.tareas.map((t) => ({ ...t, exige_aparato: Boolean(t.exige_aparato) }));
      lineas = g.repuestos.map((r) => ({ repuesto_id: r.repuesto_id, cantidad: r.cantidad }));
    }
    codigoActual = codigo;
    antes = cuerpo();
    listo = true;
  }
  let listo = $state(false);
  $effect(() => {
    const cual = id;
    // Lo que se lee al rellenar el formulario no tiene que volver a abrirlo.
    untrack(() => void abrir(cual));
  });

  function mover(i: number, d: -1 | 1) {
    const j = i + d;
    if (j < 0 || j >= tareas.length) return;
    [tareas[i], tareas[j]] = [tareas[j]!, tareas[i]!];
  }

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const body = cuerpo();
      if (id === 'nueva') {
        const { id: nueva } = await api('POST', '/api/gamas', { body });
        avisos.ok('Gama guardada');
        alGuardar(nueva);
        return;
      }
      const params = { id };
      const previo = antes;
      const recargar = alGuardar;
      await api('PUT', '/api/gamas/{id}', { params, body });
      avisos.hecho(
        'Gama guardada',
        () => api('PUT', '/api/gamas/{id}', { params, body: previo }),
        () => recargar(params.id),
      );
      recargar(params.id);
    });
  }
</script>

{#if listo}
  <PaginaFormulario
    icono="list-checks"
    seccion={id !== 'nueva' ? undefined : 'Gamas de trabajo'}
    titulo={id === 'nueva' ? 'Nueva gama' : `Cambiar la gama ${codigo}`}
    accion="Guardar gama"
    ocupado={form.ocupado}
    error={form.error}
    onsubmit={guardar}
    {alCancelar}
  >
    {#snippet cabeza()}
      <input
        class="nombre-ficha"
        required
        maxlength="160"
        placeholder="Nombre de la gama"
        aria-label="Nombre de la gama"
        bind:value={nombre}
      />
      <CampoCodigo existentes={gamas} propio={codigoActual} bind:valor={codigo} />
    {/snippet}
    <h2 class="doc-seccion"><Icono nombre="list-checks" tamano={17} />Pasos</h2>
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
            {#if conAparatos && t.unidad}
              <Interruptor texto="Pedir con qué aparato se mide" bind:marcado={t.exige_aparato} />
            {/if}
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
    <h2 class="doc-seccion"><Icono nombre="package" tamano={17} />Repuestos que lleva</h2>
    {#each lineas as l, i (i)}
      <div class="fila">
        <SelectorRepuesto bind:valor={l.repuesto_id} bind:lista={repuestos} quitar={lineas.map((x) => x.repuesto_id)} />
        <input
          class="corto"
          type="number"
          {...cantidadDe(repuestos.find((r) => r.id === l.repuesto_id)?.unidad)}
          max="100000"
          aria-label="Cantidad"
          bind:value={l.cantidad}
        />
        <button class="btn sutil" type="button" onclick={() => lineas.splice(i, 1)}>Quitar</button>
      </div>
    {/each}
    <div>
      <button class="btn sutil" type="button" onclick={() => lineas.push({ repuesto_id: 0, cantidad: 1 })}>
        <Icono nombre="plus" tamano={15} />Añadir repuesto
      </button>
    </div>
    {#snippet lado()}
      <h2 class="doc-seccion"><Icono nombre="sliders-horizontal" tamano={17} />Datos</h2>
      <div class="hoja-campos">
        <label class="campo">
          <span><Icono nombre="timer" tamano={16} />Horas previstas</span><input
            placeholder="Añadir"
            type="number"
            max="1000"
            min="0"
            step="0.25"
            bind:value={horas}
          />
        </label>
        <label class="campo">
          <span><Icono nombre="wrench" tamano={16} />Especialidad</span>
          <SelectorMaestro lista="especialidades" vacio="Cualquiera" bind:valor={especialidad} />
        </label>
        {#if id !== 'nueva'}
          <div class="campo">
            <span><Icono nombre="circle-play" tamano={16} />En uso</span><Interruptor
              bind:marcado={activo}
              texto={activo ? 'Sí' : 'No'}
              etiqueta="En uso"
            />
          </div>
        {/if}
      </div>
      <h2 class="doc-seccion"><Icono nombre="file-text" tamano={17} />Instrucciones generales</h2>
      <textarea
        aria-label="Instrucciones generales"
        placeholder="Lo que hay que saber antes de empezar"
        rows="5"
        bind:value={descripcion}></textarea>
    {/snippet}
  </PaginaFormulario>
{/if}

<style>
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
