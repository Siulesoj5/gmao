<script lang="ts">
  import { untrack } from 'svelte';
  import { api } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import Puntos from './Puntos.svelte';
  import type { Fallo, FichaAmfe } from './vista.ts';

  /** Apuntar un fallo posible, o cambiar lo que dice. Los puntos de uno ya apuntado se cambian aparte, con su porqué. */
  let {
    amfe,
    fallo = null,
    alGuardar,
    alCancelar,
  }: { amfe: FichaAmfe; fallo?: Fallo | null; alGuardar: () => void; alCancelar: () => void } = $props();
  const x = untrack(() => amfe);
  const f = untrack(() => fallo);
  let elemento_id = $state(f?.elemento_id ?? 0);
  let funcion = $state(f?.funcion ?? '');
  let como = $state(f?.fallo ?? '');
  let efecto = $state(f?.efecto ?? '');
  let causa = $state(f?.causa ?? '');
  let control = $state(f?.control ?? '');
  let puntos = $state({ gravedad: 0, frecuencia: 0, deteccion: 0 });
  const form = new EstadoForm();
  // Las piezas de esa clase de máquina.
  const subunidades = Promise.all([
    api('GET', '/api/taxonomia'),
    x.clase_id || !x.activo_id ? null : api('GET', '/api/activos/{id}', { params: { id: x.activo_id } }),
  ])
    .then(([t, a]) => t.clases.find((c) => c.id === (x.clase_id ?? a?.clase_id))?.subunidades ?? [])
    .catch(() => []);

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const body = {
        ...{ elemento_id: elemento_id || null, funcion: funcion.trim(), fallo: como.trim(), efecto: efecto.trim() },
        ...{ causa, control },
      };
      if (f) await api('PUT', '/api/amfes/{id}/filas/{fila}', { params: { id: x.id, fila: f.id }, body });
      else await api('POST', '/api/amfes/{id}/filas', { params: { id: x.id }, body: { ...body, ...puntos } });
      avisos.ok('Guardado');
      alGuardar();
    });
  }
</script>

<form onsubmit={guardar}>
  {#await subunidades then l}
    {#if l.length}
      <label>
        Qué pieza
        <select bind:value={elemento_id}>
          <option value={0}>Ninguna en concreto</option>
          {#each l as s (s.id)}
            <optgroup label={s.nombre}>
              {#each s.elementos as el (el.id)}<option value={el.id}>{el.nombre}</option>{/each}
            </optgroup>
          {/each}
        </select>
      </label>
    {/if}
  {/await}
  <label>Para qué sirve <input required maxlength="300" placeholder="Sujetar el eje" bind:value={funcion} /></label>
  <label>Cómo puede fallar <input required maxlength="300" placeholder="Se gripa" bind:value={como} /></label>
  <label>
    Qué pasaría
    <textarea required maxlength="500" placeholder="La máquina se para y se raya el eje" bind:value={efecto}></textarea>
  </label>
  <label>Por qué podría pasar <input maxlength="500" placeholder="Falta de grasa" bind:value={causa} /></label>
  <label>
    Qué se hace ya para evitarlo o verlo
    <input maxlength="500" placeholder="Engrase mensual" bind:value={control} />
  </label>
  {#if !f}<Puntos escala={x.escala} bind:puntos />{/if}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>Guardar</button>
    <button class="btn sutil" type="button" onclick={alCancelar}>Cancelar</button>
  </div>
</form>

<style>
  form {
    display: grid;
    gap: 12px;
    max-width: 560px;
    margin: 12px 0;
  }
  label {
    display: grid;
    gap: 4px;
  }
</style>
