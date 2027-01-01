<script lang="ts">
  import { resolve } from '$app/paths';
  import { valorTecnico } from '#lib/features/activos/tecnica.ts';
  import { euros, numero } from '#lib/ui/formato.ts';
  import { type Familia, type Filtro, filtrar, sinFiltro, valorDe } from './comparar.ts';

  /** Una fila por repuesto y una columna por característica, con un filtro para cada una. */
  let { datos, alPedir }: { datos: Familia; alPedir: () => void } = $props();
  // svelte-ignore state_referenced_locally
  let filtros = $state<Record<string, Filtro>>(Object.fromEntries(datos.campos.map((c) => [c.clave, sinFiltro()])));
  let texto = $state('');
  let fabricante = $state('');
  let incompletos = $state(false);
  const fabricantes = $derived([...new Set(datos.articulos.map((a) => a.fabricante).filter(Boolean))].sort());
  const salen = $derived(filtrar(datos, filtros, { texto, fabricante, incompletos }));
  const faltan = $derived(datos.articulos.filter((a) => a.faltan).length);
</script>

{#if !datos.articulos.length}
  <p class="muted">No hay repuestos de esta familia.</p>
{:else}
  {#if !datos.campos.length}
    <p>
      A esta familia no se le pide ninguna medida.
      <button class="btn" type="button" onclick={alPedir}>Decir qué se pide</button>
    </p>
  {/if}
  <div class="filtros">
    <label>Buscar <input type="search" placeholder="Código, nombre o referencia" bind:value={texto} /></label>
    {#if fabricantes.length > 1}
      <label>
        Fabricante
        <select bind:value={fabricante}>
          <option value="">Todos</option>
          {#each fabricantes as f (f)}<option>{f}</option>{/each}
        </select>
      </label>
    {/if}
    {#each datos.campos as c (c.clave)}
      {@const f = filtros[c.clave]}
      {#if f}
        {#if c.tipo === 'numero'}
          <fieldset>
            <legend>{c.nombre}{c.unidad ? ` (${c.unidad})` : ''}</legend>
            <input type="number" step="any" placeholder="Desde" aria-label="{c.nombre}, desde" bind:value={f.desde} />
            <input type="number" step="any" placeholder="Hasta" aria-label="{c.nombre}, hasta" bind:value={f.hasta} />
          </fieldset>
        {:else if c.tipo === 'opcion' || c.tipo === 'si_no'}
          <label>
            {c.nombre}
            <select bind:value={f.es}>
              <option value="">Da igual</option>
              {#if c.tipo === 'si_no'}<option value="1">Sí</option><option value="0">No</option>
              {:else}{#each c.opciones as o (o)}<option>{o}</option>{/each}{/if}
            </select>
          </label>
        {:else if c.tipo === 'texto'}
          <label>{c.nombre} <input bind:value={f.es} /></label>
        {/if}
      {/if}
    {/each}
  </div>
  <p>
    {salen.length === datos.articulos.length ? numero(salen.length) : `${salen.length} de ${datos.articulos.length}`}
    {datos.articulos.length === 1 ? 'repuesto' : 'repuestos'}.
    {#if faltan}
      <label class="junto">
        <input type="checkbox" bind:checked={incompletos} /> Solo {faltan === 1
          ? 'el que está'
          : `los ${faltan} que están`} sin completar
      </label>
    {/if}
  </p>
  {#if salen.length}
    <div class="tabla-ancha">
      <table>
        <thead>
          <tr>
            <th>Repuesto</th>
            <th>Fabricante</th>
            {#each datos.campos as c (c.clave)}<th class:num={c.tipo === 'numero'}>{c.nombre}</th>{/each}
            <th class="num">Hay</th>
            <th class="num">Precio</th>
          </tr>
        </thead>
        <tbody>
          {#each salen as a (a.id)}
            <tr>
              <td>
                <a href={resolve('/almacen/[id]', { id: String(a.id) })}>{a.codigo}</a>
                <span class="muted">{a.descripcion}</span>
              </td>
              <td>{a.fabricante || '—'}<span class="muted ref">{a.referencia_fabricante}</span></td>
              {#each datos.campos as c (c.clave)}
                {@const v = valorDe(a, c.clave)}
                <td class:num={c.tipo === 'numero'}>
                  {#if v !== null}{valorTecnico(c, v)}
                  {:else if c.obligatorio}<span class="falta">Falta</span>
                  {:else}—{/if}
                </td>
              {/each}
              <td class="num">{numero(a.existencias, 2)} {a.unidad}</td>
              <td class="num">{euros(a.precio)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {:else}
    <p class="muted">Ninguno cumple todo eso. Los que no tienen puesta una medida por la que se filtra no salen.</p>
  {/if}
{/if}

<style>
  .filtros {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: 12px 16px;
    margin: 16px 0;
  }
  .filtros label {
    display: grid;
    gap: 4px;
    font-size: 13px;
    color: var(--muted);
  }
  fieldset {
    display: flex;
    gap: 6px;
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    padding: 0 0 4px;
    font-size: 13px;
    color: var(--muted);
  }
  fieldset input {
    width: 92px;
  }
  .junto {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin-left: 12px;
  }
  .ref {
    display: block;
    font-size: 13px;
  }
  .falta {
    color: var(--warn);
  }
  td.num {
    white-space: nowrap;
  }
</style>
