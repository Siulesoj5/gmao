<script lang="ts">
  import { untrack } from 'svelte';
  import { api } from '#lib/api/client.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { CUANTO, DISPOSICIONES, type Ficha, GRAVEDADES, IMPACTOS } from './vista.ts';

  /** Lo que se decide sobre una no conformidad. Se puede guardar a medias. */
  let { ficha, alGuardar, alCancelar }: { ficha: Ficha; alGuardar: () => void; alCancelar: () => void } = $props();
  const x = untrack(() => ficha);
  let titulo = $state(x.titulo);
  let descripcion = $state(x.descripcion);
  let requisito = $state(x.requisito);
  let evidencia = $state(x.evidencia);
  let gravedad = $state<NonNullable<Ficha['gravedad']> | ''>(x.gravedad ?? '');
  let contencion = $state(x.contencion);
  let alcance = $state(x.alcance);
  let disposicion = $state<NonNullable<Ficha['disposicion']> | ''>(x.disposicion ?? '');
  let disposicion_detalle = $state(x.disposicion_detalle);
  let necesita = $state(x.necesita_accion === null ? '' : x.necesita_accion ? 'si' : 'no');
  let necesita_motivo = $state(x.necesita_motivo);
  let analisis_id = $state(x.analisis_id ?? 0);
  let responsable_id = $state(x.responsable_id ?? 0);
  let fecha_objetivo = $state(x.fecha_objetivo ?? '');
  type Impacto = keyof typeof IMPACTOS;
  const impactos = Object.entries(IMPACTOS) as [Impacto, string][];
  const impacto = $state(
    Object.fromEntries(impactos.map(([k]) => [k, x[`impacto_${k}`] ?? ''])) as Record<
      Impacto,
      keyof typeof CUANTO | ''
    >,
  );
  const personas = api('GET', '/api/asignables');
  const analisis = api('GET', '/api/analisis');
  const form = new EstadoForm();

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('PUT', '/api/no-conformidades/{id}', {
        params: { id: x.id },
        body: {
          ...{ titulo, descripcion, requisito, evidencia, contencion, alcance, disposicion_detalle, necesita_motivo },
          gravedad: gravedad || null,
          impacto_seguridad: impacto.seguridad || null,
          impacto_ambiente: impacto.ambiente || null,
          impacto_produccion: impacto.produccion || null,
          impacto_coste: impacto.coste || null,
          impacto_calidad: impacto.calidad || null,
          disposicion: disposicion || null,
          necesita_accion: necesita === '' ? null : necesita === 'si',
          analisis_id: analisis_id || null,
          responsable_id: responsable_id || null,
          fecha_objetivo: fecha_objetivo || null,
        },
      });
      avisos.ok('Guardado');
      alGuardar();
    });
  }
</script>

<form onsubmit={guardar}>
  <label>Título <input required maxlength="160" bind:value={titulo} /></label>
  <label>Qué ha pasado <textarea required maxlength="2000" bind:value={descripcion}></textarea></label>
  <label>Qué se incumple <textarea required maxlength="1000" bind:value={requisito}></textarea></label>
  <label>Cómo se sabe <textarea maxlength="2000" bind:value={evidencia}></textarea></label>
  <div class="dos">
    <label>
      Cómo de grave es
      <select bind:value={gravedad}>
        <option value="">Sin valorar</option>
        {#each Object.entries(GRAVEDADES) as [v, g] (v)}<option value={v}>{g.nombre}</option>{/each}
      </select>
    </label>
    <label>
      Quién la lleva
      <select bind:value={responsable_id}>
        <option value={0}>Nadie todavía</option>
        {#await personas then l}{#each l as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}{/await}
      </select>
    </label>
    <label>Cerrada antes del <CampoFecha bind:value={fecha_objetivo} /></label>
  </div>
  <fieldset>
    <legend>A qué perjudica</legend>
    <div class="cinco">
      {#each impactos as [k, n] (k)}
        <label>
          {n}
          <select bind:value={impacto[k]}>
            <option value="">Sin valorar</option>
            {#each Object.entries(CUANTO) as [v, c] (v)}<option value={v}>{c}</option>{/each}
          </select>
        </label>
      {/each}
    </div>
  </fieldset>
  <label>Qué se hizo nada más verlo <textarea maxlength="2000" bind:value={contencion}></textarea></label>
  <label>
    A qué más puede afectar
    <textarea maxlength="2000" placeholder="Otras piezas, otras máquinas, trabajos anteriores" bind:value={alcance}
    ></textarea>
  </label>
  <div class="dos">
    <label>
      Qué se hace con lo que está mal
      <select bind:value={disposicion}>
        <option value="">Sin decidir</option>
        {#each Object.entries(DISPOSICIONES) as [v, n] (v)}<option value={v}>{n}</option>{/each}
      </select>
    </label>
    {#if disposicion}
      <label>
        {disposicion === 'concesion' ? 'En qué condiciones se acepta' : 'Detalle'}
        <input required={disposicion === 'concesion'} maxlength="1000" bind:value={disposicion_detalle} />
        {#if disposicion === 'concesion'}<small class="muted">
            Cuántas piezas, hasta cuándo. Hay que autorizarlo.
          </small>{/if}
      </label>
    {/if}
  </div>
  <div class="dos">
    <label>
      ¿Hay que quitar la causa para que no se repita?
      <select bind:value={necesita}>
        <option value="">Sin decidir</option><option value="si">Sí</option><option value="no">No hace falta</option>
      </select>
    </label>
    {#if necesita === 'no'}
      <label>Por qué no <input required maxlength="500" bind:value={necesita_motivo} /></label>
    {:else if necesita === 'si'}
      <label>
        Análisis de la causa
        <select bind:value={analisis_id}>
          <option value={0}>Ninguno</option>
          {#await analisis then l}{#each l as a (a.id)}<option value={a.id}>{a.titulo}</option>{/each}{/await}
        </select>
      </label>
    {/if}
  </div>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>Guardar</button>
    <button class="btn sutil" type="button" onclick={alCancelar}>Cancelar</button>
  </div>
</form>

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
  }
  fieldset {
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    padding: 0 0 6px;
  }
  .cinco {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
    gap: 12px;
  }
  .dos {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 14px;
  }
</style>
