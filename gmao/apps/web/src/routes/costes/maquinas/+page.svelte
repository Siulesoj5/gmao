<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import { acumuladas, type Coste, lasDelOchenta } from '#lib/features/costes/maquinas.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { descargarCsv, euros, eurosRedondos, fecha, numero } from '#lib/ui/formato.ts';

  /** Lo que cuesta tener cada máquina: para lo que trabaja y para lo que vale. */
  let anios = $state(3);
  const datos = $derived(api('GET', '/api/costes/maquinas', { query: { anios } }));
  const pct = (v: number) => `${numero(v, 1)}\u00a0%`;
  const descargar = (l: Coste[]) =>
    descargarCsv(
      `coste-de-las-maquinas-${anios}-anios.csv`,
      [
        ...['Código', 'Máquina', 'Averías (€)', 'Preventivo (€)', 'Mejoras (€)', 'Gastos sin orden (€)', 'Total (€)'],
        ...['Recuperado (€)', 'Inversión (€)', 'Años', 'Al año (€)', 'Horas', 'Por hora (€)', 'Piezas'],
        ...['Por pieza (€)', 'Valor de reposición (€)', 'Al año sobre su valor (%)'],
      ],
      l.map((m) => [
        ...[m.codigo, m.nombre, m.correctiva, m.preventiva, m.mejora, m.gastos, m.total, m.recuperado, m.inversion],
        ...[m.anios, m.al_anio, m.horas, m.por_hora, m.piezas, m.por_pieza, m.valor_reposicion, m.pct_valor],
      ]),
    );
</script>

<div class="cabecera">
  <h1>Lo que cuesta cada máquina</h1>
  <div class="herramientas">
    <select aria-label="De cuánto tiempo" bind:value={anios}>
      <option value={1}>Último año</option>
      <option value={3}>Últimos 3 años</option>
      <option value={5}>Últimos 5 años</option>
    </select>
  </div>
</div>
<Cargando promesa={datos}>
  {#snippet children(d)}
    {@const l = acumuladas(d.maquinas)}
    {@const n = lasDelOchenta(l)}
    {#if l.length}
      <p>
        <strong>{eurosRedondos(l.reduce((s, m) => s + m.total, 0))}</strong> en mantenimiento desde el {fecha(d.desde)}.
        {#if l.length > 2}
          {n === 1 ? 'Una sola máquina se lleva' : `${n} de ${d.maquinas.length} máquinas se llevan`} el 80 %.
        {/if}
      </p>
      <div class="tabla-ancha">
        <table>
          <thead>
            <tr>
              <th>Máquina</th><th class="num">Averías</th><th class="num">Preventivo</th><th class="num">Otros</th>
              <th class="num">Total</th><th class="num">Acumulado</th><th class="num">Por hora</th>
              <th class="num">Por pieza</th><th class="num">Al año, de lo que vale</th>
            </tr>
          </thead>
          <tbody>
            {#each l as m (m.id)}
              <tr>
                <td>
                  <a href={resolve('/costes/maquinas/[id]', { id: String(m.id) })}>{m.codigo}</a>
                  <span class="muted">{m.nombre}</span>
                </td>
                <td class="num">{eurosRedondos(m.correctiva)}</td>
                <td class="num">{eurosRedondos(m.preventiva)}</td>
                <td class="num">{eurosRedondos(m.mejora + m.gastos)}</td>
                <td class="num"><strong>{eurosRedondos(m.total)}</strong></td>
                <td class="num">{pct(m.acumulado)}</td>
                <td class="num">{m.por_hora === null ? '—' : euros(m.por_hora)}</td>
                <td class="num">{m.por_pieza === null ? '—' : `${numero(m.por_pieza, 4)}\u00a0€`}</td>
                <td class="num">{m.pct_valor === null ? '—' : pct(m.pct_valor)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      <p class="muted">
        Sin lo aceptado como inversión. Falta «por hora» si no se apunta el uso, «por pieza» si no se apunta la
        producción, y lo último si su ficha no dice el valor de reposición.
      </p>
      <p><button class="btn" type="button" onclick={() => descargar(d.maquinas)}>Hoja de cálculo</button></p>
    {:else}
      <p class="muted">Ninguna máquina tiene costes en este tiempo.</p>
    {/if}
    {#if d.maquinas.length}
      <h2>¿Arreglarla o cambiarla?</h2>
      <p>
        <select
          aria-label="Elige la máquina"
          onchange={(e) => void goto(resolve('/costes/maquinas/[id]', { id: e.currentTarget.value }))}
        >
          <option value="">Elige la máquina…</option>
          {#each d.maquinas as m (m.id)}<option value={String(m.id)}>{m.codigo} · {m.nombre}</option>{/each}
        </select>
      </p>
    {/if}
  {/snippet}
</Cargando>
