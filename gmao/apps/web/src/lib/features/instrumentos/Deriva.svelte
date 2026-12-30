<script lang="ts">
  import { fecha, numero } from '#lib/ui/formato.ts';
  import type { Ficha } from './vista.ts';

  /** Cómo se va desviando entre calibraciones, y si conviene calibrarlo más o menos a menudo. */
  let { ficha: x, alCambiar }: { ficha: Ficha; alCambiar: ((meses: number, motivo: string) => void) | null } = $props();
  const vistas = $derived(x.derivas.filter((d) => d.medidas.length > 1));
  const POR_QUE = {
    llego_mal: 'La última vez llegó midiendo mal, así que conviene mirarlo antes.',
    deriva: 'Se va desviando, y antes de la próxima calibración pasaría del error permitido.',
    llega_bien: 'Las dos últimas veces llegó muy por debajo del error permitido, así que se puede esperar más.',
  } as const;
  const meses = (n: number) => (n === 1 ? 'cada mes' : `cada ${n} meses`);
</script>

{#if vistas.length || x.sugerencia}
  <h2>Cómo se va desviando</h2>
  {#if x.sugerencia}
    {@const s = x.sugerencia}
    <p>
      {POR_QUE[s.motivo]} Ahora se calibra {meses(x.cada_meses)} y se podría pasar a <strong>{meses(s.meses)}</strong>.
      {#if alCambiar}
        <button class="btn sutil" type="button" onclick={() => alCambiar(s.meses, POR_QUE[s.motivo])}>
          Revisar el plazo
        </button>
      {/if}
    </p>
  {/if}
  {#if vistas.length}
    <div class="tabla-ancha">
      <table>
        <thead>
          <tr>
            <th class="num">En ({x.unidad})</th><th>Error cada vez</th><th class="num">Cambia al año</th>
            <th>Se pasaría</th>
          </tr>
        </thead>
        <tbody>
          {#each vistas as d (d.referencia)}
            <tr>
              <td class="num">{numero(d.referencia)}</td>
              <td>{d.medidas.map((m) => `${numero(m.error)} (${fecha(m.fecha)})`).join(', ')}</td>
              <td class="num">
                {d.por_ano === null ? 'Hacen falta 3 fechas' : numero(Number(d.por_ano.toPrecision(3)))}
              </td>
              <td>{d.llega ? fecha(d.llega) : '—'}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    <p class="muted">Desde el último ajuste. Si sigue igual, ese día pasaría del error permitido.</p>
  {/if}
{/if}
