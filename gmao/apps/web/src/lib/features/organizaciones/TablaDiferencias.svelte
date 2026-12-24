<script lang="ts">
  import { textoPuesto } from './vista.ts';

  /** Lo que cambia entre dos configuraciones, módulo a módulo y ajuste a ajuste: antes y después. */
  let {
    diferencias,
    antes = 'Antes',
    despues = 'Después',
    tipos = {},
  }: {
    diferencias: {
      tipo: 'modulo' | 'ajuste';
      clave: string;
      nombre: string;
      antes: { valor: boolean | string; obligatorio: boolean } | null;
      despues: { valor: boolean | string; obligatorio: boolean } | null;
    }[];
    antes?: string;
    despues?: string;
    /** El tipo de cada ajuste, para decir «Sí» o «No» en los de sí/no. */
    tipos?: Record<string, string>;
  } = $props();
</script>

{#if diferencias.length}
  <div class="tabla-ancha">
    <table class="fija">
      <colgroup><col style:width="50%" /><col /><col /></colgroup>
      <thead>
        <tr>
          <th>{diferencias.length === 1 ? 'Cambia' : `Cambian ${diferencias.length}`}</th><th>{antes}</th><th>
            {despues}
          </th>
        </tr>
      </thead>
      <tbody>
        {#each diferencias as d (d.tipo + d.clave)}
          <tr>
            <td>{d.nombre} <span class="muted pequeno">{d.tipo === 'modulo' ? 'módulo' : 'ajuste'}</span></td>
            <td class:muted={d.antes === null}>{textoPuesto(d.antes, tipos[d.clave])}</td>
            <td class:muted={d.despues === null}><strong>{textoPuesto(d.despues, tipos[d.clave])}</strong></td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{:else}
  <p class="muted">No cambia nada.</p>
{/if}

<style>
  .fija {
    table-layout: fixed;
    width: 100%;
  }
  .fija td {
    white-space: normal;
  }
  .pequeno {
    font-size: 12px;
  }
</style>
