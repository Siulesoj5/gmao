<script lang="ts">
  import Icono from '#lib/features/marco/Icono.svelte';
  import { cuadricula, DIAS_SEMANA, mesDe, MESES, moverMes } from './selector-fecha.ts';
  import { fechaLocal } from './formato.ts';
  import { colocar } from './menu.svelte.ts';

  /**
   * El calendario propio de todos los campos de fecha del programa (con el ratón y con Intro, espacio o Alt+↓). El
   * campo sigue siendo el de siempre: al elegir un día se pone su valor y se lanzan `input` y `change`. Se puede seguir
   * escribiendo la fecha a mano. En las pantallas táctiles se deja el del móvil.
   */
  let campo = $state<HTMLInputElement | null>(null);
  let caja = $state<HTMLDivElement>();
  let anio = $state(2026);
  let mes = $state(0);
  let valor = $state('');
  let pos = $state({ left: -9999, top: 0 });
  const hoy = $derived(campo ? fechaLocal() : '');
  // Los campos propios (CampoFecha.svelte) llevan el valor y los límites en data-fecha, data-min y data-max.
  const propio = (c: HTMLInputElement) => c.dataset.fecha !== undefined;
  const valorDe = (c: HTMLInputElement) => (propio(c) ? (c.dataset.fecha ?? '') : c.value);
  const limites = (c: HTMLInputElement) => (propio(c) ? [c.dataset.min ?? '', c.dataset.max ?? ''] : [c.min, c.max]);
  const dias = $derived(campo ? cuadricula(anio, mes, valor, hoy, ...(limites(campo) as [string, string])) : []);
  const tactil = () => matchMedia('(pointer: coarse)').matches;
  const esFecha = (t: EventTarget | null): HTMLInputElement | null => {
    const el = (t as Element | null)?.closest?.('input[type=date], input[data-fecha]');
    return el instanceof HTMLInputElement && !el.disabled && !el.readOnly ? el : null;
  };

  function cerrar() {
    campo = null;
  }
  function poner(v: string) {
    valor = v;
    if (campo && propio(campo)) {
      campo.dispatchEvent(new CustomEvent('fecha', { detail: v }));
      return;
    }
    if (!campo || campo.value === v) return;
    campo.value = v;
    campo.dispatchEvent(new Event('input', { bubbles: true }));
    campo.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function colocarCaja() {
    if (!caja || !campo) return;
    const r = campo.getBoundingClientRect();
    pos = colocar(r.left, r.bottom + 6, caja.offsetWidth, caja.offsetHeight, innerWidth, innerHeight, r.top);
  }
  function abrir(input: HTMLInputElement) {
    campo = input;
    valor = valorDe(input);
    [anio, mes] = mesDe(valor, fechaLocal());
    requestAnimationFrame(colocarCaja);
  }
  const mover = (n: number) => ([anio, mes] = moverMes(anio, mes, n));

  function onmousedown(e: MouseEvent) {
    if (caja?.contains(e.target as Node)) return e.preventDefault(); // el foco se queda en el campo
    const input = esFecha(e.target);
    if (input && (!tactil() || propio(input)) && e.button === 0) {
      e.preventDefault(); // sin el calendario del navegador
      if (campo === input) return cerrar();
      input.focus({ preventScroll: true });
      return abrir(input);
    }
    cerrar();
  }
  function onclick(e: MouseEvent) {
    const input = esFecha(e.target);
    if (input && (!tactil() || propio(input))) e.preventDefault();
  }
  function onkeydown(e: KeyboardEvent) {
    if (campo && e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      return cerrar();
    }
    const input = esFecha(e.target);
    // En los campos propios se puede escribir: el calendario se abre con Alt+↓ o F4.
    const abre =
      !!input &&
      (propio(input)
        ? (e.altKey && e.key === 'ArrowDown') || e.key === 'F4'
        : !tactil() && (e.key === 'Enter' || e.key === ' ' || (e.altKey && e.key === 'ArrowDown')));
    if (input && abre) {
      e.preventDefault();
      abrir(input);
    } else if (input && e.key === 'Tab') cerrar();
  }

  $effect(() => {
    const op = { capture: true };
    const alDesplazar = (e: Event) => campo && !caja?.contains(e.target as Node) && colocarCaja();
    document.addEventListener('mousedown', onmousedown, op);
    document.addEventListener('click', onclick, op);
    document.addEventListener('keydown', onkeydown, op);
    document.addEventListener('scroll', alDesplazar, op);
    addEventListener('resize', cerrar);
    // Si el campo desaparece (se cierra el formulario), fuera el calendario.
    const obs = new MutationObserver(() => campo && !campo.isConnected && cerrar());
    obs.observe(document.body, { childList: true, subtree: true });
    return () => {
      document.removeEventListener('mousedown', onmousedown, op);
      document.removeEventListener('click', onclick, op);
      document.removeEventListener('keydown', onkeydown, op);
      document.removeEventListener('scroll', alDesplazar, op);
      removeEventListener('resize', cerrar);
      obs.disconnect();
    };
  });
</script>

{#if campo}
  <div
    class="calendario-propio"
    bind:this={caja}
    role="dialog"
    aria-label="Elegir la fecha"
    style:left="{pos.left}px"
    style:top="{pos.top}px"
    onwheel={(e) => {
      e.preventDefault();
      mover(e.deltaY > 0 ? 1 : -1);
    }}
  >
    <div class="cabeza">
      <button type="button" class="flecha" aria-label="Mes anterior" onclick={() => mover(-1)}>
        <Icono nombre="chevron-left" tamano={16} />
      </button>
      <span class="mes">{MESES[mes]} <span class="muted">{anio}</span></span>
      <button type="button" class="flecha" aria-label="Mes siguiente" onclick={() => mover(1)}>
        <Icono nombre="chevron-right" tamano={16} />
      </button>
    </div>
    <div class="semana">
      {#each DIAS_SEMANA as d (d)}<span>{d}</span>{/each}
    </div>
    <div class="dias">
      {#each dias as d (d.fecha)}
        <button
          type="button"
          class="dia"
          class:fuera={d.fuera}
          class:hoy={d.hoy}
          class:elegido={d.elegido}
          class:findesemana={d.findesemana}
          disabled={d.noVale}
          aria-label={d.fecha}
          aria-pressed={d.elegido}
          onclick={() => {
            poner(d.fecha);
            cerrar();
          }}
        >
          {d.dia}
        </button>
      {/each}
    </div>
    <div class="pie">
      {#if campo.required}<span></span>{:else}
        <button
          type="button"
          class="enlace"
          onclick={() => {
            poner('');
            cerrar();
          }}
        >
          Borrar
        </button>
      {/if}
      <button
        type="button"
        class="enlace fuerte"
        onclick={() => {
          poner(hoy);
          cerrar();
        }}
      >
        Hoy
      </button>
    </div>
  </div>
{/if}

<style>
  .calendario-propio {
    position: fixed;
    z-index: 1000;
    width: 264px;
    padding: 10px;
    background: var(--panel);
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: 10px;
    box-shadow:
      0 10px 28px rgb(15 23 42 / 0.16),
      0 2px 6px rgb(15 23 42 / 0.08);
    font-size: 13.5px;
  }
  .cabeza {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 6px;
  }
  .mes {
    font-weight: 650;
  }
  .mes::first-letter {
    text-transform: uppercase;
  }
  .flecha {
    border: 0;
    background: transparent;
    color: var(--muted);
    border-radius: 6px;
    padding: 4px;
    display: inline-flex;
    cursor: pointer;
  }
  .flecha:hover {
    background: var(--panel-2);
    color: var(--text);
  }
  .semana,
  .dias {
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    gap: 2px;
    text-align: center;
  }
  .semana span {
    font-size: 11.5px;
    font-weight: 600;
    color: var(--muted);
    padding: 4px 0;
  }
  .dia {
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    height: 32px;
    border-radius: 7px;
    cursor: pointer;
    font-variant-numeric: tabular-nums;
  }
  .dia:hover {
    background: var(--panel-2);
  }
  .dia.findesemana {
    color: var(--muted);
  }
  .dia.fuera {
    color: var(--muted);
    opacity: 0.5;
  }
  .dia.hoy {
    box-shadow: inset 0 0 0 1px var(--accent);
    font-weight: 650;
  }
  .dia.elegido {
    background: var(--accent);
    color: #fff;
    font-weight: 650;
  }
  .dia:disabled {
    opacity: 0.3;
    cursor: default;
    background: transparent;
  }
  .pie {
    display: flex;
    justify-content: space-between;
    margin-top: 8px;
    padding-top: 8px;
    border-top: 1px solid var(--border);
  }
  .enlace {
    border: 0;
    background: transparent;
    color: var(--muted);
    font: inherit;
    cursor: pointer;
    padding: 2px 4px;
  }
  .enlace:hover {
    color: var(--text);
  }
  .enlace.fuerte {
    color: var(--link);
    font-weight: 600;
  }
</style>
