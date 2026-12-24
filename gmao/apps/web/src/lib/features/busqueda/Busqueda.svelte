<script lang="ts">
  import { resolve } from '$app/paths';
  import { tick } from 'svelte';
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import Icono from '../marco/Icono.svelte';
  import type { NombreIcono } from '../marco/iconos.ts';
  import type { Yo } from '../sesion/sesion.svelte.ts';
  import { esAtajo, teclasAtajo } from './atajo.ts';
  import { accionesDe, buscarDestinos, type Destino, paginasDe } from './destinos.ts';
  import { Recientes, type Reciente } from './recientes.svelte.ts';
  import {
    codigoVisible,
    enlaceDe,
    pastilla,
    RECOMENDACIONES,
    type Resultado,
    type Tipo,
    TIPOS,
  } from './resultados.ts';
  import { trozos } from './texto.ts';

  /**
   * La búsqueda general, que se abre con Ctrl+K desde cualquier pantalla. Antes de escribir recomienda: lo último
   * abierto, las órdenes propias, lo urgente, lo que se puede hacer y a dónde ir. Al escribir busca en las pantallas (al
   * momento) y en los datos (en el servidor, que solo devuelve lo que la persona puede ver).
   *
   * Con el teclado: flechas para moverse, Intro para abrir, Ctrl+Intro en otra pestaña y Escape para cerrar. El foco se
   * queda en el campo; la opción elegida se anuncia con aria-activedescendant.
   */
  interface Orden {
    nombre: string;
    icono: NombreIcono;
    sinonimos?: string;
    hacer: () => unknown;
  }
  let {
    yo,
    abierta = $bindable(false),
    ir,
    ordenes = [],
    fetcher = (...a) => fetch(...a),
  }: {
    yo: Yo;
    abierta?: boolean;
    /** Va a una dirección del programa. */
    ir: (href: string) => unknown;
    /** Lo que se hace sin cambiar de pantalla: el tema, la organización, salir. Solo sale al buscarlo. */
    ordenes?: readonly Orden[];
    fetcher?: typeof fetch;
  } = $props();

  interface Opcion {
    clave: string;
    icono: NombreIcono;
    titulo: string;
    codigo?: string;
    detalle?: string;
    estado?: { texto: string; tono: string } | null;
    href?: string;
    /** Antes de ir (apuntarlo en los recientes) o, si no hay a dónde ir, lo que hace. */
    hacer?: () => unknown;
    /** No cierra la búsqueda: cambia lo que se ve en ella. */
    sigue?: boolean;
  }
  interface Grupo {
    clave: string;
    nombre: string;
    opciones: Opcion[];
  }

  const ESPERA = 180;
  const id = $props.id();
  let dialogo = $state<HTMLDialogElement>();
  let campo = $state<HTMLInputElement>();
  let texto = $state('');
  let tipo = $state<Tipo | null>(null);
  let tipos = $state<Tipo[]>([]);
  let encontrado = $state<Respuesta<'/api/busqueda'>['grupos']>([]);
  let recomendado = $state<Respuesta<'/api/busqueda/recomendaciones'>>([]);
  let buscando = $state(false);
  let error = $state('');
  /** La opción elegida; null, la primera. */
  let elegida = $state<string | null>(null);
  /** Se ha pulsado Intro antes de que llegaran los resultados: se abre el primero en cuanto lleguen. */
  let abrirAlLlegar = false;
  let turno = 0;

  const q = $derived(texto.trim());
  const soloMirar = $derived(Boolean(yo.viendo_por || yo.soporte || yo.organizacion?.solo_lectura));
  const paginas = $derived(paginasDe(yo.permisos, yo.modulos));
  const acciones = $derived(accionesDe(yo.permisos, yo.modulos, soloMirar));
  const recientes = $derived(new Recientes(yo.id, yo.organizacion?.id ?? 0));

  // La ventana sigue a `abierta`: se abre vacía y pide lo que se recomienda en ese momento.
  $effect(() => {
    if (!dialogo || dialogo.open === abierta) return;
    if (!abierta) return dialogo.close();
    texto = '';
    tipo = null;
    elegida = null;
    encontrado = [];
    error = '';
    dialogo.showModal();
    campo?.focus();
    void api('GET', '/api/busqueda/recomendaciones', { fetcher }).then(
      (r) => (recomendado = r),
      () => (recomendado = []),
    );
    void api('GET', '/api/busqueda', { fetcher }).then(
      (r) => (tipos = r.tipos),
      () => undefined,
    );
  });

  // Se busca al dejar de escribir un momento. Solo vale la última respuesta: una lenta no pisa a la siguiente.
  $effect(() => {
    const consulta = { q, tipo: tipo ?? undefined };
    const mio = ++turno;
    abrirAlLlegar = false;
    if (!abierta || !consulta.q) {
      encontrado = [];
      buscando = false;
      error = '';
      return;
    }
    buscando = true;
    const espera = setTimeout(async () => {
      try {
        const r = await api('GET', '/api/busqueda', { query: consulta, fetcher });
        if (mio !== turno) return;
        encontrado = r.grupos;
        error = '';
      } catch (e) {
        if (mio !== turno) return;
        encontrado = [];
        error = mensajeDeError(e);
      }
      buscando = false;
      if (abrirAlLlegar) {
        abrirAlLlegar = false;
        await tick();
        if (actual) activar(actual);
      }
    }, ESPERA);
    return () => clearTimeout(espera);
  });

  const direccion = (enlace: string) => resolve(enlace as '/');
  const deDestino = (d: Destino): Opcion => ({
    clave: `ir:${d.enlace}:${d.nombre}`,
    icono: d.icono,
    titulo: d.nombre,
    detalle: d.detalle,
    href: direccion(d.enlace),
  });
  const deResultado = (r: Resultado, grupo = ''): Opcion => ({
    ...deReciente(r),
    clave: `${grupo}${r.tipo}:${r.id}`,
    detalle: r.detalle,
    estado: pastilla(r),
  });
  const deReciente = (r: Reciente): Opcion => ({
    clave: `reciente:${r.tipo}:${r.id}`,
    icono: TIPOS[r.tipo].icono,
    titulo: r.titulo,
    codigo: codigoVisible(r),
    detalle: TIPOS[r.tipo].nombre,
    href: direccion(enlaceDe(r)),
    // Viendo el programa como otra persona no se tocan sus recientes.
    hacer: () => yo.viendo_por || recientes.apuntar(r),
  });

  const grupos = $derived.by((): Grupo[] => {
    if (!q) {
      if (tipo) return [];
      return [
        { clave: 'recientes', nombre: 'Recientes', opciones: recientes.lista.map(deReciente) },
        ...recomendado.map((g) => ({
          clave: g.clave,
          nombre: RECOMENDACIONES[g.clave],
          opciones: g.resultados.map((r) => deResultado(r, `${g.clave}:`)),
        })),
        { clave: 'acciones', nombre: 'Acciones rápidas', opciones: acciones.slice(0, 5).map(deDestino) },
        { clave: 'paginas', nombre: 'Ir a', opciones: paginas.pantallas.map(deDestino) },
      ].filter((g) => g.opciones.length > 0);
    }
    const datos = encontrado.map((g) => ({
      clave: g.tipo,
      nombre: TIPOS[g.tipo].nombre,
      opciones: [
        ...g.resultados.map((r) => deResultado(r)),
        ...(g.hay_mas && !tipo
          ? [
              {
                clave: `mas:${g.tipo}`,
                icono: 'search' as const,
                titulo: `Ver más en ${TIPOS[g.tipo].nombre.toLowerCase()}`,
                hacer: () => filtrar(g.tipo),
                sigue: true,
              },
            ]
          : []),
      ],
    }));
    if (tipo) return datos;
    const hacer = buscarDestinos(
      [...acciones, ...ordenes].map((a) => ({ ...a, sinonimos: a.sinonimos ?? '' })),
      q,
      4,
    ).map((a): Opcion =>
      'hacer' in a ? { clave: `hacer:${a.nombre}`, icono: a.icono, titulo: a.nombre, hacer: a.hacer } : deDestino(a),
    );
    return [
      {
        clave: 'paginas',
        nombre: 'Ir a',
        opciones: buscarDestinos([...paginas.pantallas, ...paginas.partes], q, 5).map(deDestino),
      },
      { clave: 'acciones', nombre: 'Acciones', opciones: hacer },
      ...datos,
    ].filter((g) => g.opciones.length > 0);
  });
  const todas = $derived(grupos.flatMap((g) => g.opciones));
  const actual = $derived(todas.find((o) => o.clave === elegida) ?? todas[0]);
  const idDe = (o: Opcion) => `${id}-${todas.indexOf(o)}`;
  const nadaQueEnsenar = $derived(q !== '' && !buscando && !error && todas.length === 0);

  function filtrar(t: Tipo | null) {
    tipo = t;
    elegida = null;
    campo?.focus();
  }

  function activar(o: Opcion, aparte = false) {
    if (!o.sigue) abierta = false;
    void o.hacer?.();
    if (!o.href) return;
    if (aparte) window.open(o.href, '_blank', 'noopener');
    else void ir(o.href);
  }

  /** Con el ratón: un clic normal va por aquí; con Ctrl, Mayús o la rueda, lo abre el navegador como cualquier enlace. */
  function pulsar(e: MouseEvent, o: Opcion) {
    if (o.href && (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)) return void o.hacer?.();
    e.preventDefault();
    activar(o);
  }

  function mover(paso: number) {
    if (!todas.length) return;
    const i = actual ? todas.indexOf(actual) : 0;
    const o = todas[(i + paso + todas.length) % todas.length]!;
    elegida = o.clave;
    void tick().then(() => document.getElementById(idDe(o))?.scrollIntoView({ block: 'nearest' }));
  }

  function teclas(e: KeyboardEvent) {
    // Mientras se compone una letra (tildes, otros idiomas), Intro y las flechas son del teclado, no de la lista.
    if (e.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      mover(e.key === 'ArrowDown' ? 1 : -1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const aparte = e.ctrlKey || e.metaKey;
      if (buscando && elegida === null && !aparte) abrirAlLlegar = true;
      else if (actual) activar(actual, aparte);
    } else if (e.key === 'Backspace' && !texto && tipo) {
      filtrar(null);
    }
  }

  function atajo(e: KeyboardEvent) {
    if (!esAtajo(e)) return;
    // El navegador también usa Ctrl+K (su barra de direcciones).
    e.preventDefault();
    if (!e.repeat) abierta = !abierta;
  }
</script>

<svelte:window onkeydown={atajo} />

{#snippet marcado(t: string)}
  {#each trozos(t, q) as x, i (i)}{#if x.marcado}<mark>{x.texto}</mark>{:else}{x.texto}{/if}{/each}
{/snippet}

{#snippet contenido(o: Opcion)}
  <Icono nombre={o.icono} tamano={17} />
  <span class="datos">
    <span class="titulo">
      {#if o.codigo}<span class="codigo">{@render marcado(o.codigo)}</span>{/if}
      <span class="nombre">{@render marcado(o.titulo)}</span>
    </span>
    {#if o.detalle}<span class="detalle">{@render marcado(o.detalle)}</span>{/if}
  </span>
  {#if o.estado}<span class="chapa {o.estado.tono}">{o.estado.texto}</span>{/if}
{/snippet}

<dialog
  bind:this={dialogo}
  aria-label="Buscar"
  onclose={() => (abierta = false)}
  onclick={(e) => e.target === dialogo && (abierta = false)}
>
  <div class="caja">
    <div class="arriba">
      <Icono nombre="search" />
      {#if tipo}
        <button
          class="filtro"
          type="button"
          aria-label="Quitar el filtro {TIPOS[tipo].nombre}"
          onclick={() => filtrar(null)}
        >
          {TIPOS[tipo].nombre}<Icono nombre="x" tamano={13} />
        </button>
      {/if}
      <input
        bind:this={campo}
        bind:value={texto}
        oninput={() => (elegida = null)}
        onkeydown={teclas}
        type="text"
        role="combobox"
        aria-label="Buscar"
        aria-expanded={todas.length > 0}
        aria-controls="{id}-lista"
        aria-autocomplete="list"
        aria-activedescendant={actual ? idDe(actual) : undefined}
        placeholder={tipo
          ? `Buscar en ${TIPOS[tipo].nombre.toLowerCase()}`
          : 'Máquina, n.º de orden, repuesto, pantalla…'}
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        enterkeyhint="go"
        maxlength="100"
      />
      <button class="cerrar" type="button" aria-label="Cerrar" onclick={() => (abierta = false)}>
        <Icono nombre="x" />
      </button>
    </div>

    {#if tipos.length > 1}
      <div class="tipos" role="group" aria-label="Buscar solo en">
        <button type="button" aria-pressed={tipo === null} onclick={() => filtrar(null)}>Todo</button>
        {#each tipos as t (t)}
          <button type="button" aria-pressed={tipo === t} onclick={() => filtrar(t)}>{TIPOS[t].nombre}</button>
        {/each}
      </div>
    {/if}

    <div class="lista" id="{id}-lista" role="listbox" aria-label="Resultados" aria-busy={buscando}>
      {#each grupos as g (g.clave)}
        <div role="group" aria-labelledby="{id}-g-{g.clave}">
          <div class="grupo" role="presentation">
            <span id="{id}-g-{g.clave}">{g.nombre}</span>
            {#if g.clave === 'recientes'}
              <button type="button" onclick={() => (recientes.borrar(), campo?.focus())}>Borrar</button>
            {/if}
          </div>
          {#each g.opciones as o (o.clave)}
            {#if o.href}
              <!-- eslint-disable svelte/no-navigation-without-resolve -- la dirección sale de resolve() -->
              <a
                id={idDe(o)}
                class="opcion"
                role="option"
                tabindex="-1"
                href={o.href}
                aria-selected={o === actual}
                onclick={(e) => pulsar(e, o)}
                onpointermove={() => (elegida = o.clave)}
              >
                {@render contenido(o)}
              </a>
              <!-- eslint-enable svelte/no-navigation-without-resolve -->
            {:else}
              <button
                id={idDe(o)}
                class="opcion"
                type="button"
                role="option"
                tabindex="-1"
                aria-selected={o === actual}
                onclick={(e) => pulsar(e, o)}
                onpointermove={() => (elegida = o.clave)}
              >
                {@render contenido(o)}
              </button>
            {/if}
          {/each}
        </div>
      {/each}
    </div>

    <div class="mensaje" role="status">
      {#if error}
        <p class="error">{error}</p>
      {:else if nadaQueEnsenar}
        <p>
          <strong>No hay nada que coincida con «{q}»{tipo ? ` en ${TIPOS[tipo].nombre.toLowerCase()}` : ''}.</strong>
        </p>
        <p class="muted">Prueba con menos palabras, con un código (TOR-04) o con el número de una orden (#128).</p>
        {#if tipo}<button class="btn peq" type="button" onclick={() => filtrar(null)}>Buscar en todo</button>{/if}
      {:else if buscando && todas.length === 0}
        <p class="muted">Buscando…</p>
      {:else if tipo && !q}
        <p class="muted">Escribe lo que buscas en {TIPOS[tipo].nombre.toLowerCase()}.</p>
      {/if}
    </div>

    <div class="pie" aria-hidden="true">
      <span><kbd>↑</kbd><kbd>↓</kbd> moverse</span>
      <span><kbd>Intro</kbd> abrir</span>
      <span><kbd>{teclasAtajo()[0]}</kbd><kbd>Intro</kbd> en otra pestaña</span>
      <span><kbd>Esc</kbd> cerrar</span>
    </div>
  </div>
</dialog>

<style>
  dialog {
    width: min(680px, calc(100vw - 32px));
    max-width: none;
    max-height: none;
    margin: 10vh auto auto;
    padding: 0;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--hoja);
    color: var(--text);
    box-shadow: var(--shadow-lg);
    overflow: hidden;
  }
  dialog::backdrop {
    background: rgb(15 23 42 / 0.45);
  }
  .caja {
    display: flex;
    flex-direction: column;
    max-height: min(620px, 78dvh);
  }
  .arriba {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 12px 14px 12px 16px;
    border-bottom: 1px solid var(--border);
    color: var(--muted);
  }
  .arriba :global(svg) {
    flex: none;
  }
  .arriba input {
    flex: 1;
    min-width: 0;
    border: 0;
    padding: 4px 0;
    font-size: 17px;
    color: var(--text);
  }
  .filtro,
  .cerrar {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    border: 0;
    border-radius: 6px;
    font: inherit;
    font-size: 13px;
    cursor: pointer;
    white-space: nowrap;
  }
  .filtro {
    padding: 2px 6px 2px 9px;
    background: var(--accent-soft);
    color: var(--link);
  }
  .cerrar {
    padding: 4px;
    background: transparent;
    color: var(--muted);
  }
  .cerrar:hover {
    background: var(--hover);
    color: var(--text);
  }
  .tipos {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    padding: 9px 16px;
    border-bottom: 1px solid var(--border);
    flex: none;
  }
  .tipos button {
    flex: none;
    padding: 2px 10px;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: transparent;
    color: var(--muted);
    font: inherit;
    font-size: 13px;
    cursor: pointer;
  }
  .tipos button:hover {
    color: var(--text);
    background: var(--hover);
  }
  .tipos button[aria-pressed='true'] {
    border-color: var(--accent);
    background: var(--accent-soft);
    color: var(--link);
  }
  button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }
  .lista {
    overflow-y: auto;
    padding: 0 8px;
    scroll-padding: 36px 0 8px;
  }
  .grupo {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 12px 10px 4px;
    font-size: 12.5px;
    font-weight: 600;
    color: var(--muted);
  }
  .grupo button {
    border: 0;
    background: transparent;
    color: var(--muted);
    font: inherit;
    font-weight: 450;
    cursor: pointer;
  }
  .grupo button:hover {
    color: var(--text);
    text-decoration: underline;
  }
  .opcion {
    display: flex;
    align-items: center;
    gap: 11px;
    width: 100%;
    padding: 7px 10px;
    border: 0;
    border-radius: 7px;
    background: transparent;
    color: var(--text);
    font: inherit;
    font-size: 14.5px;
    text-align: left;
    text-decoration: none;
    cursor: pointer;
  }
  .opcion > :global(svg) {
    flex: none;
    color: var(--muted);
  }
  .opcion[aria-selected='true'] {
    background: var(--accent-soft);
  }
  .opcion[aria-selected='true'] > :global(svg) {
    color: var(--link);
  }
  .opcion .chapa {
    flex: none;
  }
  .datos {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: baseline;
    gap: 10px;
  }
  .titulo {
    display: flex;
    align-items: baseline;
    gap: 8px;
    min-width: 0;
    flex: 0 1 auto;
  }
  .codigo {
    flex: none;
  }
  .nombre,
  .detalle {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .detalle {
    flex: 1 1 30%;
    min-width: 0;
    font-size: 13px;
    color: var(--muted);
  }
  mark {
    background: none;
    color: inherit;
    font-weight: 700;
    text-decoration: underline;
    text-decoration-color: var(--accent);
    text-decoration-thickness: 2px;
    text-underline-offset: 3px;
  }
  .mensaje {
    padding: 0 18px;
  }
  .mensaje:not(:has(*)) {
    padding: 4px;
  }
  .mensaje p {
    margin: 14px 0 6px;
    overflow-wrap: anywhere;
  }
  .mensaje p:last-child,
  .mensaje .btn {
    margin-bottom: 16px;
  }
  .pie {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 18px;
    padding: 9px 18px;
    border-top: 1px solid var(--border);
    font-size: 12.5px;
    color: var(--muted);
  }
  kbd {
    display: inline-block;
    margin-right: 3px;
    padding: 0 5px;
    border: 1px solid var(--border);
    border-radius: 4px;
    background: var(--panel-2);
    font: inherit;
    font-size: 11.5px;
  }
  @media (max-width: 720px) {
    dialog {
      width: 100vw;
      height: 100dvh;
      margin: 0;
      border: 0;
      border-radius: 0;
    }
    .caja {
      height: 100%;
      max-height: none;
    }
    /* En una sola fila que se desplaza con el dedo: el sitio es para los resultados. */
    .tipos {
      flex-wrap: nowrap;
      overflow-x: auto;
      scrollbar-width: none;
    }
    .opcion {
      padding-block: 9px;
    }
    /* El detalle, debajo del nombre: al lado no cabe. */
    .datos {
      flex-direction: column;
      align-items: stretch;
      gap: 1px;
    }
    .detalle {
      flex: none;
    }
  }
  @media (max-width: 720px), (pointer: coarse) {
    .pie {
      display: none;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    dialog[open] {
      animation: aparecer 0.12s ease-out;
    }
    @keyframes aparecer {
      from {
        opacity: 0;
        transform: translateY(-6px);
      }
    }
  }
  @media print {
    dialog {
      display: none;
    }
  }
</style>
