<script lang="ts">
  import Icono from '#lib/features/marco/Icono.svelte';
  import { numero } from '#lib/ui/formato.ts';
  import { limites } from './pasos.ts';
  import { conCasilla, estaMal, type Fila, type Tabla } from './tabla.ts';

  /** La tabla de un paso, para rellenarla o para leerla. Lo que se sale de los límites se ve al escribirlo. */
  let {
    tabla,
    filas,
    titulo,
    editable,
    alCambiar,
  }: { tabla: Tabla; filas: Fila[]; titulo: string; editable: boolean; alCambiar: (filas: Fila[]) => void } = $props();
  const libres = $derived(!tabla.puntos.length);
  const de = (f: Fila, columna: number) => f.casillas.find((x) => x.columna === columna);
</script>

<div class="tabla-ancha">
  <table aria-label={titulo}>
    <thead>
      <tr>
        <th scope="col">{libres ? 'De qué' : 'Punto'}</th>
        {#each tabla.columnas as c (c.id)}
          <th scope="col">
            {c.texto}
            {#if c.tipo === 'numero' && limites(c)}<span class="muted limites">{limites(c)}</span>{/if}
          </th>
        {/each}
        {#if libres && editable}<td></td>{/if}
      </tr>
    </thead>
    <tbody>
      {#each filas as f, i (f.fila ?? `nueva-${i}`)}
        {@const quien = f.punto || `fila ${i + 1}`}
        <tr>
          <th scope="row">
            {#if libres && editable}
              <input
                class="punto"
                maxlength="80"
                placeholder="Por ejemplo, Muestra {i + 1}"
                aria-label="De qué es la fila {i + 1}"
                value={f.punto}
                oninput={(e) => alCambiar(filas.map((x, n) => (n === i ? { ...x, punto: e.currentTarget.value } : x)))}
              />
            {:else}{f.punto}{/if}
          </th>
          {#each tabla.columnas as c (c.id)}
            {@const x = de(f, c.id)}
            {@const nombre = `${c.texto} de ${quien}`}
            <td class:mal={estaMal(c, x)}>
              {#if !editable}
                {x?.valor != null ? `${numero(x.valor, 3)} ${c.unidad}`.trim() : x?.texto || '—'}
              {:else if c.tipo === 'numero'}
                <input
                  type="number"
                  step="any"
                  aria-label={nombre}
                  aria-invalid={estaMal(c, x)}
                  value={x?.valor ?? ''}
                  oninput={(e) =>
                    alCambiar(
                      conCasilla(filas, i, {
                        columna: c.id,
                        valor: e.currentTarget.value === '' ? null : Number(e.currentTarget.value),
                      }),
                    )}
                />
              {:else if c.tipo === 'bien'}
                <select
                  aria-label={nombre}
                  value={x?.texto ?? ''}
                  onchange={(e) => alCambiar(conCasilla(filas, i, { columna: c.id, texto: e.currentTarget.value }))}
                >
                  <option value="">—</option>
                  <option>Bien</option>
                  <option>Mal</option>
                </select>
              {:else}
                <input
                  class="escrito"
                  maxlength="300"
                  aria-label={nombre}
                  value={x?.texto ?? ''}
                  oninput={(e) => alCambiar(conCasilla(filas, i, { columna: c.id, texto: e.currentTarget.value }))}
                />
              {/if}
            </td>
          {/each}
          {#if libres && editable}
            <td>
              <button
                class="btn sutil"
                type="button"
                aria-label="Quitar {quien}"
                onclick={() => alCambiar(filas.filter((_, n) => n !== i))}
              >
                <Icono nombre="x" tamano={15} />
              </button>
            </td>
          {/if}
        </tr>
      {/each}
    </tbody>
  </table>
</div>
{#if libres && editable && filas.length < 40}
  <div>
    <button
      class="btn sutil"
      type="button"
      onclick={() => alCambiar([...filas.map((f) => ({ ...f, fila: null })), { fila: null, punto: '', casillas: [] }])}
    >
      <Icono nombre="plus" tamano={15} />Añadir fila
    </button>
  </div>
{/if}

<style>
  th,
  td {
    text-align: left;
    vertical-align: middle;
  }
  tbody th {
    font-weight: 500;
  }
  .limites {
    display: block;
    font-weight: 400;
    white-space: nowrap;
  }
  td.mal {
    color: var(--danger);
    font-weight: 600;
  }
  td.mal :is(input, select) {
    border-color: var(--danger);
  }
  input[type='number'] {
    width: 116px;
  }
  select {
    width: auto;
  }
  .punto,
  .escrito {
    width: 150px;
  }
</style>
