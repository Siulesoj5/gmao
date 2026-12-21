<script lang="ts">
  /**
   * Barras horizontales de una sola serie, ordenadas de mayor a menor, con el valor escrito al final de cada una.
   * El valor va escrito; pasando por encima se resalta la barra y sale su detalle. Por defecto, de una clave «TOR-01 · Torno»
   * se escribe solo el código; la clave completa va en el detalle.
   */
  let {
    barras,
    unidad,
    titulo,
    nombre = (clave: string) => clave.split(' · ')[0]!,
    apilada = false,
  }: {
    barras: { clave: string; valor: number; porcentaje: number }[];
    /** La unidad tras el valor; con [singular, plural] se escribe la que toca («1 avería», «3 averías»). */
    unidad: string | [string, string];
    titulo: string;
    /** El texto corto de cada barra; el completo va en el detalle. */
    nombre?: (clave: string) => string;
    /** Con nombres largos, el nombre va encima de la barra en lugar de a su izquierda. */
    apilada?: boolean;
  } = $props();

  const maximo = $derived(Math.max(...barras.map((b) => b.valor), 0));
  const fmt = (v: number) => v.toLocaleString('es-ES', { maximumFractionDigits: 1 });
  const ud = (v: number) => (typeof unidad === 'string' ? unidad : v === 1 ? unidad[0] : unidad[1]);
</script>

<figure>
  <figcaption>{titulo}</figcaption>
  {#if barras.length === 0}
    <p class="muted">Sin datos en este periodo.</p>
  {:else}
    <ul class:apilada>
      {#each barras as b (b.clave)}
        <li
          title="{b.clave}: {fmt(b.valor)} {ud(b.valor)} ({fmt(b.porcentaje)} % del total)"
          aria-label="{b.clave}: {fmt(b.valor)} {ud(b.valor)}, {fmt(b.porcentaje)} % del total"
        >
          <span class="clave">{nombre(b.clave)}</span>
          <span class="pista">
            <span class="barra" style:width="{maximo ? (b.valor / maximo) * 100 : 0}%"></span>
          </span>
          <span class="valor">{fmt(b.valor)} {ud(b.valor)}</span>
        </li>
      {/each}
    </ul>
  {/if}
</figure>

<style>
  figure {
    margin: 0;
  }
  figcaption {
    font-weight: 600;
    margin-bottom: 10px;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 2px;
  }
  li {
    display: grid;
    grid-template-columns: 72px 1fr auto;
    align-items: center;
    gap: 12px;
    padding: 5px 0;
    border-radius: 4px;
  }
  li:hover .barra {
    filter: brightness(0.85);
  }
  .apilada li {
    grid-template-columns: 1fr auto;
    row-gap: 4px;
  }
  .apilada .clave {
    grid-column: 1 / -1;
    font-weight: 400;
  }
  .clave {
    font-variant-numeric: tabular-nums;
    font-weight: 600;
    font-size: 14px;
  }
  .pista {
    height: 12px;
  }
  .barra {
    display: block;
    height: 100%;
    min-width: 2px;
    background: var(--serie-1);
    border-radius: 0 4px 4px 0;
  }
  .valor {
    font-size: 13px;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
    min-width: 56px;
    text-align: right;
  }
</style>
