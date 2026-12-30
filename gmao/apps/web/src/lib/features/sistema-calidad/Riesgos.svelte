<script lang="ts">
  import { resolve } from '$app/paths';
  import { fecha, fechaLocal } from '#lib/ui/formato.ts';
  import { NIVELES, type Riesgo, tonoDe } from './vista.ts';

  /** Los riesgos y las oportunidades, lo más gordo primero. */
  let { lista }: { lista: readonly Riesgo[] } = $props();
  const hoy = fechaLocal();
  let cerrados = $state(false);
  const vistos = $derived(lista.filter((x) => cerrados || !x.cerrado));
</script>

{#if lista.some((x) => x.cerrado)}
  <p><label class="marca"><input type="checkbox" bind:checked={cerrados} /> Ver también los cerrados</label></p>
{/if}
{#if vistos.length}
  <div class="tabla-ancha">
    <table>
      <thead><tr><th>Qué</th><th>Cuánto importa</th><th>Qué se hace</th><th>Se vuelve a mirar</th></tr></thead>
      <tbody>
        {#each vistos as x (x.id)}
          <tr>
            <td>
              <a href={resolve('/sistema-calidad/riesgos/[id]', { id: String(x.id) })}>{x.titulo}</a>
              <span class="sub">
                {[x.tipo === 'riesgo' ? 'Riesgo' : 'Oportunidad', x.proceso, x.responsable].filter(Boolean).join(' · ')}
              </span>
            </td>
            <td>
              {#if x.cerrado}<span class="chapa gris">Cerrado</span>
              {:else}
                <span class="chapa {tonoDe(x)}">{NIVELES[x.nivel].nombre}</span>
                <span class="sub">{x.probabilidad} × {x.impacto} = {x.probabilidad * x.impacto} de 25</span>
              {/if}
            </td>
            <td>{x.acciones === 0 ? 'Nada' : x.acciones === 1 ? '1 acción' : `${x.acciones} acciones`}</td>
            <td class:tarde={!x.cerrado && x.revisar !== null && x.revisar < hoy}>
              {x.revisar && !x.cerrado ? fecha(x.revisar) : '—'}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{:else}
  <p class="muted">No hay ninguno abierto. Aquí va lo que puede salir mal y lo que se podría aprovechar.</p>
{/if}

<style>
  td:nth-child(n + 2) {
    white-space: nowrap;
  }
  @media (max-width: 700px) {
    td:first-child {
      min-width: 170px;
      max-width: 45vw;
      white-space: normal;
    }
  }
  .sub {
    display: block;
    color: var(--muted);
    font-size: 13px;
  }
  .tarde {
    color: var(--danger);
  }
</style>
