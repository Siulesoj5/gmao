<script lang="ts">
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import { fechaHora } from '#lib/ui/formato.ts';
  import { fechaATexto } from '#lib/ui/selector-fecha.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { ESTADO_CAMBIO } from './vista.ts';

  /**
   * Cambios de la configuración guardados para después: los de riesgo que esperan que otra persona los apruebe y los
   * programados para una fecha. Quien lo pidió no lo aprueba: lo anula. Quien lo rechaza dice por qué. Solo aparece
   * si hay alguno abierto; los ya resueltos se ven en «Últimos resueltos».
   */
  let { id, recargas, alCambiar }: { id: number; recargas: number; alCambiar: () => void | Promise<void> } = $props();
  type Cambio = Respuesta<'/api/organizaciones/{id}/configuracion/cambios'>[number];
  let lista = $state<Cambio[]>([]);
  let rechazando = $state<number | null>(null);
  let motivoRechazo = $state('');
  let verResueltos = $state(false);
  const abiertos = $derived(lista.filter((k) => k.estado === 'pendiente' || k.estado === 'aprobado'));
  const resueltos = $derived(lista.filter((k) => k.estado !== 'pendiente' && k.estado !== 'aprobado').slice(0, 10));

  const cargar = async () => {
    try {
      lista = await api('GET', '/api/organizaciones/{id}/configuracion/cambios', { params: { id } });
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  };
  $effect(() => {
    void id;
    void recargas;
    void cargar();
  });

  async function aprobar(k: Cambio) {
    try {
      const r = await api('POST', '/api/organizaciones/{id}/configuracion/cambios/{cambio}/aprobar', {
        params: { id, cambio: k.id },
        body: {},
      });
      avisos.ok(
        r.estado === 'aplicado' ? `Aprobado y aplicado (versión ${r.version})` : 'Aprobado: se aplicará en su fecha',
      );
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
    await alCambiar();
  }

  async function rechazar(k: Cambio) {
    try {
      const r = await api('POST', '/api/organizaciones/{id}/configuracion/cambios/{cambio}/rechazar', {
        params: { id, cambio: k.id },
        body: { motivo: motivoRechazo.trim() },
      });
      avisos.ok(r.estado === 'anulado' ? 'Anulado' : 'Rechazado');
      rechazando = null;
      motivoRechazo = '';
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
    await alCambiar();
  }
</script>

{#if abiertos.length || resueltos.length}
  <section class="cambios" aria-label="Cambios pendientes y programados">
    {#if abiertos.length}
      <h2 class="doc-seccion">Cambios pendientes y programados <span class="n">{abiertos.length}</span></h2>
      <ul class="lista">
        {#each abiertos as k (k.id)}
          <li>
            <div class="cabeza">
              <span class="chapa {ESTADO_CAMBIO[k.estado]?.tono ?? ''}">
                {ESTADO_CAMBIO[k.estado]?.texto ?? k.estado}
              </span>
              <strong>{k.resumen}</strong>
            </div>
            <div class="muted pequeno">
              {k.solicitante}, {fechaHora(k.solicitado)}. Motivo: {k.motivo}
              {#if k.efectivo_desde}· Desde el {fechaATexto(k.efectivo_desde)}{/if}
              {#if k.revisor}· Aprobado por {k.revisor}{/if}
            </div>
            {#if rechazando === k.id}
              <div class="rechazo">
                <input
                  bind:value={motivoRechazo}
                  maxlength="300"
                  aria-label="Motivo"
                  placeholder={k.propio ? 'Motivo (opcional)' : 'Motivo del rechazo'}
                />
                <button class="btn primario" type="button" onclick={() => rechazar(k)}>
                  {k.propio ? 'Anular' : 'Rechazar'}
                </button>
                <button class="btn" type="button" onclick={() => (rechazando = null)}>Cancelar</button>
              </div>
            {:else}
              <div class="botones">
                {#if k.estado === 'pendiente' && !k.propio}
                  <button class="btn primario" type="button" onclick={() => aprobar(k)}>Aprobar</button>
                {/if}
                <button class="btn" type="button" onclick={() => (rechazando = k.id)}>
                  {k.propio ? 'Anular' : 'Rechazar'}
                </button>
                {#if k.estado === 'pendiente' && k.propio}
                  <span class="muted pequeno">Lo tiene que aprobar otra persona.</span>
                {/if}
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
    {#if resueltos.length}
      <button class="enlace" type="button" onclick={() => (verResueltos = !verResueltos)} aria-expanded={verResueltos}>
        {verResueltos ? 'Ocultar' : 'Ver'} los últimos cambios resueltos ({resueltos.length})
      </button>
      {#if verResueltos}
        <ul class="lista resueltos">
          {#each resueltos as k (k.id)}
            <li>
              <span class="chapa {ESTADO_CAMBIO[k.estado]?.tono ?? ''}">
                {ESTADO_CAMBIO[k.estado]?.texto ?? k.estado}
              </span>
              {k.resumen}
              <span class="muted pequeno">
                · {k.solicitante}{#if k.revisor}, revisado por {k.revisor}{/if}{#if k.nota}: {k.nota}{/if}
              </span>
            </li>
          {/each}
        </ul>
      {/if}
    {/if}
  </section>
{/if}

<style>
  .cambios {
    margin-bottom: 16px;
  }
  .lista {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    gap: 8px;
  }
  .lista > li {
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 10px 12px;
  }
  .resueltos > li {
    padding: 6px 10px;
  }
  .cabeza {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  .botones,
  .rechazo {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 8px;
    flex-wrap: wrap;
  }
  .rechazo input {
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
    margin: 8px 0;
  }
</style>
