<script lang="ts">
  import GraficoControl from '#lib/features/calidad/GraficoControl.svelte';
  import { cifra } from '#lib/features/calidad/estudios.ts';
  import { enPalabras, type FichaMedicion } from './medicion.ts';

  /** Lo que sale de un estudio: primero en una frase y luego los números. */
  let { estudio: x }: { estudio: FichaMedicion } = $props();
  const r = $derived(enPalabras(x));
  const pc = (n: number) => `${n.toLocaleString('es-ES', { maximumFractionDigits: 1 })} %`;
  const u = (n: number) => `${cifra(Number(n.toPrecision(4)))} ${x.unidad}`;
  const filas = $derived.by((): [string, string][] => {
    if (x.repetir) {
      const a = x.repetir;
      return [
        ['Al repetir la misma persona (repetibilidad, EV)', u(a.repetibilidad)],
        ['Entre personas (reproducibilidad, AV)', u(a.reproducibilidad)],
        ['Las dos juntas (GRR)', u(a.conjunta)],
        ['Entre piezas (PV)', u(a.piezas)],
        ['Parte de lo que varía que es por medir', pc(a.sobre_total)],
        ...(a.sobre_tolerancia === null
          ? []
          : [['Parte de la tolerancia que se come la medición', pc(a.sobre_tolerancia)] as [string, string]]),
        ['Grupos de piezas que distingue (ndc)', a.categorias >= 999 ? 'Todos' : String(a.categorias)],
        ...(a.interaccion > 0 ? [['Cambia según quién mide qué pieza', u(a.interaccion)] as [string, string]] : []),
      ];
    }
    if (x.sesgo) {
      const s = x.sesgo;
      return [
        ['Mide de verdad', u(x.referencia!)],
        ['De media marca', u(s.media)],
        ['Se desvía', u(s.sesgo)],
        ['Con un 95 % de seguridad, entre', `${u(s.desde)} y ${u(s.hasta)}`],
        ['Desviación típica', u(s.desviacion)],
      ];
    }
    return [];
  });
</script>

{#if r}
  <p>
    <span class="chapa {r.tono}">{r.titulo}</span>
    {r.texto}
    {r.pocos}
  </p>
  {#if x.estabilidad}
    <GraficoControl
      carta={x.estabilidad.principal}
      titulo={x.repeticiones === 1 ? 'Lo que marca' : 'Media de cada día'}
    />
    <GraficoControl
      carta={x.estabilidad.variacion}
      titulo={x.repeticiones === 1 ? 'Salto desde la vez anterior' : 'Diferencia entre las del mismo día'}
    />
  {/if}
  {#if filas.length}
    <dl>
      {#each filas as [n, v] (n)}
        <div>
          <dt>{n}</dt>
          <dd>{v}</dd>
        </div>
      {/each}
    </dl>
  {/if}
{:else}
  <p class="muted">
    {x.tipo === 'estabilidad'
      ? 'Con dos días completos ya sale el gráfico.'
      : 'El resultado sale cuando estén todas las medidas.'}
  </p>
{/if}

<style>
  dl {
    margin: 0 0 12px;
    max-width: 640px;
  }
  dl div {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    padding: 6px 0;
    border-bottom: 1px solid var(--border);
  }
  dd {
    margin: 0;
    font-weight: 600;
    text-align: right;
  }
</style>
