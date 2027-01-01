<script lang="ts" module>
  import type { Respuesta } from '#lib/api/client.ts';

  type Dato = Respuesta<'/api/plantillas-tecnicas/{clase}'>['campos'][number] & { obligatorio?: boolean };
  /** Cada dato con un número fijo, para que la lista no se mezcle al añadir o quitar. */
  export type DatoEditado = Dato & { n: number; lista: string };
  let siguiente = 0;
  export const aEditar = (campos: readonly Dato[]): DatoEditado[] =>
    campos.map((x) => ({ ...x, n: siguiente++, lista: x.opciones.join('\n') }));
  export const aEnviar = (campos: readonly DatoEditado[]) =>
    campos.map(({ n: _, lista, ...x }) => ({ ...(void _, x), opciones: lista.split('\n') }));
</script>

<script lang="ts">
  import { TIPOS_CAMPO } from './tecnica.ts';

  /** Los datos que se piden a una clase de máquina o a una familia de repuestos, para cambiarlos. */
  let {
    campos = $bindable(),
    puedeCambiar,
    conObligatorio = false,
    alCambiar,
  }: { campos: DatoEditado[]; puedeCambiar: boolean; conObligatorio?: boolean; alCambiar: () => void } = $props();
  const anadir = () =>
    campos.push({
      ...{ n: siguiente++, clave: '', nombre: '', tipo: 'numero', unidad: '', minimo: null, maximo: null },
      ...{ decimales: 0, opciones: [], ayuda: '', lista: '' },
      ...(conObligatorio ? { obligatorio: false } : {}),
    });
  const subir = (i: number) => campos.splice(i - 1, 2, campos[i]!, campos[i - 1]!);
</script>

<div class="lista">
  {#each campos as x, i (x.n)}
    <fieldset disabled={!puedeCambiar}>
      <legend class="solo-lector">{x.nombre || 'Dato nuevo'}</legend>
      <label class="nombre">Dato <input required maxlength="60" bind:value={x.nombre} /></label>
      <label>
        Qué es
        <select bind:value={x.tipo}>
          {#each Object.entries(TIPOS_CAMPO) as [v, n] (v)}<option value={v}>{n}</option>{/each}
        </select>
      </label>
      {#if x.tipo === 'numero'}
        <label>Unidad <input maxlength="15" bind:value={x.unidad} /></label>
        <label>Mínimo <input type="number" step="any" bind:value={x.minimo} /></label>
        <label>Máximo <input type="number" step="any" bind:value={x.maximo} /></label>
        <label>Decimales <input type="number" min="0" max="4" step="1" bind:value={x.decimales} /></label>
      {:else if x.tipo === 'opcion'}
        <label class="ancho">
          Opciones, una por línea <textarea rows="3" required bind:value={x.lista}></textarea>
        </label>
      {/if}
      {#if conObligatorio}
        <label class="ancho falta"><input type="checkbox" bind:checked={x.obligatorio} /> No puede faltar</label>
      {/if}
      {#if puedeCambiar}
        <div class="botones">
          <button
            class="btn sutil"
            type="button"
            disabled={i === 0}
            aria-label="Subir {x.nombre}"
            onclick={() => subir(i)}
          >
            Subir
          </button>
          <button
            class="btn sutil"
            type="button"
            aria-label="Quitar {x.nombre}"
            onclick={() => {
              campos.splice(i, 1);
              alCambiar();
            }}
          >
            Quitar
          </button>
        </div>
      {/if}
    </fieldset>
  {/each}
</div>
{#if puedeCambiar}
  <p><button class="btn" type="button" onclick={anadir}>Añadir un dato</button></p>
{/if}

<style>
  fieldset {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 1.4fr) repeat(4, minmax(0, 1fr)) auto;
    align-items: end;
    gap: 8px 12px;
    border: 0;
    border-bottom: 1px solid var(--border);
    margin: 0;
    padding: 10px 0;
    min-width: 0;
  }
  label {
    display: grid;
    gap: 4px;
    font-size: 13px;
    color: var(--muted);
    min-width: 0;
  }
  fieldset :is(input, select, textarea) {
    width: 100%;
    min-width: 0;
  }
  .ancho {
    grid-column: span 4;
  }
  .botones {
    display: flex;
    grid-column: -2;
  }
  .falta {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .falta input {
    flex: none;
    width: 16px;
    min-width: 16px;
  }
  .solo-lector {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  @media (max-width: 900px) {
    fieldset {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .nombre,
    .ancho,
    .botones {
      grid-column: 1 / -1;
    }
  }
</style>
