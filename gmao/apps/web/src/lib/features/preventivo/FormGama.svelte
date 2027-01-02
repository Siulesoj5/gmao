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
  import Checklist from '#lib/features/ordenes/Checklist.svelte';
  import { contestado, type Paso } from '#lib/features/ordenes/pasos.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CampoCodigo from '#lib/ui/CampoCodigo.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import EditorTabla from './EditorTabla.svelte';
  import {
    aCuerpo,
    columnaVacia,
    deGama,
    paraProbar,
    type PasoForm,
    pasoVacio,
    salidas,
    TIPOS_PASO,
  } from './pasos-gama.ts';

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

  type Linea = { repuesto_id: number; cantidad: number };
  let codigo = $state('');
  let nombre = $state('');
  let descripcion = $state('');
  let horas = $state<number | null>(null);
  let especialidad = $state('');
  let activo = $state(true);
  let tareas = $state<PasoForm[]>([]);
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
    tareas: aCuerpo($state.snapshot(tareas)),
    repuestos: $state.snapshot(lineas).filter((l) => l.repuesto_id),
  });
  /** Lo que había al abrir el formulario, para poder deshacer. */
  let antes = cuerpo();

  /** Los pasos de prueba mientras se prueba la gama; null, cerrado. */
  let prueba = $state.raw<Paso[] | null>(null);

  /** Otro paso puede depender de una opción: si se le cambia el nombre, la sigue. */
  function renombrar(t: PasoForm, k: number, nuevo: string) {
    const antes = t.opciones[k]!.texto;
    for (const x of tareas) if (antes && x.si === t.clave && x.si_es === antes) x.si_es = nuevo;
    t.opciones[k]!.texto = nuevo;
  }
  function cambiarTipo(t: PasoForm) {
    if (t.tipo === 'opcion' && !t.opciones.length)
      t.opciones = [
        { texto: '', mal: false },
        { texto: '', mal: false },
      ];
    if (t.tipo === 'tabla') t.tabla ??= { columnas: [columnaVacia()], puntos: [], ultimo: 0 };
  }
  /** De qué otros pasos puede depender: los de antes en los que no se escribe. */
  const anteriores = (i: number) =>
    tareas
      .map((t, n) => ({ t, n: n + 1 }))
      .slice(0, i)
      .filter(({ t }) => t.texto.trim() && salidas(t).length);
  const resumen = (t: PasoForm) =>
    [
      t.apartado && `en «${t.apartado}»`,
      t.ayuda && 'con ayuda',
      t.opcional && 'se puede dejar',
      t.exige_foto && 'pide foto',
      t.tipo === 'firma' && t.firma_otro && 'firma otra persona',
      t.si !== null && 'solo sale a veces',
    ]
      .filter(Boolean)
      .join(', ');

  async function abrir(id: number | 'nueva') {
    form.error = '';
    if (id === 'nueva') {
      [codigo, nombre, descripcion, horas, especialidad, activo] = ['', '', '', null, '', true];
      tareas = [pasoVacio([])];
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
      tareas = deGama(g.tareas);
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
      {#each tareas as t, i (t.clave)}
        <li class="fila">
          <span class="muted">{i + 1}.</span>
          <input class="texto" placeholder="Qué hay que hacer o comprobar" maxlength="300" bind:value={t.texto} />
          <select class="tipo" bind:value={t.tipo} onchange={() => cambiarTipo(t)} aria-label="Tipo de tarea">
            {#each Object.entries(TIPOS_PASO) as [valor, nombre] (valor)}<option value={valor}>{nombre}</option>{/each}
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
          {#if t.tipo === 'opcion'}
            <div class="opciones">
              {#each t.opciones as o, k (k)}
                <div class="fila">
                  <input
                    class="texto"
                    placeholder="Opción {k + 1}"
                    aria-label="Opción {k + 1} del paso {i + 1}"
                    maxlength="80"
                    value={o.texto}
                    oninput={(e) => renombrar(t, k, e.currentTarget.value)}
                  />
                  <Interruptor texto="Quiere decir que está mal" bind:marcado={o.mal} />
                  <button class="btn sutil" type="button" onclick={() => t.opciones.splice(k, 1)}>Quitar</button>
                </div>
              {/each}
              <button class="btn sutil" type="button" onclick={() => t.opciones.push({ texto: '', mal: false })}>
                <Icono nombre="plus" tamano={15} />Añadir opción
              </button>
            </div>
          {/if}
          {#if t.tabla && t.tipo === 'tabla'}<EditorTabla bind:tabla={t.tabla} paso={i + 1} />{/if}
          <details class="mas">
            <summary>Más sobre este paso{resumen(t) ? `: ${resumen(t)}` : ''}</summary>
            <div class="detalle">
              <label>
                Apartado
                <input
                  placeholder="Por ejemplo, Engrase"
                  maxlength="80"
                  list="apartados-gama"
                  bind:value={t.apartado}
                />
              </label>
              <label>
                Solo si en un paso anterior
                <select
                  value={t.si ?? ''}
                  onchange={(e) => {
                    t.si = Number(e.currentTarget.value) || null;
                    t.si_es = '';
                  }}
                >
                  <option value="">Sale siempre</option>
                  {#each anteriores(i) as x (x.t.clave)}<option value={x.t.clave}>{x.n}. {x.t.texto}</option>{/each}
                </select>
              </label>
              {#if t.si !== null}
                {@const de = tareas.find((x) => x.clave === t.si)}
                <label>
                  ha salido
                  <select bind:value={t.si_es}>
                    <option value="" disabled>Elige…</option>
                    {#each de ? salidas(de) : [] as s (s.valor)}<option value={s.valor}>{s.nombre}</option>{/each}
                  </select>
                </label>
              {/if}
              <label class="ancho">
                Ayuda para quien lo hace
                <textarea rows="2" maxlength="500" bind:value={t.ayuda}></textarea>
              </label>
              <Interruptor texto="Pedir una foto" bind:marcado={t.exige_foto} />
              {#if t.tipo === 'firma'}
                <Interruptor texto="No lo firma quien hace el trabajo" bind:marcado={t.firma_otro} />
              {/if}
              <Interruptor texto="Se puede terminar sin hacerlo" bind:marcado={t.opcional} />
            </div>
          </details>
        </li>
      {/each}
    </ol>
    <datalist id="apartados-gama">
      {#each [...new Set(tareas.map((t) => t.apartado.trim()).filter(Boolean))] as x (x)}<option value={x}
        ></option>{/each}
    </datalist>
    <div class="fila">
      <button class="btn sutil" type="button" onclick={() => tareas.push(pasoVacio(tareas))}>
        <Icono nombre="plus" tamano={15} />Añadir paso
      </button>
      <button
        class="btn sutil"
        type="button"
        onclick={() => (prueba = prueba ? null : paraProbar($state.snapshot(tareas)))}
      >
        <Icono nombre="eye" tamano={15} />{prueba ? 'Cerrar la prueba' : 'Probar cómo sale'}
      </button>
    </div>
    {#if prueba}
      <div class="prueba">
        <p class="muted">Así sale en la orden. Puedes contestar para ver qué pasos aparecen: no se guarda nada.</p>
        <Checklist
          ordenId={0}
          tareas={prueba}
          editable
          alCambiar={() => undefined}
          alProbar={(t, c) => (prueba = prueba!.map((x) => (x.id === t.id ? contestado(t, c) : x)))}
        />
      </div>
    {/if}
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
    padding-left: 0;
    margin: 0;
  }
  .tareas {
    list-style: none;
  }
  .tareas > li {
    padding-bottom: 10px;
    border-bottom: 1px solid var(--border);
    flex-wrap: wrap;
  }
  .texto {
    flex: 1 1 260px;
  }
  .tipo {
    width: auto;
  }
  .opciones,
  .mas {
    flex: 1 1 100%;
    min-width: 0;
  }
  .opciones {
    display: grid;
    justify-items: start;
    gap: 6px;
    padding-left: 12px;
    border-left: 2px solid var(--border);
  }
  .mas summary {
    color: var(--muted);
    font-size: 13px;
    cursor: pointer;
  }
  .detalle {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr));
    align-items: end;
    gap: 10px;
    padding: 8px 0;
  }
  .detalle label:not(:global(.interruptor)) {
    display: grid;
    gap: 4px;
    min-width: 0;
    font-size: 13px;
  }
  .detalle label > :is(input, select, textarea) {
    width: 100%;
  }
  .ancho {
    grid-column: 1 / -1;
  }
  .prueba {
    border: 1px dashed var(--linea);
    border-radius: 8px;
    padding: 12px;
  }
  .corto {
    width: 90px;
  }
</style>
