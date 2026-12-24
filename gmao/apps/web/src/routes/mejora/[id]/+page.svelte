<script lang="ts">
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { diaMes, nombreCorto } from '#lib/features/almacen/vistas.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import Ishikawa from '#lib/features/mejora/Ishikawa.svelte';
  import {
    ESTADOS_ACCION,
    grupoAccion,
    NOMBRE_METODO,
    SEIS_M,
    TONO_ACCION,
    type EstadoAccion,
    type M,
  } from '#lib/features/mejora/vistas.ts';
  import { ESTADOS as ESTADOS_ORDEN } from '#lib/features/ordenes/etiquetas.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Avatar from '#lib/ui/Avatar.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import SelectorVista from '#lib/ui/SelectorVista.svelte';
  import { conFicha } from '#lib/features/usuarios/ficha-breve.svelte.ts';

  /**
   * Ficha de un análisis de causa raíz, que se lee como un documento: el problema, los porqués numerados o el
   * diagrama de causa y efecto, la causa raíz y las acciones; a la derecha, la máquina, el responsable y las averías
   * estudiadas. «Editar» cambia la ficha por el formulario; «nuevo» abre el formulario vacío o con la avería repetida.
   */
  const sesion = leerSesion();
  const planifica = sesion.puede('ordenes.planificar');
  const yo = sesion.yo!.id;
  const hoy = fechaLocal();
  const VACIO: Record<M, string> = {
    mano_obra: '',
    metodo: '',
    maquina: '',
    material: '',
    medicion: '',
    medio_ambiente: '',
  };

  type Detalle = Respuesta<'/api/analisis/{id}'>;
  type Accion = Detalle['lista_acciones'][number];

  const id = $derived(page.params.id === 'nuevo' ? 'nuevo' : Number(page.params.id));
  let detalle = $state<Detalle | null>(null);
  let error = $state('');
  let editando = $state(false);
  let vistaMetodo = $state<'5porques' | 'ishikawa'>('5porques');
  const personas = planifica ? api('GET', '/api/asignables') : Promise.resolve([]);
  const activos = api('GET', '/api/activos');
  const form = new EstadoForm();

  // Formulario.
  let titulo = $state('');
  let activo_id = $state(0);
  let elemento_id = $state<number | null>(null);
  let metodo = $state<'5porques' | 'ishikawa'>('5porques');
  let problema = $state('');
  let porques = $state<string[]>(['']);
  let ishikawa = $state<Record<M, string>>({ ...VACIO });
  let causa_raiz = $state('');
  let responsable_id = $state(0);
  let ordenes = $state<number[]>([]);

  async function cargar(n: number) {
    try {
      detalle = await api('GET', '/api/analisis/{id}', { params: { id: n } });
      vistaMetodo = detalle.metodo;
      error = '';
    } catch {
      error = 'No se encuentra el análisis.';
    }
  }

  function rellenar() {
    form.error = '';
    if (detalle) {
      const d = detalle;
      [titulo, activo_id, elemento_id, metodo, problema, causa_raiz, responsable_id] = [
        d.titulo,
        d.activo_id ?? 0,
        d.elemento_id,
        d.metodo,
        d.problema,
        d.causa_raiz,
        d.responsable_id ?? 0,
      ];
      porques = d.porques.length ? [...d.porques] : [''];
      ishikawa = Object.fromEntries(Object.keys(SEIS_M).map((m) => [m, d.ishikawa[m as M].join('\n')])) as Record<
        M,
        string
      >;
      ordenes = d.ordenes.map((o) => o.id);
    } else {
      const q = page.url.searchParams;
      titulo = q.get('titulo') ?? '';
      activo_id = Number(q.get('activo')) || 0;
      elemento_id = Number(q.get('elemento')) || null;
      ordenes = (q.get('ordenes') ?? '').split(',').map(Number).filter(Boolean);
      [metodo, problema, porques, causa_raiz, responsable_id] = ['5porques', '', [''], '', 0];
      ishikawa = { ...VACIO };
    }
  }

  $effect(() => {
    const n = id;
    detalle = null;
    if (n === 'nuevo') {
      rellenar();
      editando = true;
    } else {
      editando = false;
      void cargar(n);
    }
  });

  function editar() {
    rellenar();
    editando = true;
  }

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const body = {
        titulo: titulo.trim(),
        activo_id: activo_id || null,
        elemento_id,
        metodo,
        problema,
        porques: porques.filter((p) => p.trim()),
        ishikawa: Object.fromEntries(
          Object.entries(ishikawa).map(([m, t]) => [
            m,
            t
              .split('\n')
              .map((x) => x.trim())
              .filter(Boolean),
          ]),
        ) as Record<M, string[]>,
        causa_raiz,
        responsable_id: responsable_id || null,
        ordenes,
      };
      if (id === 'nuevo') {
        const { id: nuevo } = await api('POST', '/api/analisis', { body });
        avisos.ok('Análisis guardado');
        await goto(resolve('/mejora/[id]', { id: String(nuevo) }));
      } else if (detalle) {
        const params = { id };
        const antes = cuerpoDe(detalle);
        await api('PUT', '/api/analisis/{id}', { params, body: { ...body, estado: detalle.estado } });
        avisos.hecho(
          'Análisis guardado',
          () => api('PUT', '/api/analisis/{id}', { params, body: antes }),
          () => cargar(params.id),
        );
        await cargar(id);
        editando = false;
      }
    });
  }

  /** El análisis tal como está, como lo pide el servidor. */
  const cuerpoDe = (d: Detalle) => ({
          titulo: d.titulo,
          activo_id: d.activo_id,
          elemento_id: d.elemento_id,
          metodo: d.metodo,
          problema: d.problema,
          porques: d.porques,
          ishikawa: d.ishikawa,
          causa_raiz: d.causa_raiz,
          responsable_id: d.responsable_id,
          ordenes: d.ordenes.map((o) => o.id),
    estado: d.estado,
      });

  /** Cierra o vuelve a abrir el análisis, sin tocar lo demás. */
  function cambiarEstado(d: Detalle, estado: 'abierto' | 'cerrado') {
    void form.run(async () => {
      const params = { id: d.id };
      const antes = cuerpoDe(d);
      await api('PUT', '/api/analisis/{id}', { params, body: { ...antes, estado } });
      avisos.hecho(
        estado === 'cerrado' ? 'Análisis cerrado' : 'Análisis abierto de nuevo',
        () => api('PUT', '/api/analisis/{id}', { params, body: antes }),
        () => cargar(params.id),
      );
      await cargar(d.id);
    });
  }

  // Acciones.
  let anadiendo = $state(false);
  let a_titulo = $state('');
  let a_responsable = $state(0);
  let a_fecha = $state('');
  function nuevaAccion(e: SubmitEvent, analisis_id: number) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/acciones', {
        body: {
          analisis_id,
          titulo: a_titulo.trim(),
          responsable_id: a_responsable || null,
          fecha_limite: a_fecha || null,
        },
      });
      a_titulo = '';
      a_fecha = '';
      anadiendo = false;
      await cargar(analisis_id);
    });
  }
  function cambiarAccion(x: Accion, body: { estado?: EstadoAccion; eficacia?: Accion['eficacia'] }) {
    const antes = { estado: x.estado, eficacia: x.eficacia };
    const n = detalle?.id;
    const recargar = async () => {
      if (n) await cargar(n);
    };
    void form.run(async () => {
      await api('PUT', '/api/acciones/{id}', { params: { id: x.id }, body });
      avisos.hecho(
        body.eficacia ? 'Eficacia valorada' : 'Acción cambiada',
        () => api('PUT', '/api/acciones/{id}', { params: { id: x.id }, body: antes }),
        recargar,
      );
      await recargar();
    });
  }
  const puedeCambiar = (x: Accion) => planifica || x.responsable_id === yo;
</script>

{#snippet persona(id: number | null, nombre: string | null, corto = true)}
  {#if nombre}<span class="persona" {...conFicha(id, nombre)}>
      <Avatar {nombre} tamano={20} />{corto ? nombreCorto(nombre) : nombre}
    </span>{:else}<span class="muted">—</span>{/if}
{/snippet}

<nav class="migas" aria-label="Dónde estás">
  <a href={resolve('/mejora')}><Icono nombre="search-check" tamano={15} />Causa raíz y mejora</a>
  <Icono nombre="chevron-right" tamano={14} />
  <span>{id === 'nuevo' ? 'Nuevo análisis' : detalle?.estado === 'cerrado' ? 'Cerrados' : 'Abiertos'}</span>
</nav>

{#if error}
  <p class="error" role="alert">{error}</p>
{:else if editando}
  <form class="formulario editor" onsubmit={guardar}>
    <h1>{id === 'nuevo' ? 'Nuevo análisis' : 'Editar el análisis'}</h1>
    <div class="rejilla">
      <label class="campo">
        <span><Icono nombre="tag" tamano={16} />Título</span><input
          placeholder="Obligatorio"
          required
          maxlength="160"
          bind:value={titulo}
          disabled={!planifica}
        />
      </label>
      <label class="campo">
        <span><Icono nombre="activos" tamano={16} />Máquina</span>
        <select bind:value={activo_id} disabled={!planifica}>
          <option value={0}>Ninguna en concreto</option>
          {#await activos then l}{#each l as a (a.id)}<option value={a.id}>
                {a.codigo} · {a.nombre}
              </option>{/each}{/await}
        </select>
      </label>
      {#await personas then l}
        {#if planifica}
          <label class="campo">
            <span><Icono nombre="user" tamano={16} />Responsable del análisis</span>
            <select bind:value={responsable_id}>
              <option value={0}>Sin indicar</option>
              {#each l as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
            </select>
          </label>
        {/if}
      {/await}
    </div>
    <label class="campo">
      <span><Icono nombre="circle-alert" tamano={16} />Problema</span>
      <textarea placeholder="Añadir" bind:value={problema} disabled={!planifica}></textarea><small class="muted">
        Qué pasa, dónde, cuándo y cuánto.
      </small>
    </label>
    {#if ordenes.length}
      <p class="muted">Averías estudiadas: {ordenes.map((o) => `OT ${o}`).join(', ')}.</p>
    {/if}
    <SelectorVista
      etiqueta="Método"
      opciones={[
        { valor: '5porques', nombre: '5 porqués', icono: 'list-ordered' },
        { valor: 'ishikawa', nombre: 'Causa y efecto (6 M)', icono: 'git-fork' },
      ]}
      valor={metodo}
      cambiar={(v) => (metodo = v)}
    />
    {#if metodo === '5porques'}
      <ol class="porques-form">
        {#each porques.keys() as i (i)}
          <li>
            <label class="campo">
              <span>¿Por qué{i === 0 ? ' pasa' : ''}?</span>
              <input maxlength="300" placeholder="Porque…" bind:value={porques[i]} disabled={!planifica} />
            </label>
          </li>
        {/each}
      </ol>
      {#if planifica && porques.length < 7}
        <div>
          <button class="btn sutil" type="button" onclick={() => porques.push('')}>
            <Icono nombre="plus" tamano={14} />Otro porqué
          </button>
        </div>
      {/if}
    {:else}
      <div>
        {#each Object.entries(SEIS_M) as [m, n] (m)}
          <label class="campo">
            <span>{n}</span>
            <textarea rows="3" placeholder="Una causa por línea" bind:value={ishikawa[m as M]} disabled={!planifica}
            ></textarea>
          </label>
        {/each}
      </div>
    {/if}
    <label class="campo">
      <span><Icono nombre="search-check" tamano={16} />Causa raíz</span><textarea
        placeholder="Añadir"
        bind:value={causa_raiz}
        disabled={!planifica}></textarea>
    </label>
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <div class="fila">
      {#if planifica}<button class="btn primario" disabled={form.ocupado}>Guardar</button>{/if}
      {#if id === 'nuevo'}
        <a class="btn sutil" href={resolve('/mejora')}>Cancelar</a>
      {:else}
        <button class="btn sutil" type="button" onclick={() => (editando = false)}>Cancelar</button>
      {/if}
    </div>
  </form>
{:else if detalle}
  {@const d = detalle}
  {@const hechas = d.lista_acciones.filter((x) => x.estado === 'hecha').length}
  {@const horas = d.ordenes.reduce((s, o) => s + (o.horas_parada ?? 0), 0)}
  {@const ancho = vistaMetodo === 'ishikawa'}
  {#snippet cabeza()}
    <div class="doc-titulo">
      <h1>{d.titulo}</h1>
      <span class="fila">
        <SelectorVista
          etiqueta="Método"
          opciones={[
            { valor: '5porques', nombre: '5 porqués', icono: 'list-ordered' },
            { valor: 'ishikawa', nombre: 'Causa y efecto', icono: 'git-fork' },
          ]}
          valor={vistaMetodo}
          cambiar={(v) => (vistaMetodo = v)}
        />
        {#if planifica}
          <button class="btn" type="button" onclick={editar}><Icono nombre="pencil" tamano={15} />Editar</button>
          {#if d.estado === 'abierto'}
            <button class="btn" type="button" disabled={form.ocupado} onclick={() => cambiarEstado(d, 'cerrado')}>
              <Icono nombre="check" tamano={15} />Cerrar el análisis
            </button>
          {:else}
            <button class="btn sutil" type="button" disabled={form.ocupado} onclick={() => cambiarEstado(d, 'abierto')}>
              Volver a abrir
            </button>
          {/if}
        {/if}
      </span>
    </div>
    {#if ancho}
      <p class="doc-entradilla">
        {[
          d.activo_codigo ? `${d.activo_codigo} · ${d.activo_nombre}` : null,
          d.ordenes.length ? `${d.ordenes.length} ${d.ordenes.length === 1 ? 'avería' : 'averías'} estudiadas` : null,
          d.responsable ? `responsable ${d.responsable}` : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
    {/if}
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  {/snippet}
  {#if ancho}{@render cabeza()}{/if}

  <div class:documento={!ancho}>
    <article>
      {#if !ancho}{@render cabeza()}{/if}
      {#if d.problema || (!ancho && horas)}
        <p class="doc-entradilla">
          {d.problema}{!d.problema && horas ? `${numero(horas)} horas de parada en las averías estudiadas.` : ''}
        </p>
      {/if}

      {#if vistaMetodo === '5porques'}
        <h2 class="doc-seccion"><Icono nombre="list-ordered" tamano={17} />Por qué ocurre</h2>
        {#if d.porques.length}
          <ol class="porques">
            {#each d.porques as p, i (i)}
              <li>
                <span class="numero">{i + 1}</span>
                <span>
                  <span class="pregunta">{i === 0 ? '¿Por qué pasa?' : '¿Y eso por qué?'}</span>
                  <span class="respuesta">{p}</span>
                </span>
              </li>
            {/each}
          </ol>
        {:else}
          <p class="muted">
            Sin porqués todavía{d.metodo === 'ishikawa' ? ': este análisis se hizo con causa y efecto' : ''}.
          </p>
        {/if}
      {:else}
        <figure class="diagrama">
          <Ishikawa causas={d.ishikawa} efecto={d.titulo} />
          {#if !Object.values(d.ishikawa).some((l) => l.length)}
            <figcaption class="muted">
              Sin causas apuntadas{d.metodo === '5porques' ? ': este análisis se hizo con 5 porqués' : ''}.
            </figcaption>
          {/if}
        </figure>
      {/if}

      {#if d.causa_raiz}
        <div class="causa-raiz">
          <span class="rotulo"><Icono nombre="target" tamano={15} />{ancho ? 'Causa raíz elegida' : 'Causa raíz'}</span>
          <p>{d.causa_raiz}</p>
        </div>
      {/if}

      <h2 class="doc-seccion">
        <Icono nombre="list-checks" tamano={17} />Acciones
        <span class="n">{hechas} de {d.lista_acciones.length} hechas</span>
      </h2>
      <div class="tabla-ancha">
        <table class="acciones">
          <tbody>
            {#each d.lista_acciones as x (x.id)}
              {@const puede = puedeCambiar(x)}
              <tr>
                <td class="casilla-celda">
                  <button
                    type="button"
                    class="casilla"
                    class:hecha={x.estado === 'hecha'}
                    aria-pressed={x.estado === 'hecha'}
                    aria-label={x.estado === 'hecha' ? 'Hecha; pulsa para volver a abrirla' : 'Marcar como hecha'}
                    disabled={!puede || x.estado === 'descartada' || form.ocupado}
                    onclick={() =>
                      cambiarAccion(
                        x,
                        x.estado === 'hecha' ? { estado: 'pendiente', eficacia: '' } : { estado: 'hecha' },
                      )}
                  >
                    {#if x.estado === 'hecha'}<Icono nombre="check" tamano={13} />{/if}
                  </button>
                </td>
                <td class="titulo">{x.titulo}</td>
                <td>{@render persona(x.responsable_id, x.responsable)}</td>
                <td class:tarde={grupoAccion(x, hoy) === 'vencida'} class:muted={grupoAccion(x, hoy) !== 'vencida'}>
                  {x.fecha_limite ? diaMes(x.fecha_limite) : '—'}
                </td>
                <td>
                  {#if puede}
                    <select
                      class="estado chapa {TONO_ACCION[x.estado]}"
                      value={x.estado}
                      aria-label="Estado"
                      onchange={(e) =>
                        cambiarAccion(x, { estado: e.currentTarget.value as EstadoAccion, eficacia: '' })}
                    >
                      {#each Object.entries(ESTADOS_ACCION) as [v, n] (v)}<option value={v}>{n}</option>{/each}
                    </select>
                  {:else}
                    <span class="chapa {TONO_ACCION[x.estado]}">{ESTADOS_ACCION[x.estado]}</span>
                  {/if}
                </td>
                <td>
                  {#if x.estado === 'hecha' && !x.eficacia && puede}
                    <span class="fila valorar">
                      <button class="btn peq" type="button" onclick={() => cambiarAccion(x, { eficacia: 'eficaz' })}>
                        <Icono nombre="check" tamano={13} />Sí
                      </button>
                      <button class="btn peq" type="button" onclick={() => cambiarAccion(x, { eficacia: 'no_eficaz' })}>
                        <Icono nombre="x" tamano={13} />Se repite
                      </button>
                    </span>
                  {:else if x.eficacia === 'eficaz'}<span class="chapa bien">Eficaz</span>
                  {:else if x.eficacia === 'no_eficaz'}<span class="chapa alerta">Se repite</span>
                  {:else if x.estado === 'hecha'}<span class="muted">sin valorar aún</span>
                  {:else}<span class="muted">—</span>{/if}
                </td>
              </tr>
            {:else}
              <tr><td colspan="6" class="muted">Sin acciones todavía.</td></tr>
            {/each}
          </tbody>
        </table>
      </div>
      {#if planifica}
        {#if anadiendo}
          <form class="nueva-accion" onsubmit={(e) => nuevaAccion(e, d.id)}>
            <label class="campo crece">
              <span>Qué hay que hacer</span><input required maxlength="200" bind:value={a_titulo} />
            </label>
            {#await personas then l}
              <label class="campo">
                <span>Quién</span>
                <select bind:value={a_responsable}>
                  <option value={0}>Sin indicar</option>
                  {#each l as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
                </select>
              </label>
            {/await}
            <label class="campo"><span>Antes del</span><CampoFecha bind:value={a_fecha} /></label>
            <button class="btn primario" disabled={form.ocupado}>Añadir</button>
            <button class="btn sutil" type="button" onclick={() => (anadiendo = false)}>Cancelar</button>
          </form>
        {:else}
          <button class="btn sutil anadir" type="button" onclick={() => (anadiendo = true)}>
            <Icono nombre="plus" tamano={15} />Añadir acción
          </button>
        {/if}
      {/if}
    </article>

    {#if !ancho}
      <aside>
        <dl class="propiedades">
          <div>
            <dt><Icono nombre="activos" tamano={15} />Máquina</dt>
            <dd>
              {#if d.activo_id}
                <a href={resolve('/activos/[id]', { id: String(d.activo_id) })}>
                  {d.activo_codigo} · {d.activo_nombre}
                </a>
              {:else}—{/if}
            </dd>
          </div>
          <div>
            <dt><Icono nombre="package" tamano={15} />Elemento</dt>
            <dd>{d.elemento ?? '—'}</dd>
          </div>
          <div>
            <dt><Icono nombre="user" tamano={15} />Responsable</dt>
            <dd>{@render persona(d.responsable_id, d.responsable, false)}</dd>
          </div>
          <div>
            <dt><Icono nombre="calendar" tamano={15} />Abierto</dt>
            <dd>{fecha(d.creado)}</dd>
          </div>
          <div>
            <dt><Icono nombre="circle-play" tamano={15} />Estado</dt>
            <dd>
              {#if d.estado === 'abierto'}<span class="chapa">Abierto</span>
              {:else}<span class="chapa bien">Cerrado</span>
                {#if d.cerrado}<span class="muted"> el {fecha(d.cerrado)}</span>{/if}
              {/if}
            </dd>
          </div>
          <div>
            <dt><Icono nombre="search-check" tamano={15} />Método</dt>
            <dd>{NOMBRE_METODO[d.metodo]}</dd>
          </div>
        </dl>

        {#if d.ordenes.length}
          <h2 class="doc-seccion">
            <Icono nombre="ordenes" tamano={17} />Averías enlazadas <span class="n">{d.ordenes.length}</span>
          </h2>
          <ul class="propiedades lista">
            {#each d.ordenes as o (o.id)}
              <li>
                <a href={resolve('/ordenes/[id]', { id: String(o.id) })}>OT {o.id} · {o.titulo}</a>
                <span class="sub">
                  {o.estado === 'cerrada'
                    ? diaMes(o.creada)
                    : (ESTADOS_ORDEN[o.estado as keyof typeof ESTADOS_ORDEN] ?? o.estado).toLowerCase()}{o.horas_parada
                    ? ` · ${numero(o.horas_parada)} h de parada`
                    : ''}
                </span>
              </li>
            {/each}
          </ul>
        {/if}
      </aside>
    {/if}
  </div>
{/if}

<style>
  .editor h1 {
    margin: 0 0 8px;
  }
  .editor > :global(.segmentado) {
    margin: 16px 0;
    justify-self: start;
  }
  .porques-form {
    padding-left: 20px;
    margin: 0;
  }
  .doc-titulo .fila {
    gap: 8px;
  }
  .porques {
    list-style: none;
    padding: 0;
    margin: 0 0 8px;
    position: relative;
  }
  .porques li {
    display: grid;
    grid-template-columns: 28px 1fr;
    gap: 14px;
    padding: 8px 0;
    position: relative;
  }
  .porques li:not(:last-child)::before {
    content: '';
    position: absolute;
    left: 13px;
    top: 38px;
    bottom: -8px;
    width: 1.5px;
    background: var(--border);
  }
  .numero {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    background: var(--panel-2);
    color: var(--muted);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 13px;
    font-weight: 600;
  }
  .pregunta {
    display: block;
    color: var(--muted);
    font-size: 13px;
  }
  .respuesta {
    display: block;
    font-size: 15px;
    margin-top: 2px;
  }
  .diagrama {
    margin: 4px 0 8px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--hoja);
    padding: 14px 18px;
  }
  .diagrama figcaption {
    text-align: center;
    font-size: 13.5px;
  }
  .causa-raiz {
    margin: 16px 0 4px;
    padding: 12px 16px;
    border: 1px solid color-mix(in srgb, var(--danger) 40%, transparent);
    background: color-mix(in srgb, var(--danger) 6%, var(--hoja));
    border-radius: 8px;
  }
  .rotulo {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--danger);
    font-size: 13px;
    font-weight: 600;
  }
  .causa-raiz p {
    margin: 4px 0 0;
    font-size: 15.5px;
    white-space: pre-line;
  }
  .acciones {
    width: 100%;
  }
  .acciones td {
    vertical-align: middle;
  }
  .acciones td:nth-child(n + 3) {
    white-space: nowrap;
  }
  .propiedades a {
    font-weight: 450;
  }
  .casilla-celda {
    width: 30px;
  }
  .titulo {
    min-width: 220px;
  }
  .persona {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    white-space: nowrap;
  }
  .casilla {
    width: 18px;
    height: 18px;
    padding: 0;
    border: 1.5px solid var(--muted);
    border-radius: 4px;
    background: var(--hoja);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: #fff;
    cursor: pointer;
  }
  .casilla.hecha {
    background: var(--ok);
    border-color: var(--ok);
  }
  .casilla:disabled {
    cursor: default;
  }
  select.estado {
    font: inherit;
    font-size: 13px;
    border: 1px solid transparent;
    cursor: pointer;
    appearance: none;
    padding-right: 10px;
  }
  .tarde {
    color: var(--danger);
    font-weight: 550;
  }
  .valorar {
    gap: 6px;
    flex-wrap: nowrap;
  }
  .anadir {
    margin-top: 6px;
  }
  .nueva-accion {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    align-items: end;
    padding-top: 12px;
  }
  .crece {
    flex: 1 1 240px;
  }
  .lista {
    list-style: none;
    padding: 4px 18px;
  }
  .lista li {
    padding: 10px 0;
    border-bottom: 1px solid var(--border);
    display: grid;
    gap: 2px;
  }
  .lista li:last-child {
    border-bottom: 0;
  }
  .lista a {
    color: var(--text);
    text-decoration: none;
  }
  .lista a:hover {
    color: var(--accent);
  }
  .sub {
    color: var(--muted);
    font-size: 13px;
  }
</style>
