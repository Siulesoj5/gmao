<script lang="ts">
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import { fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import TablaDiferencias from './TablaDiferencias.svelte';
  import { ORIGEN_VERSION } from './vista.ts';

  /**
   * Historial de la configuración: cada versión con quién, cuándo, por qué y qué cambió. Se compara una versión con
   * cómo está ahora y se puede restaurar, con motivo: restaurar crea una versión nueva, no borra ninguna, y pasa por
   * las mismas comprobaciones que un cambio a mano (puede quedar pendiente si es de riesgo).
   */
  let {
    id,
    recargas,
    tipos,
    alCambiar,
  }: { id: number; recargas: number; tipos: Record<string, string>; alCambiar: () => void | Promise<void> } = $props();
  type Version = Respuesta<'/api/organizaciones/{id}/configuracion/versiones'>[number];
  type Diferencias = Respuesta<'/api/organizaciones/{id}/configuracion/versiones/comparar'>['diferencias'];
  let versiones = $state<Version[]>([]);
  let abierto = $state(false);
  let elegida = $state<number | null>(null);
  let conAhora = $state<Diferencias | null>(null);
  let motivo = $state('');

  const cargar = async () => {
    try {
      versiones = await api('GET', '/api/organizaciones/{id}/configuracion/versiones', { params: { id } });
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  };
  $effect(() => {
    void id;
    void recargas;
    elegida = null;
    conAhora = null;
    void cargar();
  });

  async function comparar(numero: number) {
    if (elegida === numero) {
      elegida = null;
      return;
    }
    elegida = numero;
    conAhora = null;
    motivo = '';
    try {
      conAhora = (
        await api('GET', '/api/organizaciones/{id}/configuracion/versiones/comparar', {
          params: { id },
          query: { desde: numero },
        })
      ).diferencias;
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }

  async function restaurar(numero: number) {
    try {
      const r = await api('POST', '/api/organizaciones/{id}/configuracion/versiones/{numero}/restaurar', {
        params: { id, numero },
        body: { motivo: motivo.trim() },
      });
      if (r.pendiente) avisos.show('La restauración es de riesgo: queda pendiente de que la apruebe otra persona');
      else avisos.ok(`Restaurada la versión ${numero} (nueva versión ${r.version})`);
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
    await alCambiar();
  }
</script>

<div class="cabeza-seccion">
  <h2 class="doc-seccion">Historial <span class="n">{versiones.length}</span></h2>
  {#if versiones.length}
    <button class="enlace" type="button" aria-expanded={abierto} onclick={() => (abierto = !abierto)}>
      {abierto ? 'Ocultar' : 'Ver'} las versiones
    </button>
  {/if}
</div>
{#if !versiones.length}
  <p class="muted pequeno">Aún no hay versiones: la primera se guarda con el primer cambio.</p>
{:else if abierto}
  <ol class="versiones">
    {#each versiones as v, i (v.numero)}
      <li>
        <div class="fila">
          <span class="numero">v{v.numero}</span>
          <div class="texto">
            <div>
              <strong>{ORIGEN_VERSION[v.origen] ?? v.origen}</strong>
              <span class="muted pequeno">· {[fechaHora(v.creada), v.autor].filter(Boolean).join(' · ')}</span>
            </div>
            {#if v.motivo}<div class="pequeno">{v.motivo}</div>{/if}
            {#if v.cambios.length}
              <div class="muted pequeno">{v.cambios.map((d) => d.nombre).join(' · ')}</div>
            {/if}
          </div>
          {#if i > 0}
            <button class="btn" type="button" aria-expanded={elegida === v.numero} onclick={() => comparar(v.numero)}>
              {elegida === v.numero ? 'Cerrar' : 'Comparar con ahora'}
            </button>
          {:else}
            <span class="chapa bien">Actual</span>
          {/if}
        </div>
        {#if elegida === v.numero && conAhora}
          <div class="detalle">
            <TablaDiferencias {tipos} diferencias={conAhora} antes="Ahora" despues="En la v{v.numero}" />
            {#if conAhora.length}
              <div class="restaurar">
                <input
                  bind:value={motivo}
                  maxlength="300"
                  aria-label="Motivo de la restauración"
                  placeholder="Motivo de la restauración"
                />
                <button
                  class="btn primario"
                  type="button"
                  disabled={!motivo.trim()}
                  onclick={() => restaurar(v.numero)}
                >
                  Restaurar la v{v.numero}
                </button>
              </div>
            {/if}
          </div>
        {/if}
      </li>
    {/each}
  </ol>
{/if}

<style>
  .cabeza-seccion {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
  }
  .versiones {
    list-style: none;
    padding: 0;
    margin: 0;
    border: 1px solid var(--border);
    border-radius: 8px;
  }
  .versiones > li + li {
    border-top: 1px solid var(--border);
  }
  .fila {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 12px;
  }
  .numero {
    font-variant-numeric: tabular-nums;
    color: var(--muted);
    min-width: 32px;
  }
  .texto {
    flex: 1;
    min-width: 0;
  }
  .detalle {
    padding: 0 12px 12px 56px;
  }
  .restaurar {
    display: flex;
    gap: 8px;
    margin-top: 8px;
    flex-wrap: wrap;
  }
  .restaurar input {
    flex: 1 1 240px;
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
