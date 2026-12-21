<script lang="ts">
  import Icono from '#lib/features/marco/Icono.svelte';
  import {
    colocar,
    entradaCrear,
    esTitulo,
    filtrar,
    limpiar,
    menu,
    subopciones,
    type EntradaLimpia,
    type OpcionMenu,
  } from './menu.svelte.ts';
  import { avisos } from './toast.svelte.ts';

  /**
   * El menú abierto (clic derecho o desplegable) y sus submenús. Se cierra al pulsar fuera, con Escape, al desplazar la
   * página o al cambiar de ventana. Con el teclado: flechas para moverse, Intro para elegir, → abre un submenú y ← lo
   * cierra.
   */
  interface Nivel {
    entradas: EntradaLimpia[];
    x: number;
    y: number;
    ancho?: number;
    desde?: DOMRect;
  }
  const esPie = (o: EntradaLimpia): o is OpcionMenu => o !== 'raya' && !esTitulo(o) && o.pie !== undefined;
  let subs = $state<Nivel[]>([]);
  let abiertoEn = $state<number[]>([]);
  const visibles = $derived.by(() => {
    const a = menu.abierto;
    if (!a) return [];
    const lista = a.buscar ? filtrar(a.entradas, menu.texto) : a.entradas;
    return a.crear ? limpiar([...lista, ...entradaCrear(a.crear, a.entradas, menu.texto)]) : lista;
  });
  const niveles = $derived<Nivel[]>(menu.abierto ? [{ ...menu.abierto, entradas: visibles }, ...subs] : []);
  let casilla = $state<HTMLInputElement>();
  const els: HTMLElement[] = $state([]);
  let espera: ReturnType<typeof setTimeout> | undefined;

  $effect(() => {
    if (!menu.abierto) {
      subs = [];
      abiertoEn = [];
    }
  });

  // Dentro de la pantalla; los submenús, a la derecha de su opción (o a la izquierda si no caben). Al abrirse, el foco
  // va a la opción marcada (la elegida de un desplegable) o a la primera.
  $effect(() => {
    niveles.forEach((n, i) => {
      const el = els[i];
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (n.desde) {
        const x = n.desde.right + r.width + 4 > innerWidth ? n.desde.left - r.width - 4 : n.desde.right + 4;
        const p = colocar(x, n.desde.top - 6, r.width, r.height, innerWidth, innerHeight);
        el.style.left = `${p.left}px`;
        el.style.top = `${p.top}px`;
      } else {
        const p = colocar(n.x, n.y, r.width, r.height, innerWidth, innerHeight, n.y - (menu.abierto?.ancho ? 40 : 0));
        el.style.left = `${p.left}px`;
        el.style.top = `${p.top}px`;
      }
    });
  });
  $effect(() => {
    if (!menu.abierto || !els[0]) return;
    const b = els[0].querySelector<HTMLButtonElement>('button[aria-checked="true"]:not(:disabled)');
    if (menu.abierto.buscar) {
      // Que no baile de sitio al ir filtrando. Con el dedo no se abre el teclado hasta que se toca la casilla.
      els[0].style.minHeight = `${els[0].getBoundingClientRect().height}px`;
      if (!matchMedia('(pointer: coarse)').matches) casilla?.focus({ preventScroll: true });
    } else (b ?? els[0].querySelector<HTMLButtonElement>('button:not(:disabled)'))?.focus({ preventScroll: true });
    b?.scrollIntoView({ block: 'nearest' });
  });

  function abrirSub(nivel: number, i: number, b: HTMLElement, foco = false) {
    const o = niveles[nivel]!.entradas[i] as OpcionMenu;
    subs = [...subs.slice(0, nivel), { entradas: subopciones(o), x: 0, y: 0, desde: b.getBoundingClientRect() }];
    abiertoEn = [...abiertoEn.slice(0, nivel), i];
    if (foco) queueMicrotask(() => els[nivel + 1]?.querySelector<HTMLButtonElement>('button')?.focus());
  }
  const estaAbierto = (nivel: number, i: number) => subs.length > nivel && abiertoEn[nivel] === i;

  async function elegir(nivel: number, i: number, b: HTMLElement) {
    const o = niveles[nivel]!.entradas[i] as OpcionMenu;
    if (o.opciones) return abrirSub(nivel, i, b, true);
    try {
      await menu.elegir(o);
    } catch (e) {
      avisos.error(e instanceof Error ? e.message : 'No se ha podido hacer');
    }
  }

  function encima(nivel: number, i: number, b: HTMLElement, e: PointerEvent) {
    if (e.pointerType === 'touch') return;
    clearTimeout(espera);
    espera = setTimeout(() => {
      const o = niveles[nivel]?.entradas[i];
      if (o && o !== 'raya' && !esTitulo(o) && o.opciones) {
        if (!estaAbierto(nivel, i)) abrirSub(nivel, i, b);
      } else if (subs.length > nivel) subs = subs.slice(0, nivel);
    }, 120);
  }

  function teclas(e: KeyboardEvent, nivel: number) {
    const botones = [...(els[nivel]?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])];
    const en = botones.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault();
      menu.cerrar();
    } else if (e.key === 'ArrowUp' && nivel === 0 && en === 0 && casilla) {
      e.preventDefault();
      casilla.focus();
    } else if (e.target === casilla && e.key === 'Enter') {
      // Intro elige la primera que cumple lo escrito.
      e.preventDefault();
      if (menu.texto.trim() && botones[0]?.dataset.pie !== 'tabla') botones[0]?.click();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const paso = e.key === 'ArrowDown' ? 1 : -1;
      botones[(Math.max(en, paso > 0 ? -1 : 0) + paso + botones.length) % botones.length]?.focus();
    } else if (e.target === casilla) {
      return;
    } else if (e.key === 'ArrowRight' && en >= 0) {
      const b = botones[en]!;
      const i = Number(b.dataset.i);
      const o = niveles[nivel]!.entradas[i];
      if (o && o !== 'raya' && !esTitulo(o) && o.opciones) {
        e.preventDefault();
        abrirSub(nivel, i, b, true);
      }
    } else if (e.key === 'ArrowLeft' && nivel > 0) {
      e.preventDefault();
      subs = subs.slice(0, nivel - 1);
      els[nivel - 1]?.querySelector<HTMLButtonElement>('button[aria-expanded="true"]')?.focus();
    } else if (casilla && nivel === 0 && (e.key === 'Backspace' || (e.key.length === 1 && /\S/.test(e.key)))) {
      // Escribir sigue la búsqueda aunque se haya bajado a las opciones.
      if (!e.ctrlKey && !e.metaKey && !e.altKey) casilla.focus();
    } else if (e.key.length === 1 && /\S/.test(e.key)) {
      // Una letra salta a la siguiente opción que empieza por ella, como en un desplegable.
      const l = e.key.toLocaleLowerCase('es');
      const resto = [...botones.slice(en + 1), ...botones.slice(0, en + 1)];
      resto.find((b) => b.textContent?.trim().toLocaleLowerCase('es').startsWith(l))?.focus();
    }
  }

  // En el móvil, el teclado de la casilla cambia el tamaño de la ventana y la desplaza: no es motivo para cerrar.
  const moverse = () => {
    if (menu.abierto && document.activeElement !== casilla) menu.abierto = null;
  };

  function fuera(e: Event) {
    if (!menu.abierto || els.some((el) => el?.contains(e.target as Node))) return;
    // Pulsar otra vez el desplegable que lo abrió lo cierra (lo hace él).
    if (menu.abierto.volver?.contains(e.target as Node)) return;
    menu.abierto = null;
  }
</script>

<svelte:window
  onpointerdowncapture={fuera}
  onscroll={moverse}
  onblur={() => menu.abierto && (menu.abierto = null)}
  onresize={moverse}
/>

{#snippet opcion(nivel: number, o: OpcionMenu, i: number)}
  <button
    type="button"
    role={o.marcada === undefined ? 'menuitem' : 'menuitemradio'}
    aria-checked={o.marcada}
    aria-haspopup={o.opciones ? 'menu' : undefined}
    aria-expanded={o.opciones ? estaAbierto(nivel, i) : undefined}
    disabled={o.desactivada}
    class:peligro={o.peligro}
    class:abierto={o.opciones && estaAbierto(nivel, i)}
    data-i={i}
    data-pie={o.pie}
    onclick={(e) => elegir(nivel, i, e.currentTarget)}
    onpointerover={(e) => encima(nivel, i, e.currentTarget, e)}
  >
    {#if o.icono}<Icono nombre={o.icono} tamano={15} />{:else}<span class="hueco"></span>{/if}
    <span class="texto">{o.texto}</span>
    {#if o.pista}<span class="pista">{o.pista}</span>{/if}
    {#if o.marcada}<Icono nombre="check" tamano={15} />{/if}
    {#if o.opciones}<Icono nombre="chevron-right" tamano={14} />{/if}
  </button>
{/snippet}

{#each niveles as n, nivel (nivel)}
  <div
    class="menu-propio"
    role="menu"
    tabindex="-1"
    style:min-width={n.ancho ? `${n.ancho}px` : undefined}
    style:left="-9999px"
    style:top="0px"
    bind:this={els[nivel]}
    onkeydown={(e) => teclas(e, nivel)}
    oncontextmenu={(e) => e.preventDefault()}
  >
    {#if nivel === 0 && menu.abierto?.buscar}
      <input
        class="buscar"
        type="text"
        role="searchbox"
        placeholder="Escribe para buscar"
        aria-label="Buscar en la lista"
        autocomplete="off"
        maxlength="120"
        bind:this={casilla}
        bind:value={menu.texto}
      />
      {#if visibles.every((e) => e === 'raya' || esTitulo(e) || e.pie)}
        <span class="nada">{menu.texto.trim() ? 'No hay ninguna que se llame así' : 'La lista está vacía'}</span>
      {/if}
    {/if}
    {#each n.entradas as o, i (i)}
      {#if o === 'raya'}
        <hr />
      {:else if esTitulo(o)}
        <span class="titulo">{o.titulo}</span>
      {:else}
        {#if !o.pie}{@render opcion(nivel, o, i)}{/if}
      {/if}
    {/each}
    {#if n.entradas.some(esPie)}
      <div class="pie">
        {#each n.entradas as o, i (i)}{#if esPie(o)}{@render opcion(nivel, o, i)}{/if}{/each}
      </div>
    {/if}
  </div>
{/each}

<style>
  .menu-propio {
    position: fixed;
    z-index: 1000;
    min-width: 200px;
    max-width: min(420px, calc(100vw - 16px));
    max-height: min(420px, calc(100vh - 16px));
    overflow-y: auto;
    padding: 5px;
    background: var(--panel);
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: 9px;
    box-shadow:
      0 10px 28px rgb(15 23 42 / 0.16),
      0 2px 6px rgb(15 23 42 / 0.08);
    font-size: 14px;
    outline: none;
  }
  .buscar {
    position: sticky;
    top: -5px;
    z-index: 1;
    display: block;
    width: calc(100% + 10px);
    margin: -5px -5px 5px;
    padding: 10px 14px;
    border: 0;
    border-bottom: 1px solid var(--border);
    border-radius: 0;
    background: var(--panel);
    color: inherit;
    font: inherit;
    outline: none;
  }
  .nada {
    display: block;
    padding: 6px 10px;
    color: var(--muted);
  }
  button {
    display: flex;
    align-items: center;
    gap: 9px;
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
  button :global(svg) {
    flex: none;
    color: var(--muted);
  }
  button:hover,
  button:focus-visible,
  button:focus,
  button.abierto {
    background: var(--panel-2);
    outline: none;
  }
  button[aria-checked='true'] {
    color: var(--link);
    font-weight: 550;
  }
  button[aria-checked='true'] :global(svg) {
    color: var(--link);
  }
  button:disabled {
    color: var(--muted);
    cursor: default;
    background: transparent;
  }
  /* «Añadir…» y el acceso a la tabla se ven siempre, aunque la lista sea larga. */
  .pie {
    position: sticky;
    bottom: -5px;
    margin: 5px -5px -5px;
    padding: 5px;
    border-top: 1px solid var(--border);
    background: var(--panel);
  }
  .peligro,
  .peligro :global(svg) {
    color: var(--danger);
  }
  .hueco {
    width: 15px;
    flex: none;
  }
  .texto {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .pista {
    color: var(--muted);
    font-size: 12.5px;
    margin-left: 12px;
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
  hr {
    border: 0;
    border-top: 1px solid var(--border);
    margin: 5px 4px;
  }
</style>
