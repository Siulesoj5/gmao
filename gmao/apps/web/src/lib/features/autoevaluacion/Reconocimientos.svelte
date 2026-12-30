<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { type Reconocimiento, TIPOS } from './vista.ts';

  /** Lo que han dicho los de fuera: certificaciones, sellos y premios, con su papel. */
  let { lista, puede, alCambiar }: { lista: readonly Reconocimiento[]; puede: boolean; alCambiar: () => void } =
    $props();
  const VACIO = {
    ...{ tipo: 'evaluacion' as Reconocimiento['tipo'], titulo: '', entidad: '', fecha: '', valido_hasta: '' },
    ...{ alcance: '', resultado: '', documento_id: 0 },
  };
  let abierto = $state<number | 'nuevo' | null>(null);
  let borrando = $state<number | null>(null);
  let e = $state({ ...VACIO });
  const form = new EstadoForm();
  const hoy = fechaLocal();
  const documentos = api('GET', '/api/documentos').catch(() => []);
  const abrir = (x: Reconocimiento | null) => {
    e = x
      ? {
          ...{ tipo: x.tipo, titulo: x.titulo, entidad: x.entidad, fecha: x.fecha, resultado: x.resultado },
          ...{ alcance: x.alcance, valido_hasta: x.valido_hasta ?? '', documento_id: x.documento_id ?? 0 },
        }
      : { ...VACIO };
    [abierto, form.error] = [x?.id ?? 'nuevo', ''];
  };
  function guardar(ev: SubmitEvent) {
    ev.preventDefault();
    void form.run(async () => {
      const body = {
        ...$state.snapshot(e),
        valido_hasta: e.valido_hasta || null,
        documento_id: e.documento_id || null,
      };
      if (typeof abierto === 'number')
        await api('PUT', '/api/autoevaluaciones/reconocimientos/{id}', { params: { id: abierto }, body });
      else await api('POST', '/api/autoevaluaciones/reconocimientos', { body });
      avisos.ok('Guardado');
      abierto = null;
      alCambiar();
    });
  }
  const borrar = (id: number) =>
    form.run(async () => {
      await api('DELETE', '/api/autoevaluaciones/reconocimientos/{id}', { params: { id } });
      avisos.ok('Borrado');
      borrando = null;
      alCambiar();
    });
</script>

{#if abierto !== null}
  <form onsubmit={guardar}>
    <label>
      Qué es
      <select bind:value={e.tipo}>
        {#each Object.entries(TIPOS) as [k, n] (k)}<option value={k}>{n}</option>{/each}
      </select>
    </label>
    <label>Título <input required maxlength="160" placeholder="Certificación ISO 9001" bind:value={e.titulo} /></label>
    <label>Quién lo da <input required maxlength="160" bind:value={e.entidad} /></label>
    <label>Cuándo fue <CampoFecha required bind:value={e.fecha} /></label>
    <label>Hasta cuándo vale <CampoFecha bind:value={e.valido_hasta} /></label>
    <label>
      Qué cubre
      <input maxlength="1000" placeholder="El taller de Madrid, sin las oficinas" bind:value={e.alcance} />
    </label>
    <label>Qué dijeron <textarea maxlength="1000" bind:value={e.resultado}></textarea></label>
    <label>
      El papel que lo demuestra
      <select bind:value={e.documento_id}>
        <option value={0}>Ninguno</option>
        {#await documentos then l}
          {#each l as d (d.id)}<option value={d.id}>{d.codigo} · {d.titulo}</option>{/each}
        {/await}
      </select>
      <span class="muted">Se sube antes en Procedimientos y documentación.</span>
    </label>
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <div class="fila">
      <button class="btn primario" disabled={form.ocupado}>Guardar</button>
      <button class="btn sutil" type="button" onclick={() => (abierto = null)}>Cancelar</button>
    </div>
  </form>
{:else}
  {#if puede}<p><button class="btn primario" type="button" onclick={() => abrir(null)}>Apuntar uno</button></p>{/if}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  {#each lista as x (x.id)}
    <article>
      <h3>{x.titulo}</h3>
      <p class="muted">
        {TIPOS[x.tipo]} de {x.entidad}, {fecha(x.fecha)}{x.valido_hasta
          ? `. Vale hasta el ${fecha(x.valido_hasta)}`
          : ''}
        {#if x.valido_hasta && x.valido_hasta < hoy}<span class="chapa alerta">Caducado</span>{/if}
      </p>
      {#if x.alcance}<p>Cubre: {x.alcance}</p>{/if}
      {#if x.resultado}<p>{x.resultado}</p>{/if}
      {#if x.documento_id}
        <p><a href={resolve('/documentos/[id]', { id: String(x.documento_id) })}>{x.documento}</a></p>
      {/if}
      {#if puede}
        <div class="fila">
          {#if borrando === x.id}
            <span>¿Borrarlo? No se puede deshacer.</span>
            <button class="btn peligro" type="button" disabled={form.ocupado} onclick={() => void borrar(x.id)}>
              Sí, borrar
            </button>
            <button class="btn sutil" type="button" onclick={() => (borrando = null)}>No</button>
          {:else}
            <button class="btn sutil" type="button" onclick={() => abrir(x)}>Cambiar</button>
            <button class="btn sutil" type="button" onclick={() => (borrando = x.id)}>Borrar</button>
          {/if}
        </div>
      {/if}
    </article>
  {:else}
    <p class="muted">Todavía nada. Aquí van las certificaciones, los sellos y los premios.</p>
  {/each}
{/if}

<style>
  form {
    display: grid;
    gap: 12px;
    max-width: 560px;
  }
  label {
    display: grid;
    gap: 4px;
  }
  article {
    padding: 14px 0;
    border-bottom: 1px solid var(--border);
  }
  h3,
  article p {
    margin: 0 0 6px;
  }
</style>
