<script lang="ts">
  import { fecha, numero } from '#lib/ui/formato.ts';
  import { escala, FASES, marcas, type Parada, type Trabajo, ultimoDia } from './vista.ts';

  /**
   * Los trabajos en el tiempo: la barra es lo previsto, la línea de debajo lo acordado y la fina verde lo real. Al pulsar
   * uno se abre. Lo mismo está escrito en cada fila, para quien no ve el dibujo.
   */
  let { parada, alPulsar }: { parada: Parada; alPulsar: (t: Trabajo) => void } = $props();
  const hasta = $derived(ultimoDia(parada));
  const e = $derived(escala(parada.desde, hasta));
  const base = $derived(parada.bases.at(-1));
  const estilo = (b: { izquierda: number; ancho: number }) => `left:${b.izquierda}%;width:${b.ancho}%`;
  const hora = (s: string) => `${fecha(s.slice(0, 10))} ${s.slice(11, 16)}`;
</script>

<div class="gantt">
  <div class="fila cabeza" aria-hidden="true">
    <span></span>
    <div class="pista">
      {#each marcas(parada.desde, hasta) as m (m.dia)}
        <span class="dia" style:left="{m.izquierda}%">{Number(m.dia.slice(8))}/{Number(m.dia.slice(5, 7))}</span>
      {/each}
    </div>
  </div>
  {#each Object.entries(FASES) as [fase, nombre] (fase)}
    {@const suyos = parada.trabajos.filter((t) => t.fase === fase).sort((a, b) => a.inicio - b.inicio)}
    {#if suyos.length}
      <h3>{nombre}</h3>
      {#each suyos as t (t.id)}
        {@const b = base?.trabajos.find((x) => x.trabajo_id === t.id)}
        {@const real = e.real(t)}
        <button type="button" class="fila" onclick={() => alPulsar(t)}>
          <span class="que">
            {t.nombre}
            <span class="muted">
              {t.horas ? `${hora(t.desde)} a ${hora(t.hasta)}` : `Hito, ${hora(t.desde)}`}{t.real_fin
                ? '. Hecho'
                : t.critico
                  ? '. No admite retraso'
                  : `. Puede esperar ${numero(t.holgura)} h`}
            </span>
          </span>
          <span class="pista" aria-hidden="true">
            {#if t.horas}
              <span class="barra" class:critico={t.critico} class:hecho={t.real_fin} style={estilo(e.prevista(t))}
              ></span>
            {:else}
              <span
                class="hito"
                class:critico={t.critico}
                class:hecho={t.real_fin}
                style:left="{e.prevista(t).izquierda}%"
              ></span>
            {/if}
            {#if b}<span class="base" style={estilo(e.prevista({ desde: b.inicio, hasta: b.fin }))}></span>{/if}
            {#if real}<span class="real" style={estilo(real)}></span>{/if}
          </span>
        </button>
      {/each}
    {/if}
  {/each}
  <p class="muted leyenda">
    <span><i class="m critico"></i>Si se retrasa, se retrasa la parada</span>
    <span><i class="m"></i>Tiene margen</span>
    <span><i class="m hecho"></i>Hecho</span>
    {#if base}<span><i class="m linea"></i>Lo acordado</span>{/if}
    <span><i class="m linea verde"></i>Lo real</span>
  </p>
</div>

<style>
  .fila {
    display: grid;
    grid-template-columns: 280px minmax(0, 1fr);
    gap: 14px;
    width: 100%;
    align-items: center;
    padding: 6px 0;
    border: 0;
    border-bottom: 1px solid var(--border);
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
  }
  button.fila {
    cursor: pointer;
  }
  button.fila:hover {
    background: var(--panel-2);
  }
  .que {
    display: grid;
    overflow-wrap: anywhere;
  }
  .que .muted {
    font-size: 12.5px;
  }
  .pista {
    position: relative;
    display: block;
    height: 30px;
  }
  .cabeza .pista {
    height: 18px;
  }
  .dia {
    position: absolute;
    font-size: 12px;
    color: var(--muted);
  }
  h3 {
    margin: 14px 0 2px;
    font-size: 14px;
  }
  .barra,
  .base,
  .real,
  .hito {
    position: absolute;
  }
  .barra {
    top: 6px;
    height: 12px;
    min-width: 3px;
    border-radius: 3px;
    background: var(--accent);
  }
  .hito {
    top: 6px;
    width: 12px;
    height: 12px;
    margin-left: -6px;
    transform: rotate(45deg);
    background: var(--accent);
  }
  .critico {
    background: var(--danger);
  }
  .hecho {
    background: var(--ok);
  }
  .base,
  .real {
    height: 3px;
    min-width: 3px;
    background: var(--muted);
  }
  .base {
    top: 21px;
  }
  .real {
    top: 26px;
    background: var(--ok);
  }
  .leyenda {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 18px;
    font-size: 12.5px;
  }
  .m {
    display: inline-block;
    width: 14px;
    height: 10px;
    margin-right: 6px;
    border-radius: 3px;
    background: var(--accent);
  }
  .m.critico {
    background: var(--danger);
  }
  .m.hecho {
    background: var(--ok);
  }
  .m.linea {
    height: 3px;
    vertical-align: middle;
    background: var(--muted);
  }
  .m.verde {
    background: var(--ok);
  }
  @media (max-width: 700px) {
    .fila {
      grid-template-columns: minmax(0, 1fr);
      gap: 2px;
    }
    .cabeza > span {
      display: none;
    }
  }
</style>
