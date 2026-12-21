<script lang="ts" generics="T">
  import type { Snippet } from 'svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { menuContextual } from './clic-derecho.ts';
  import type { EntradaMenu } from './menu.svelte.ts';

  /** Un mes, de lunes a domingo, con cada elemento el día de su fecha («AAAA-MM-DD…»). Lo que no tiene fecha no sale. */
  let {
    elementos,
    fecha,
    elemento,
    clave,
    menu,
  }: {
    elementos: readonly T[];
    fecha: (e: T) => string | null | undefined;
    elemento: Snippet<[T]>;
    clave: (e: T) => string | number;
    /** El clic derecho de cada elemento. */
    menu?: (e: T) => EntradaMenu[];
  } = $props();

  const hoy = new Date();
  // El mes que se ve, como año y mes (0 = enero).
  let ver = $state({ a: hoy.getFullYear(), m: hoy.getMonth() });
  const mes = $derived(new Date(ver.a, ver.m, 1));
  const dia = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const hoyTexto = dia(hoy);
  const dias = $derived.by(() => {
    // Desde el lunes de la semana del día 1: seis semanas.
    const desplazamiento = (mes.getDay() + 6) % 7;
    return Array.from({ length: 42 }, (_, i) => new Date(ver.a, ver.m, 1 - desplazamiento + i));
  });
  const porDia = $derived.by(() => {
    const m: Record<string, T[]> = {};
    for (const e of elementos) {
      const f = fecha(e)?.slice(0, 10);
      if (f) (m[f] ??= []).push(e);
    }
    return m;
  });
  const sinFecha = $derived(elementos.filter((e) => !fecha(e)).length);
  const titulo = $derived.by(() => {
    const t = mes.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
    return t.charAt(0).toUpperCase() + t.slice(1);
  });
  const mover = (n: number) => {
    const d = new Date(ver.a, ver.m + n, 1);
    ver = { a: d.getFullYear(), m: d.getMonth() };
  };
</script>

<div class="mes-cabeza">
  <button class="btn peq" type="button" onclick={() => mover(-1)} aria-label="Mes anterior">
    <Icono nombre="chevron-down" tamano={15} />
  </button>
  <strong>{titulo}</strong>
  <button class="btn peq siguiente" type="button" onclick={() => mover(1)} aria-label="Mes siguiente">
    <Icono nombre="chevron-down" tamano={15} />
  </button>
  <button class="btn peq" type="button" onclick={() => (ver = { a: hoy.getFullYear(), m: hoy.getMonth() })}>
    Hoy
  </button>
  {#if sinFecha}<span class="muted">{sinFecha} sin fecha prevista no salen aquí</span>{/if}
</div>
<div class="mes" role="grid" aria-label={titulo}>
  {#each ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'] as d (d)}<div class="dsem" role="columnheader">
      {d}
    </div>{/each}
  {#each dias as d (d.getTime())}
    {@const f = dia(d)}
    <div class="dia" class:fuera={d.getMonth() !== mes.getMonth()} class:hoy={f === hoyTexto} role="gridcell">
      <span class="num">{d.getDate()}</span>
      {#each porDia[f] ?? [] as e (clave(e))}<div class="el" use:menuContextual={() => menu?.(e) ?? []}>
          {@render elemento(e)}
        </div>{/each}
    </div>
  {/each}
</div>

<style>
  .mes-cabeza {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 10px;
  }
  .mes-cabeza strong {
    min-width: 150px;
    text-align: center;
  }
  .mes-cabeza .btn:first-child :global(svg) {
    transform: rotate(90deg);
  }
  .siguiente :global(svg) {
    transform: rotate(-90deg);
  }
  .mes {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    border: 1px solid var(--border);
    border-radius: 9px;
    overflow: hidden;
    background: var(--hoja);
  }
  .dsem {
    font-size: 12.5px;
    color: var(--muted);
    padding: 6px 8px;
    border-bottom: 1px solid var(--border);
  }
  .dia {
    min-height: 104px;
    padding: 4px 6px;
    border-right: 1px solid var(--border);
    border-bottom: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }
  .dia:nth-child(7n) {
    border-right: 0;
  }
  .fuera {
    background: var(--panel-2);
  }
  .fuera .num {
    color: var(--muted);
  }
  .num {
    font-size: 12.5px;
    font-variant-numeric: tabular-nums;
  }
  .hoy .num {
    background: var(--accent);
    color: var(--accent-text);
    border-radius: 999px;
    padding: 0 6px;
    align-self: flex-start;
  }
  .el {
    font-size: 12.5px;
    min-width: 0;
  }
</style>
