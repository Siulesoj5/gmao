<script lang="ts">
  import { untrack } from 'svelte';
  import { api } from '#lib/api/client.ts';
  import SelectorProveedor from '#lib/features/proveedores/SelectorProveedor.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaLocal, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { type Ficha, RESULTADOS, sirve, TIPOS } from './vista.ts';

  /** Apuntar una calibración, una comprobación o un ajuste. El programa decide con lo medido si vale. */
  let { ficha, alGuardar, alCancelar }: { ficha: Ficha; alGuardar: () => void; alCancelar: () => void } = $props();
  const x = untrack(() => ficha);
  const hoy = fechaLocal();
  interface Punto {
    referencia: number | null;
    indicacion: number | null;
    incertidumbre: number | null;
    factor_k: number | null;
  }
  const vacio = (): Punto => ({ referencia: null, indicacion: null, incertidumbre: null, factor_k: null });
  let tipo = $state<keyof typeof TIPOS>('calibracion');
  let fecha = $state(hoy);
  let fuera = $state(true);
  let proveedor_id = $state(0);
  let certificado = $state('');
  let patron_id = $state(0);
  let metodo = $state('');
  let condiciones = $state('');
  let nota = $state('');
  let antes = $state<Punto[]>([vacio()]);
  let despues = $state<Punto[]>([]);
  let resultado = $state<keyof typeof RESULTADOS | ''>('');
  const patrones = api('GET', '/api/instrumentos', { query: { magnitud: x.magnitud } });
  const form = new EstadoForm();
  const llenos = (l: Punto[], momento: 'antes' | 'despues') =>
    l
      .filter((p) => p.referencia !== null && p.indicacion !== null)
      .map((p) => ({ ...p, momento, referencia: p.referencia!, indicacion: p.indicacion! }));
  const medidos = $derived([...llenos(antes, 'antes'), ...llenos(despues, 'despues')]);

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const mide = tipo !== 'ajuste';
      const r = await api('POST', '/api/instrumentos/{id}/actuaciones', {
        params: { id: x.id },
        body: {
          ...{ tipo, fecha, metodo, condiciones, nota, certificado: fuera ? certificado : '' },
          proveedor_id: (fuera && proveedor_id) || null,
          patron_id: (!fuera && patron_id) || null,
          resultados: mide ? medidos : [],
          resultado: mide && !medidos.length ? resultado || null : null,
        },
      });
      avisos.ok(
        `Apuntado${r.resultado ? `: ${RESULTADOS[r.resultado].nombre.toLowerCase()}` : ''}${r.dudosas ? `. Hay ${r.dudosas} ${r.dudosas === 1 ? 'medida' : 'medidas'} por revisar` : ''}`,
      );
      alGuardar();
    });
  }
</script>

<form onsubmit={enviar}>
  <div class="dos">
    <label>
      Qué se ha hecho
      <select bind:value={tipo}>
        {#each Object.entries(TIPOS) as [v, n] (v)}<option value={v}>{n}</option>{/each}
      </select>
    </label>
    <label>Fecha <CampoFecha required max={hoy} bind:value={fecha} /></label>
    <label>
      Dónde
      <select bind:value={fuera}>
        <option value={true}>En un laboratorio</option><option value={false}>En casa</option>
      </select>
    </label>
  </div>
  <div class="dos">
    {#if fuera}
      <label>Laboratorio <SelectorProveedor required bind:valor={proveedor_id} /></label>
      <label>
        Número de certificado
        <input required={tipo === 'calibracion'} maxlength="120" bind:value={certificado} />
      </label>
    {:else}
      <label>
        Con qué patrón
        <select required={tipo === 'calibracion'} bind:value={patron_id}>
          <option value={0} disabled={tipo === 'calibracion'}>Elige…</option>
          {#await patrones then l}
            {#each l.filter((p) => p.es_patron && p.id !== x.id) as p (p.id)}
              <option value={p.id}>{p.codigo} · {p.nombre}{sirve(p) ? '' : ' (hoy no vale)'}</option>
            {/each}
          {/await}
        </select>
      </label>
    {/if}
    <label>Método <input maxlength="200" bind:value={metodo} /></label>
    <label>Condiciones <input maxlength="200" placeholder="20 °C, 50 % de humedad" bind:value={condiciones} /></label>
  </div>

  {#if tipo !== 'ajuste'}
    <p class="muted">
      Error máximo permitido: {numero(x.error_maximo)}
      {x.unidad}. {x.regla === 'guarda'
        ? 'Se le suma la incertidumbre: sin ella no se puede decidir.'
        : 'La incertidumbre se guarda, pero no cuenta para decidir.'}
    </p>
    {@render tabla(antes, despues.length ? 'Como llegó, antes de ajustarlo' : 'Lo que marcaba')}
    {#if despues.length}{@render tabla(despues, 'Después de ajustarlo')}
    {:else}
      <button class="btn sutil" type="button" onclick={() => (despues = [vacio()])}>
        Se ajustó y se volvió a medir
      </button>
    {/if}
    {#if !medidos.length}
      <label>
        Si no tienes los puntos, qué dice el certificado
        <select bind:value={resultado}>
          <option value="">Elige…</option>
          {#each Object.entries(RESULTADOS) as [v, r] (v)}<option value={v}>{r.nombre}</option>{/each}
        </select>
      </label>
    {/if}
  {:else}
    <p class="muted">Después de un ajuste no se puede medir con él hasta que se calibre.</p>
  {/if}
  <label>Nota <input maxlength="1000" bind:value={nota} /></label>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>Guardar</button>
    <button class="btn sutil" type="button" onclick={alCancelar}>Cancelar</button>
  </div>
</form>

{#snippet tabla(puntos: Punto[], titulo: string)}
  <fieldset>
    <legend>{titulo} ({x.unidad})</legend>
    {#each puntos as p, i (i)}
      <div class="punto">
        {@render num(`Tenía que marcar`, p, 'referencia')}
        {@render num('Marcaba', p, 'indicacion')}
        {@render num('Incertidumbre (U)', p, 'incertidumbre')}
        {@render num('Factor k', p, 'factor_k')}
      </div>
    {/each}
    <button class="btn sutil" type="button" onclick={() => puntos.push(vacio())}>Otro punto</button>
  </fieldset>
{/snippet}
{#snippet num(texto: string, p: Punto, k: keyof Punto)}
  <label>{texto} <input type="number" step="any" bind:value={p[k]} /></label>
{/snippet}

<style>
  form {
    display: grid;
    gap: 14px;
    max-width: 760px;
  }
  label {
    display: grid;
    gap: 4px;
    align-content: start;
    min-width: 0;
  }
  .dos {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 14px;
  }
  fieldset {
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 10px 12px;
    min-width: 0;
  }
  .punto {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
    gap: 10px;
    margin-bottom: 10px;
  }
  .punto input {
    width: 100%;
    min-width: 0;
  }
  form > button {
    justify-self: start;
  }
</style>
