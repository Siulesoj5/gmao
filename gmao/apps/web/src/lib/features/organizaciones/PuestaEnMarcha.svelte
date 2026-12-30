<script lang="ts">
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';

  /**
   * Puesta en marcha de una organización: los pasos para dejarla lista, con lo obligatorio primero. Mientras falte algo
   * obligatorio no se puede empezar a usar; lo recomendado se avisa, pero no frena. Cada paso lleva a donde se hace:
   * un apartado de esta ficha o, para personas y ubicaciones, la pantalla de siempre dentro de la organización.
   */
  type Datos = Respuesta<'/api/organizaciones/{id}/puesta-en-marcha'>;
  type Paso = Datos['pasos'][number];
  type Apartado = NonNullable<Paso['apartado']>;
  let {
    id,
    recargas,
    alIr,
    alEmpezar,
  }: {
    id: number;
    recargas: number;
    alIr: (apartado: Apartado) => void;
    alEmpezar: (estado: 'prueba' | 'activa') => Promise<void>;
  } = $props();
  const sesion = leerSesion();
  let datos = $state<Datos | null>(null);
  let ocupado = $state(false);

  const cargar = async () => {
    try {
      datos = await api('GET', '/api/organizaciones/{id}/puesta-en-marcha', { params: { id } });
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  };
  $effect(() => {
    void id;
    void recargas;
    void cargar();
  });

  const ESTADO_PREPARACION = {
    lista: { texto: 'Lista para empezar', tono: 'bien' },
    usable: { texto: 'Se puede empezar; queda algo recomendado', tono: 'aviso' },
    incompleta: { texto: 'Falta algo obligatorio', tono: 'alerta' },
  } as const;

  /** Las pantallas de personas y ubicaciones trabajan en la organización en la que se está: se entra en esta antes. */
  async function irA(p: Paso) {
    if (p.apartado) return alIr(p.apartado);
    if (!p.ruta) return;
    try {
      if (sesion.yo?.organizacion?.id !== id) await sesion.cambiarOrganizacion(id);
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- la ruta es una de las fijas del servidor
      await goto(`${resolve('/')}${p.ruta.slice(1)}`);
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }

  async function empezar(estado: 'prueba' | 'activa') {
    ocupado = true;
    try {
      await alEmpezar(estado);
      await cargar();
    } finally {
      ocupado = false;
    }
  }
</script>

{#if datos}
  {@const prep = datos.preparacion}
  <div class="cabecera">
    <span class="chapa {ESTADO_PREPARACION[prep.estado].tono}">{ESTADO_PREPARACION[prep.estado].texto}</span>
    <span class="muted">{prep.hechos} de {prep.total} pasos hechos</span>
  </div>
  <progress max="100" value={prep.porcentaje} aria-label="Preparación: {prep.porcentaje} %"></progress>

  <ol class="pasos">
    {#each datos.pasos as p (p.clave)}
      <li class:hecho={p.hecho}>
        <span class="marca" aria-hidden="true">
          <Icono nombre={p.hecho ? 'check' : p.obligatorio ? 'circle-alert' : 'square-dashed'} tamano={16} />
        </span>
        <div class="texto">
          <strong>{p.nombre}</strong>
          <span class="tipo">{p.obligatorio ? 'Obligatorio' : 'Recomendado'}{p.hecho ? ' · hecho' : ''}</span>
          <p class="muted">{p.detalle}</p>
        </div>
        {#if !p.hecho && (p.apartado || p.ruta)}
          <button class="btn" type="button" onclick={() => irA(p)}>
            {p.ruta ? 'Ir dentro de ella' : 'Hacerlo'}<Icono nombre="arrow-right" tamano={15} />
          </button>
        {/if}
      </li>
    {/each}
  </ol>

  {#if datos.estado === 'alta'}
    <div class="fila">
      <button
        class="btn primario"
        type="button"
        disabled={ocupado || prep.falta.length > 0}
        onclick={() => empezar('activa')}
      >
        <Icono nombre="circle-play" tamano={15} />Empezar a usarla
      </button>
      <button class="btn" type="button" disabled={ocupado || prep.falta.length > 0} onclick={() => empezar('prueba')}>
        <Icono nombre="flask-conical" tamano={15} />Empezar en prueba
      </button>
    </div>
    {#if prep.falta.length}
      <p class="muted" role="status">Para empezar falta {prep.falta.join(' y ')}.</p>
    {/if}
  {:else}
    <p class="muted">Ya no está en alta: estos pasos quedan como comprobación.</p>
  {/if}
{:else}
  <p class="muted" role="status">Cargando…</p>
{/if}

<style>
  .cabecera {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }
  progress {
    width: 100%;
    margin: 0.5rem 0 1rem;
  }
  .pasos {
    list-style: none;
    padding: 0;
    margin: 0 0 1rem;
    display: grid;
    gap: 0.5rem;
  }
  .pasos li {
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: start;
    gap: 0.75rem;
    padding: 0.75rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
  }
  .marca {
    color: var(--danger);
    padding-top: 2px;
  }
  .hecho .marca {
    color: var(--ok);
  }
  .texto p {
    margin: 0.25rem 0 0;
  }
  .tipo {
    margin-left: 0.5rem;
    font-size: 0.85em;
    color: var(--muted);
  }
</style>
