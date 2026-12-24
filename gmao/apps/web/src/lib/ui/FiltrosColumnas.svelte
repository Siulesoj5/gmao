<script lang="ts" generics="T">
  import { tick } from 'svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CampoFecha from './CampoFecha.svelte';
  import { opciones, resumenFiltro, sentidos } from './columnas.ts';
  import type { ListaColumnas } from './columnas.svelte.ts';
  import { colocar, menu } from './menu.svelte.ts';

  /**
   * Va una vez encima de cada lista con CabeceraColumna: los filtros puestos (cada uno se quita con su equis) y el menú
   * de la columna abierta, para ordenar y para marcar qué valores se ven o poner desde y hasta. En el móvil las tablas
   * no tienen cabecera: un botón enseña las columnas y abre el mismo menú.
   */
  let {
    lista,
    filas,
    enFila = false,
  }: {
    lista: ListaColumnas<T>;
    /** Las filas antes de los filtros por columna, para saber qué valores hay y cuántas tiene cada uno. */
    filas: readonly T[];
    /** Dentro de una fila de herramientas que ya existe: los filtros van detrás de lo que haya, sin mover la lista. */
    enFila?: boolean;
  } = $props();

  const MUCHAS = 8;
  let caja = $state<HTMLElement>();
  let busca = $state('');
  const abierta = $derived(lista.abierto?.columna ?? '');
  const c = $derived(lista.columnas[abierta]);
  const filtro = $derived(lista.filtro(abierta));
  const rango = $derived(c?.tipo === 'numero' || c?.tipo === 'fecha');
  const valores = $derived(c && !rango ? opciones(c, lista.filtrar(filas, abierta), filtro.valores) : []);
  const vistos = $derived(
    valores.filter((o) => o.texto.toLocaleLowerCase('es').includes(busca.trim().toLocaleLowerCase('es'))),
  );

  // Al abrirse: dentro de la pantalla y con el foco en la primera opción.
  $effect(() => {
    const a = lista.abierto;
    const el = caja;
    if (!a || !el) return;
    busca = '';
    void tick().then(() => {
      const r = el.getBoundingClientRect();
      const p = colocar(a.x, a.y, r.width, r.height, innerWidth, innerHeight, a.y - 30);
      el.style.left = `${p.left}px`;
      el.style.top = `${p.top}px`;
      el.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    });
  });
  // Al salir de la página o cambiar de vista no se queda abierto.
  $effect(() => () => lista.cerrar(false));

  /** Fuera del menú, de su flecha (que lo cierra ella) y del calendario que abren sus fechas. */
  function fuera(e: Event) {
    const t = e.target as Element;
    if (!lista.abierto || caja?.contains(t) || t.closest?.('[data-columna], .calendario-propio')) return;
    lista.cerrar(false);
  }
  function ordenarPor(desc: boolean) {
    const o = lista.orden;
    if (o?.columna === abierta && o.desc === desc) lista.quitarOrden();
    else lista.ordenarPor(abierta, desc);
    lista.cerrar();
  }
  const numeroDe = (e: Event) => {
    const v = (e.currentTarget as HTMLInputElement).value;
    return v === '' ? null : Number(v);
  };

  function elegirColumna(b: HTMLElement) {
    const r = b.getBoundingClientRect();
    menu.abrir(
      r.left,
      r.bottom + 4,
      Object.entries(lista.columnas).map(([k, x]) => ({
        texto: x.nombre,
        pista: lista.filtrada(k) ? resumenFiltro(x, lista.filtro(k)) : undefined,
        icono: lista.filtrada(k)
          ? ('filter' as const)
          : lista.orden?.columna === k
            ? lista.orden.desc
              ? ('arrow-down' as const)
              : ('arrow-up' as const)
            : undefined,
        hacer: () => lista.abrir(k, b),
      })),
      { volver: b },
    );
  }
</script>

<svelte:window onpointerdowncapture={fuera} onwheel={fuera} />

<div class="filtros-columnas" class:vacia={!lista.filtradas.length} class:en-fila={enFila}>
  <button type="button" class="btn peq movil" onclick={(e) => elegirColumna(e.currentTarget)}>
    <Icono nombre="arrow-up-down" tamano={14} />Ordenar y filtrar
  </button>
  {#each lista.filtradas as k (k)}
    {@const col = lista.columnas[k]!}
    <span class="puesto">
      <span>{col.nombre}: {resumenFiltro(col, lista.filtro(k))}</span>
      <button
        type="button"
        aria-label="Quitar el filtro de {col.nombre.toLowerCase()}"
        onclick={() => lista.filtrarPor(k, {})}
      >
        <Icono nombre="x" tamano={14} />
      </button>
    </span>
  {/each}
  {#if lista.filtradas.length > 1}
    <button type="button" class="btn sutil peq" onclick={() => lista.quitarFiltros()}>Quitar todos</button>
  {/if}
</div>

{#if c}
  <div
    class="menu-columna"
    role="dialog"
    aria-label="Ordenar y filtrar por {c.nombre.toLowerCase()}"
    tabindex="-1"
    bind:this={caja}
    onkeydown={(e) => {
      if (e.key === 'Escape') lista.cerrar();
    }}
  >
    {#each sentidos(c) as texto, i (i)}
      {@const puesta = lista.orden?.columna === abierta && lista.orden.desc === (i === 1)}
      <button type="button" class="opcion" class:puesta aria-pressed={puesta} onclick={() => ordenarPor(i === 1)}>
        <Icono nombre={i ? 'arrow-down' : 'arrow-up'} tamano={15} />{texto}
        {#if puesta}<span class="derecha"><Icono nombre="check" tamano={15} /></span>{/if}
      </button>
    {/each}
    {#if !c.sinFiltro}
      <hr />
      <span class="titulo">Mostrar</span>
      {#if rango}
        <div class="rango">
          {#if c.tipo === 'fecha'}
            <label>
              <span>Desde</span>
              <CampoFecha
                value={String(filtro.desde ?? '')}
                cambiar={(v) => lista.filtrarPor(abierta, { ...filtro, desde: v })}
              />
            </label>
            <label>
              <span>Hasta</span>
              <CampoFecha
                value={String(filtro.hasta ?? '')}
                cambiar={(v) => lista.filtrarPor(abierta, { ...filtro, hasta: v })}
              />
            </label>
          {:else}
            <label>
              <span>Desde{c.unidad ? ` (${c.unidad})` : ''}</span>
              <input
                type="number"
                step="any"
                value={filtro.desde ?? ''}
                oninput={(e) => lista.filtrarPor(abierta, { ...filtro, desde: numeroDe(e) })}
              />
            </label>
            <label>
              <span>Hasta{c.unidad ? ` (${c.unidad})` : ''}</span>
              <input
                type="number"
                step="any"
                value={filtro.hasta ?? ''}
                oninput={(e) => lista.filtrarPor(abierta, { ...filtro, hasta: numeroDe(e) })}
              />
            </label>
          {/if}
        </div>
      {:else}
        {#if valores.length > MUCHAS}
          <input class="busca" type="search" placeholder="Buscar" aria-label="Buscar un valor" bind:value={busca} />
        {/if}
        <div class="valores">
          {#each vistos as o (o.texto)}
            <label class="opcion">
              <input
                type="checkbox"
                checked={filtro.valores?.includes(o.texto) ?? false}
                onchange={(e) => lista.marcar(abierta, o.texto, e.currentTarget.checked)}
              />
              <span class="texto" title={o.texto}>{o.texto}</span>
              <span class="derecha">{o.n}</span>
            </label>
          {:else}<p class="muted nada">Ninguno.</p>{/each}
        </div>
      {/if}
    {/if}
    {#if lista.filtrada(abierta)}
      <hr />
      <button
        type="button"
        class="opcion"
        onclick={() => {
          lista.filtrarPor(abierta, {});
          lista.cerrar();
        }}
      >
        <Icono nombre="x" tamano={15} />Quitar el filtro
      </button>
    {/if}
  </div>
{/if}

<style>
  .filtros-columnas {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin: 0 0 14px;
  }
  .vacia {
    display: none;
  }
  .en-fila {
    margin: 0;
  }
  .movil {
    display: none;
  }
  .puesto {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: 30px;
    max-width: 100%;
    padding: 2px 4px 2px 10px;
    border: 1px solid var(--accent);
    border-radius: 7px;
    color: var(--link);
    font-size: 13.5px;
  }
  .puesto button {
    display: inline-flex;
    padding: 4px;
    border: 0;
    border-radius: 5px;
    background: transparent;
    color: inherit;
    cursor: pointer;
  }
  .puesto button:hover {
    background: var(--accent-soft);
  }
  .menu-columna {
    position: fixed;
    z-index: 900;
    width: 280px;
    max-width: calc(100vw - 16px);
    padding: 5px;
    background: var(--hoja);
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: 9px;
    box-shadow: var(--shadow-lg);
    font-size: 14px;
    outline: none;
  }
  .opcion {
    display: flex;
    align-items: center;
    gap: 9px;
    box-sizing: border-box;
    width: 100%;
    padding: 6px 10px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .opcion:hover,
  .opcion:focus-visible {
    background: var(--hover);
    outline: none;
  }
  .opcion :global(svg) {
    flex: none;
    color: var(--muted);
  }
  .opcion.puesta,
  .opcion.puesta :global(svg) {
    color: var(--link);
  }
  .opcion input {
    flex: none;
    margin: 0;
  }
  .texto {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .derecha {
    display: inline-flex;
    margin-left: auto;
    padding-left: 8px;
    color: var(--muted);
    font-size: 12.5px;
  }
  .valores {
    max-height: min(260px, 40vh);
    overflow-y: auto;
  }
  .titulo {
    display: block;
    padding: 8px 10px 3px;
    font-size: 11.5px;
    font-weight: 650;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .busca {
    box-sizing: border-box;
    width: calc(100% - 16px);
    margin: 4px 8px 6px;
  }
  .rango {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    padding: 4px 10px 8px;
  }
  .rango label {
    display: grid;
    gap: 4px;
    min-width: 0;
    font-size: 13px;
    color: var(--muted);
  }
  .rango :global(input) {
    box-sizing: border-box;
    width: 100%;
    min-width: 0;
  }
  .nada {
    margin: 6px 10px;
  }
  hr {
    border: 0;
    border-top: 1px solid var(--border);
    margin: 5px 4px;
  }
  @media (max-width: 720px) {
    .vacia {
      display: flex;
    }
    .movil {
      display: inline-flex;
    }
  }
</style>
