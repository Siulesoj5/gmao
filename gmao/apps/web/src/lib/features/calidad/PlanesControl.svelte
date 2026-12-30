<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import {
    cuantasSeMiran,
    segunNorma,
    loQueSePide,
    paraQue,
    type PlanControl,
    type VersionControl,
  } from './controles.ts';
  import CurvaMuestreo from './CurvaMuestreo.svelte';
  import FormPlanControl from './FormPlanControl.svelte';

  /** Los planes de control: qué se comprueba en cada caso. Los cambios no valen hasta que se aprueban. */
  let { puede }: { puede: boolean } = $props();
  const leer = () => api('GET', '/api/controles/planes');
  let planes = $state(leer());
  let editando = $state<{ plan: PlanControl | null; version: VersionControl | null } | null>(null);
  const form = new EstadoForm();
  const hacer = (id: number, accion: 'aprobar' | 'descartar' | 'retirar' | 'recuperar') =>
    form.run(async () => {
      await api('POST', '/api/controles/planes/{id}/estado', { params: { id }, body: { accion } });
      avisos.ok('Hecho');
      planes = leer();
    });
</script>

{#if editando}
  <FormPlanControl
    {...editando}
    alGuardar={() => {
      editando = null;
      planes = leer();
    }}
    alCancelar={() => (editando = null)}
  />
{:else}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <Cargando promesa={planes}>
    {#snippet children(l)}
      {#each l as p (p.id)}
        {@const vale = p.versiones.find((v) => v.estado === 'vigente')}
        {@const borrador = p.versiones.find((v) => v.estado === 'borrador')}
        <section>
          <h2>{p.nombre}</h2>
          <p>
            {#if p.retirado}<span class="chapa gris">Ya no se usa</span>
            {:else if vale}<span class="chapa bien">En uso</span>
            {:else}<span class="chapa violeta">Por aprobar</span>{/if}
            {paraQue(p)}
          </p>
          {#if vale}{@render version(vale)}{/if}
          {#if borrador && !p.retirado}
            <div class="cambio">
              <strong>{vale ? 'Cambio por aprobar' : 'Por aprobar'}</strong>
              {borrador.preparada ? `· lo ha preparado ${borrador.preparada}` : ''}
              {@render version(borrador)}
              {#if puede}
                <div class="fila">
                  {#if borrador.puede_aprobar}
                    <button
                      class="btn primario"
                      type="button"
                      disabled={form.ocupado}
                      onclick={() => hacer(p.id, 'aprobar')}
                    >
                      Aprobar
                    </button>
                  {:else}<span class="muted">Lo tiene que aprobar otra persona.</span>{/if}
                  {#if vale}
                    <button
                      class="btn sutil"
                      type="button"
                      disabled={form.ocupado}
                      onclick={() => hacer(p.id, 'descartar')}
                    >
                      Descartar
                    </button>
                  {/if}
                </div>
              {/if}
            </div>
          {/if}
          {#if puede}
            <div class="fila">
              {#if p.retirado}
                <button class="btn" type="button" disabled={form.ocupado} onclick={() => hacer(p.id, 'recuperar')}>
                  Volver a usarlo
                </button>
              {:else}
                <button
                  class="btn"
                  type="button"
                  onclick={() => (editando = { plan: p, version: borrador ?? vale ?? null })}
                >
                  Cambiar
                </button>
                <button class="btn sutil" type="button" disabled={form.ocupado} onclick={() => hacer(p.id, 'retirar')}>
                  Dejar de usarlo
                </button>
              {/if}
            </div>
          {/if}
        </section>
      {:else}
        <p class="muted">
          Todavía no hay ninguno. Un plan de control dice qué hay que medir y qué se acepta, para no decidirlo cada vez.
        </p>
      {/each}
      {#if puede}
        <button class="btn primario" type="button" onclick={() => (editando = { plan: null, version: null })}>
          <Icono nombre="plus" tamano={15} />Nuevo plan de control
        </button>
      {/if}
    {/snippet}
  </Cargando>
{/if}

{#snippet version(v: VersionControl)}
  <ul>
    {#each v.caracteristicas as c (c.clave)}
      <li>
        {c.nombre}{loQueSePide(c) ? `: ${loQueSePide(c)}` : ''}
        {#if c.critica}<span class="chapa alerta">No puede fallar</span>{/if}
      </li>
    {/each}
  </ul>
  <p class="muted">
    {cuantasSeMiran(v.muestreo)}.
    {v.muestreo.norma ? `Según ${segunNorma(v.muestreo.norma)}.` : ''}
    {v.obligatorio ? 'Obligatorio.' : 'Voluntario.'}
    {v.visto_bueno ? 'Lo da por bueno otra persona.' : ''}
  </p>
  {#if v.muestreo.modo !== 'todo'}
    <details>
      <summary>Qué deja pasar</summary>
      <CurvaMuestreo muestreo={v.muestreo} />
    </details>
  {/if}
{/snippet}

<style>
  section {
    border-bottom: 1px solid var(--border);
    padding-bottom: 14px;
    margin-bottom: 14px;
  }
  h2 {
    margin: 0 0 6px;
  }
  p {
    margin: 0 0 8px;
  }
  ul {
    margin: 0 0 6px;
    padding-left: 20px;
  }
  .cambio {
    padding: 12px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--hoja);
    margin-bottom: 10px;
  }
</style>
