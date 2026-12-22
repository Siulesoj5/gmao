<script lang="ts">
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import TablaDiferencias from './TablaDiferencias.svelte';

  /**
   * Plantillas de configuración: se guarda lo puesto en esta organización para usarlo en ella o en las de debajo. Antes
   * de aplicar una se ve qué cambiaría y qué se deja fuera porque lo impone una organización de arriba. Aplicarla es un
   * cambio más: crea una versión y, si es de riesgo, puede quedar pendiente de aprobación.
   */
  let {
    id,
    recargas,
    tipos,
    alCambiar,
  }: { id: number; recargas: number; tipos: Record<string, string>; alCambiar: () => void | Promise<void> } = $props();
  type Plantilla = Respuesta<'/api/organizaciones/{id}/configuracion/plantillas'>[number];
  type Previa = Respuesta<'/api/organizaciones/{id}/configuracion/plantillas/{plantilla}/diferencias'>;
  let plantillas = $state<Plantilla[]>([]);
  let nombre = $state('');
  let descripcion = $state('');
  let guardando = $state(false);
  let revisando = $state<number | null>(null);
  let previa = $state<Previa | null>(null);

  const cargar = async () => {
    try {
      plantillas = await api('GET', '/api/organizaciones/{id}/configuracion/plantillas', { params: { id } });
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  };
  $effect(() => {
    void id;
    void recargas;
    revisando = null;
    previa = null;
    void cargar();
  });

  async function guardar() {
    try {
      await api('POST', '/api/organizaciones/{id}/configuracion/plantillas', {
        params: { id },
        body: { nombre: nombre.trim(), descripcion: descripcion.trim() },
      });
      avisos.ok('Plantilla guardada');
      nombre = '';
      descripcion = '';
      guardando = false;
      await cargar();
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }

  async function revisar(p: Plantilla) {
    if (revisando === p.id) {
      revisando = null;
      return;
    }
    revisando = p.id;
    previa = null;
    try {
      previa = await api('GET', '/api/organizaciones/{id}/configuracion/plantillas/{plantilla}/diferencias', {
        params: { id, plantilla: p.id },
      });
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }

  async function aplicar(p: Plantilla) {
    try {
      const r = await api('POST', '/api/organizaciones/{id}/configuracion/plantillas/{plantilla}/aplicar', {
        params: { id, plantilla: p.id },
        body: {},
      });
      if (r.pendiente) avisos.show('Es un cambio de riesgo: queda pendiente de que lo apruebe otra persona');
      else avisos.ok(`Plantilla aplicada (versión ${r.version})`);
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
    await alCambiar();
  }

  async function archivar(p: Plantilla) {
    try {
      await api('POST', '/api/organizaciones/{id}/configuracion/plantillas/{plantilla}/archivar', {
        params: { id, plantilla: p.id },
      });
      avisos.ok('Plantilla archivada');
      await cargar();
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }
</script>

<div class="cabeza-seccion">
  <h2 class="doc-seccion">Plantillas <span class="n">{plantillas.length}</span></h2>
  <button class="enlace" type="button" aria-expanded={guardando} onclick={() => (guardando = !guardando)}>
    Guardar esta configuración como plantilla
  </button>
</div>
{#if guardando}
  <form
    class="nueva"
    onsubmit={(e) => {
      e.preventDefault();
      void guardar();
    }}
  >
    <input bind:value={nombre} maxlength="80" required aria-label="Nombre de la plantilla" placeholder="Nombre" />
    <input bind:value={descripcion} maxlength="300" aria-label="Descripción" placeholder="Descripción (opcional)" />
    <button class="btn primario" type="submit" disabled={!nombre.trim()}>Guardar</button>
  </form>
  <p class="muted pequeno">Se guarda lo puesto en esta organización, no lo que hereda.</p>
{/if}
{#if !plantillas.length}
  <p class="muted pequeno">No hay plantillas que se puedan usar aquí.</p>
{:else}
  <ul class="plantillas">
    {#each plantillas as p (p.id)}
      <li>
        <div class="fila">
          <div class="texto">
            <strong>{p.nombre}</strong>
            <span class="muted pequeno">
              · {p.elementos}
              {p.elementos === 1 ? 'valor' : 'valores'}{#if !p.propia}
                · de {p.de}{/if}
            </span>
            {#if p.descripcion}<div class="muted pequeno">{p.descripcion}</div>{/if}
          </div>
          <button class="btn" type="button" aria-expanded={revisando === p.id} onclick={() => revisar(p)}>
            {revisando === p.id ? 'Cerrar' : 'Revisar y aplicar'}
          </button>
          {#if p.propia}
            <button class="btn" type="button" onclick={() => archivar(p)}>Archivar</button>
          {/if}
        </div>
        {#if revisando === p.id && previa}
          <div class="detalle">
            <TablaDiferencias {tipos} diferencias={previa.diferencias} antes="Ahora" despues="Con la plantilla" />
            {#if previa.omitidos.length}
              <p class="muted pequeno">
                Se deja fuera: {previa.omitidos.map((o) => `${o.nombre} (${o.motivo})`).join('; ')}.
              </p>
            {/if}
            {#if previa.diferencias.length}
              <button class="btn primario" type="button" onclick={() => aplicar(p)}>Aplicar la plantilla</button>
            {/if}
          </div>
        {/if}
      </li>
    {/each}
  </ul>
{/if}

<style>
  .cabeza-seccion {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
  }
  .nueva {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }
  .nueva input:first-child {
    flex: 0 1 220px;
  }
  .nueva input:nth-child(2) {
    flex: 1 1 260px;
  }
  .plantillas {
    list-style: none;
    padding: 0;
    margin: 0;
    border: 1px solid var(--border);
    border-radius: 8px;
  }
  .plantillas > li + li {
    border-top: 1px solid var(--border);
  }
  .fila {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 12px;
  }
  .texto {
    flex: 1;
    min-width: 0;
  }
  .detalle {
    padding: 0 12px 12px;
  }
  .pequeno {
    font-size: 13px;
  }
  .enlace {
    border: 0;
    background: none;
    padding: 0;
    font: inherit;
    font-size: 13px;
    color: var(--link);
    cursor: pointer;
  }
</style>
