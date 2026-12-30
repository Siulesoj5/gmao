<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CabeceraCalidad from '#lib/features/mejora/CabeceraCalidad.svelte';
  import Alcance from '#lib/features/sistema-calidad/Alcance.svelte';
  import FormProceso from '#lib/features/sistema-calidad/FormProceso.svelte';
  import FormRevision from '#lib/features/sistema-calidad/FormRevision.svelte';
  import FormRiesgo from '#lib/features/sistema-calidad/FormRiesgo.svelte';
  import Objetivos from '#lib/features/sistema-calidad/Objetivos.svelte';
  import Procesos from '#lib/features/sistema-calidad/Procesos.svelte';
  import Requisitos from '#lib/features/sistema-calidad/Requisitos.svelte';
  import Revisiones from '#lib/features/sistema-calidad/Revisiones.svelte';
  import Riesgos from '#lib/features/sistema-calidad/Riesgos.svelte';
  import type { Proceso } from '#lib/features/sistema-calidad/vista.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';

  /** Cómo trabaja la organización: qué abarca, sus procesos, lo que tiene que cumplir y lo que puede pasar. */
  const VISTAS = [
    { ver: 'procesos', nombre: 'Procesos' },
    { ver: 'requisitos', nombre: 'Requisitos' },
    { ver: 'riesgos', nombre: 'Riesgos y oportunidades' },
    { ver: 'objetivos', nombre: 'Objetivos' },
    { ver: 'revisiones', nombre: 'Revisión por la dirección' },
  ] as const;
  const puede = leerSesion().puede('ordenes.planificar');
  const ver = $derived(VISTAS.find((v) => v.ver === page.url.searchParams.get('ver'))?.ver ?? 'procesos');
  /** Solo lo de un proceso, si se llega desde él. */
  const solo = $derived(Number(page.url.searchParams.get('proceso')) || null);
  const deEse = <T extends { proceso_id: number | null }>(l: readonly T[]) =>
    solo ? l.filter((x) => x.proceso_id === solo) : l;
  /** Lo que se añade desde la cabecera. Los requisitos y los objetivos tienen su botón en la lista. */
  const NUEVO = {
    procesos: { que: 'proceso', nombre: 'Añadir un proceso' },
    riesgos: { que: 'riesgo', nombre: 'Apuntar uno' },
    revisiones: { que: 'revision', nombre: 'Preparar una' },
  } as const;
  let version = $state(0);
  let abierto = $state.raw<Proceso | 'proceso' | 'riesgo' | 'revision' | null>(null);
  const datos = $derived(
    (void version,
    Promise.all([
      api('GET', '/api/sistema-calidad'),
      ver === 'requisitos' ? api('GET', '/api/sistema-calidad/requisitos') : [],
      ver === 'riesgos' ? api('GET', '/api/sistema-calidad/riesgos') : [],
      ver === 'objetivos' ? api('GET', '/api/sistema-calidad/objetivos') : null,
      ver === 'revisiones' ? api('GET', '/api/sistema-calidad/revisiones') : [],
    ])),
  );
</script>

<CabeceraCalidad actual="sistema">
  {#snippet herramientas()}
    {#if puede && !abierto && ver !== 'requisitos' && ver !== 'objetivos'}
      <button class="btn primario" type="button" onclick={() => (abierto = NUEVO[ver].que)}>
        <Icono nombre="plus" tamano={15} />{NUEVO[ver].nombre}
      </button>
    {/if}
  {/snippet}
</CabeceraCalidad>
{#if abierto === 'riesgo'}
  <FormRiesgo
    alGuardar={(id) => goto(resolve('/sistema-calidad/riesgos/[id]', { id: String(id) }))}
    alCancelar={() => (abierto = null)}
  />
{:else if abierto === 'revision'}
  <FormRevision
    alGuardar={(id) => goto(resolve('/sistema-calidad/revisiones/[id]', { id: String(id) }))}
    alCancelar={() => (abierto = null)}
  />
{:else}
  {#if !abierto}
    <nav class="fila vistas" aria-label="Qué se ve">
      {#each VISTAS as v (v.ver)}
        <a
          class="btn"
          class:elegida={v.ver === ver}
          aria-current={v.ver === ver ? 'page' : undefined}
          href="{resolve('/sistema-calidad')}?ver={v.ver}"
        >
          {v.nombre}
        </a>
      {/each}
    </nav>
  {/if}
  <Cargando promesa={datos}>
    {#snippet children([s, requisitos, riesgos, objetivos, revisiones])}
      {#if abierto}
        <FormProceso
          inicial={typeof abierto === 'object' ? abierto : null}
          procesos={s.procesos}
          alGuardar={() => {
            abierto = null;
            version++;
          }}
          alCancelar={() => (abierto = null)}
        />
      {:else}
        {#if solo && ver !== 'procesos'}
          <p>
            Solo lo de «{s.procesos.find((p) => p.id === solo)?.nombre ?? ''}».
            <a href="{resolve('/sistema-calidad')}?ver={ver}">Ver todo</a>
          </p>
        {/if}
        {#if ver === 'requisitos'}
          <Requisitos
            lista={deEse(requisitos)}
            procesos={s.procesos.filter((p) => !p.retirado)}
            puede={s.puede}
            alCambiar={() => version++}
          />
        {:else if objetivos}
          <Objetivos datos={objetivos} procesos={s.procesos.filter((p) => !p.retirado)} alCambiar={() => version++} />
        {:else if ver === 'revisiones'}
          <Revisiones lista={revisiones} />
        {:else if ver === 'riesgos'}
          <Riesgos lista={deEse(riesgos)} />
        {:else}
          <Alcance datos={s} alCambiar={() => version++} />
          {#if s.procesos.length}
            <Procesos datos={s} alElegir={(p) => (abierto = p)} />
          {:else}
            <p class="muted">
              Todavía no hay ningún proceso. Son las partes del trabajo: qué recibe cada una, qué da y quién la lleva.
            </p>
          {/if}
        {/if}
      {/if}
    {/snippet}
  </Cargando>
{/if}

<style>
  .vistas {
    margin-bottom: 16px;
  }
  .elegida {
    border-color: var(--accent);
    font-weight: 600;
  }
</style>
