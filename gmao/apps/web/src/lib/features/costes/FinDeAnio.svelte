<script lang="ts">
  import { resolve } from '$app/paths';
  import type { Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { eurosRedondos as euros, numero } from '#lib/ui/formato.ts';

  /** Con cuánto se acabará el año, separando lo que ya es seguro de lo que es un cálculo. */
  let { d }: { d: Respuesta<'/api/costes/fin-de-anio'> } = $props();
  const seguro = $derived([
    ['Gastado hasta hoy, sin los abonos', d.gastado],
    ['Cuotas de contratos que faltan', d.cuotas],
    ['Trabajos encargados a proveedores', d.encargos],
  ] as const);
  const calculo = $derived([
    ['Mantenimiento preventivo que toca', d.preventivo],
    ['Averías que se esperan', d.averias],
    ['Mejoras', d.mejoras],
    ['Otros gastos', d.otros],
  ] as const);
  const separa = $derived(d.presupuesto && d.total !== null ? d.total - d.presupuesto : null);
  const dudosos = $derived([
    ...d.sin_precio.map((p) => ({ ...p, que: 'no se sabe lo que cuesta' })),
    ...d.sin_fecha.map((p) => ({ ...p, que: 'no se sabe cuándo toca' })),
  ]);
</script>

<section class="hoja">
  <h2 class="doc-seccion"><Icono nombre="activity" tamano={17} />Con cuánto se acabará {d.anio}</h2>
  <table class="lineas">
    <tbody>
      {#each seguro as [n, v] (n)}
        {#if v || n === seguro[0][0]}<tr><td>{n}</td><td class="num">{euros(v)}</td></tr>{/if}
      {/each}
      {#each calculo as [n, v] (n)}
        {#if v !== 0}
          <tr>
            <td>{n} <span class="muted">(un cálculo)</span></td>
            <td class="num">{v === null ? 'Sin datos' : euros(v)}</td>
          </tr>
        {/if}
      {/each}
      {#if d.total !== null}
        <tr>
          <td><b>Al acabar el año</b></td>
          <td class="num" class:alerta={separa !== null && separa > 0}><b>{euros(d.total)}</b></td>
        </tr>
        {#if separa !== null && d.presupuesto}
          <tr>
            <td>{separa > 0 ? 'Se pasaría del presupuesto en' : 'Sobraría del presupuesto'}</td>
            <td class="num" class:alerta={separa > 0}>
              {euros(Math.abs(separa))}
              <span class="muted">({numero((Math.abs(separa) / d.presupuesto) * 100, 0)} %)</span>
            </td>
          </tr>
        {/if}
      {/if}
      {#if d.por_aprobar}
        <tr>
          <td class="muted">Encargos que esperan aprobación, sin contar todavía</td>
          <td class="num muted">{euros(d.por_aprobar)}</td>
        </tr>
      {/if}
    </tbody>
  </table>
  <p class="muted">
    {#if d.total === null}
      Todavía no hay gastos de otros años ni un mes de este, así que no se puede calcular lo que falta.
    {:else if d.mirados.length}
      Las averías, las mejoras y los otros gastos salen de lo que va de año y de la media de {d.mirados.join(', ')}.
      Cuanto más avanza el año, más cuenta este.
    {:else}
      Las averías, las mejoras y los otros gastos siguen el ritmo de este año, porque no hay gastos de otros.
    {/if}
  </p>
  {#if dudosos.length}
    <details>
      <summary class="muted">
        {dudosos.length === 1 ? 'Un plan no está contado entero' : `${dudosos.length} planes no están contados enteros`}
      </summary>
      <ul>
        {#each dudosos as p (`${p.id}-${p.que}`)}
          <li>
            <a href={resolve('/preventivo/planes/[id]', { id: String(p.id) })}>{p.titulo}</a>
            <span class="muted">{p.activo_codigo}, {p.que}</span>
          </li>
        {/each}
      </ul>
    </details>
  {/if}
</section>

<style>
  .alerta {
    color: var(--danger);
  }
  td {
    white-space: normal;
  }
  .num {
    white-space: nowrap;
  }
</style>
