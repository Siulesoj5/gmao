<script lang="ts">
  import type { HTMLInputAttributes } from 'svelte/elements';
  import { contiene, normalizar } from './texto.ts';

  /**
   * Un texto libre que propone lo que ya se ha escrito otras veces (fabricantes, modelos, puestos…). Se puede poner
   * algo nuevo, pero si es lo mismo con otras mayúsculas o tildes se queda como estaba, para no tener dos versiones.
   */
  let {
    valor = $bindable(''),
    opciones = [],
    otros = {},
    ...resto
  }: {
    valor?: string;
    opciones?: readonly string[];
    /** Otras formas de llamar a cada opción: se encuentra por ellas y, al salir, queda la opción. */
    otros?: Readonly<Record<string, readonly string[]>>;
  } & Omit<HTMLInputAttributes, 'value'> = $props();
  const id = $props.id();
  const MAX = 8;
  let abierto = $state(false);
  let marcada = $state(-1);
  let sitio = $state({ left: 0, top: 0, width: 0 });
  let campo = $state<HTMLInputElement>();
  const lista = $derived(
    opciones
      .filter((o) => o !== valor && (!normalizar(valor) || contiene([o, ...(otros[o] ?? [])].join(' '), valor)))
      .slice(0, MAX),
  );
  const visible = $derived(abierto && lista.length > 0);

  function abrir() {
    const r = campo?.getBoundingClientRect();
    if (!r) return;
    sitio = { left: r.left, top: r.bottom + 4, width: Math.max(r.width, 180) };
    marcada = -1;
    abierto = true;
  }
  function elegir(o: string) {
    valor = o;
    abierto = false;
  }
  function salir() {
    abierto = false;
    const t = (valor ?? '').trim();
    const n = normalizar(t);
    const igual = n && !opciones.includes(t) ? opciones.find((o) => normalizar(o) === n) : undefined;
    const otra = n ? Object.keys(otros).find((o) => otros[o]!.some((x) => normalizar(x) === n)) : undefined;
    valor = otra ?? igual ?? t;
  }
  function teclas(e: KeyboardEvent) {
    const elegida = visible ? lista[marcada] : undefined;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!visible) return abrir();
      e.preventDefault();
      marcada = (marcada + (e.key === 'ArrowDown' ? 1 : -1) + lista.length) % lista.length;
    } else if (e.key === 'Enter' && elegida) {
      e.preventDefault();
      elegir(elegida);
    } else if (e.key === 'Escape' && visible) {
      e.stopPropagation();
      abierto = false;
    }
  }
</script>

<svelte:window onscrollcapture={() => (abierto = false)} onresize={() => (abierto = false)} />

<span class="sugerido">
  <input
    {...resto}
    type="text"
    role="combobox"
    autocomplete="off"
    aria-expanded={visible}
    aria-controls={id}
    aria-autocomplete="list"
    aria-activedescendant={visible && marcada >= 0 ? `${id}-${marcada}` : undefined}
    bind:this={campo}
    bind:value={valor}
    onfocus={abrir}
    oninput={abrir}
    onblur={salir}
    onkeydown={teclas}
  />
  {#if visible}
    <span
      class="lista"
      role="listbox"
      {id}
      aria-label="Ya usados"
      style:left="{sitio.left}px"
      style:top="{sitio.top}px"
      style:width="{sitio.width}px"
    >
      {#each lista as o, i (o)}
        <span
          class="opcion"
          class:marcada={i === marcada}
          role="option"
          id="{id}-{i}"
          tabindex="-1"
          aria-selected={i === marcada}
          onpointerdown={(e) => {
            e.preventDefault();
            elegir(o);
          }}
        >
          {o}
        </span>
      {/each}
    </span>
  {/if}
</span>

<style>
  /* Dentro de un .campo, el primer nivel de <span> es la etiqueta, pequeña y en gris: aquí no. */
  .sugerido {
    display: block;
    font-size: 1rem;
    color: var(--text);
    min-width: 0;
  }
  input {
    width: 100%;
    min-width: 0;
  }
  .lista {
    position: fixed;
    z-index: 1000;
    display: block;
    padding: 5px;
    background: var(--panel);
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: 9px;
    box-shadow: 0 10px 28px rgb(15 23 42 / 0.16);
    font-size: 14px;
  }
  .opcion {
    display: block;
    padding: 6px 10px;
    border-radius: 6px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
  }
  .opcion:hover,
  .marcada {
    background: var(--panel-2);
  }
</style>
