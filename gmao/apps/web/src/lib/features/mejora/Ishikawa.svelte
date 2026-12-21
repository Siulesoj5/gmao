<script lang="ts">
  import { espinasIshikawa, ISHIKAWA as G, type M } from './vistas.ts';

  /**
   * Diagrama de causa y efecto (espina de pescado): la espina central lleva al efecto, a la derecha, y de ella salen
   * las 6 M con sus causas. Las causas largas se recortan; el texto entero sale al pasar por encima.
   */
  let { causas, efecto }: { causas: Record<M, readonly string[]>; efecto: string } = $props();
  const espinas = $derived(espinasIshikawa(causas));
  const ancho = 170;
</script>

<svg class="ishikawa" viewBox="0 0 {G.ancho} {G.alto}" role="img" aria-label="Diagrama de causa y efecto: {efecto}">
  <defs>
    <marker id="punta" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
      <path d="M0 0 L10 5 L0 10 z" class="punta" />
    </marker>
  </defs>
  <line class="central" x1="30" y1={G.espina} x2={G.ancho - ancho - 22} y2={G.espina} marker-end="url(#punta)" />
  {#each espinas as e (e.m)}
    <line class="espina" x1={e.x} y1={e.y} x2={e.xUnion} y2={G.espina} />
    <rect class="caja" x={e.x - 75} y={e.arriba ? e.y - 34 : e.y + 4} width="150" height="30" rx="5" />
    <text class="m" x={e.x} y={e.arriba ? e.y - 14 : e.y + 24} text-anchor="middle">{e.nombre}</text>
    {#each e.causas as c (c.completo)}
      <line class="rama" x1={c.x - 14} y1={c.y} x2={c.x - 2} y2={c.y} />
      <text class="causa" x={c.x - 18} y={c.y + 4} text-anchor="end"><title>{c.completo}</title>{c.texto}</text>
    {/each}
    {#if e.mas}
      <text class="mas" x={e.xUnion - 8} y={e.arriba ? G.espina - 12 : G.espina + 22} text-anchor="end">
        y {e.mas} más
      </text>
    {/if}
  {/each}
  <foreignObject x={G.ancho - ancho - 10} y={G.espina - 60} width={ancho} height="120">
    <div class="efecto">
      <span>Efecto</span>
      <strong>{efecto}</strong>
    </div>
  </foreignObject>
</svg>

<style>
  .ishikawa {
    width: 100%;
    height: auto;
    display: block;
  }
  .central {
    stroke: var(--text);
    stroke-width: 2.5;
  }
  .punta {
    fill: var(--text);
  }
  .espina {
    stroke: var(--muted);
    stroke-width: 1.5;
  }
  .rama {
    stroke: var(--muted);
  }
  .caja {
    fill: var(--panel-2);
  }
  .m {
    font-size: 14px;
    font-weight: 600;
    fill: var(--text);
  }
  .causa {
    font-size: 12.5px;
    fill: var(--text);
  }
  .mas {
    font-size: 12px;
    fill: var(--muted);
  }
  .efecto {
    box-sizing: border-box;
    height: 100%;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 4px;
    padding: 10px 14px;
    border: 1px solid color-mix(in srgb, var(--danger) 45%, transparent);
    background: color-mix(in srgb, var(--danger) 7%, var(--hoja));
    border-radius: 8px;
    font-size: 14px;
    line-height: 1.3;
    color: var(--text);
    overflow: hidden;
  }
  .efecto span {
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--danger);
  }
</style>
