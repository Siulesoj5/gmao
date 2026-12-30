<script lang="ts">
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { descargarJson, fecha } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Cierre de una organización, paso a paso: empezarlo (pasa a «en baja» y fija cuánto se conservan los datos),
   * revocar los accesos, parar las integraciones, exportar si lo autoriza quien administra la de arriba, archivar y,
   * pasado el plazo, eliminar. Solo toca esta organización. La auditoría y los documentos se conservan siempre.
   */
  type Datos = Respuesta<'/api/organizaciones/{id}/cierre'>;
  type Paso = Datos['pasos'][number];
  let { id, recargas, alCambiar }: { id: number; recargas: number; alCambiar: () => Promise<void> } = $props();
  let datos = $state<Datos | null>(null);
  let ocupado = $state(false);
  let motivo = $state('');
  let dias = $state(365);
  let motivoExportacion = $state('');

  const cargar = async () => {
    try {
      datos = await api('GET', '/api/organizaciones/{id}/cierre', { params: { id } });
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  };
  $effect(() => {
    void id;
    void recargas;
    void cargar();
  });

  async function hacer(accion: () => Promise<unknown>, hecho: string) {
    ocupado = true;
    try {
      await accion();
      avisos.ok(hecho);
      await alCambiar();
      await cargar();
    } catch (e) {
      avisos.error(mensajeDeError(e));
    } finally {
      ocupado = false;
    }
  }
  const params = $derived({ id });
  const empezar = () =>
    hacer(
      () => api('POST', '/api/organizaciones/{id}/cierre', { params, body: { motivo, dias_conservacion: dias } }),
      'Cierre empezado: la organización está en baja',
    );
  const estado = (e: 'archivada' | 'eliminada') =>
    hacer(
      () =>
        api('POST', '/api/organizaciones/{id}/estado', {
          params,
          body: { estado: e, motivo: datos?.cierre?.motivo ?? 'Cierre' },
        }),
      e === 'archivada' ? 'Archivada' : 'Eliminada',
    );
  async function descargar() {
    await hacer(async () => {
      const e = await api('GET', '/api/organizaciones/{id}/cierre/exportacion', { params });
      descargarJson(`${e.organizacion.codigo}-exportacion.json`, e);
    }, 'Exportación descargada');
  }
  function accion(p: Paso): { texto: string; hacer: () => Promise<void> } | null {
    if (p.hecho || !datos) return null;
    if (p.clave === 'accesos')
      return {
        texto: 'Revocar los accesos',
        hacer: () =>
          hacer(() => api('POST', '/api/organizaciones/{id}/cierre/revocar-accesos', { params }), 'Accesos revocados'),
      };
    if (p.clave === 'integraciones')
      return {
        texto: 'Parar las integraciones',
        hacer: () =>
          hacer(
            () => api('POST', '/api/organizaciones/{id}/cierre/parar-integraciones', { params }),
            'Integraciones paradas',
          ),
      };
    if (p.clave === 'exportacion' && datos.cierre?.exportacion_autorizada)
      return { texto: 'Descargar', hacer: descargar };
    if (p.clave === 'archivo' && datos.estado === 'baja')
      return { texto: 'Archivar', hacer: () => estado('archivada') };
    return null;
  }
</script>

{#if !datos}
  <p class="muted" role="status">Cargando…</p>
{:else if !datos.cierre}
  <p class="muted">
    Cerrar la organización revoca los accesos de su gente, para sus integraciones, permite exportar sus datos si lo
    autoriza quien administra la de arriba y, pasado el plazo de conservación, eliminarla. Solo toca esta organización:
    antes hay que cerrar o mover las de debajo que sigan en uso. La auditoría y los documentos se conservan siempre.
  </p>
  <form
    class="formulario"
    onsubmit={(e) => {
      e.preventDefault();
      void empezar();
    }}
  >
    <label class="campo">
      <span><Icono nombre="file-text" tamano={16} />Motivo</span>
      <input placeholder="Obligatorio (queda en la auditoría)" required maxlength="300" bind:value={motivo} />
    </label>
    <label class="campo">
      <span><Icono nombre="clock" tamano={16} />Días que se conservan sus datos</span>
      <input type="number" min="0" max="3650" required bind:value={dias} />
    </label>
    <div class="fila">
      <button class="btn peligro" disabled={ocupado || !motivo.trim()}>
        <Icono nombre="log-out" tamano={15} />Empezar el cierre
      </button>
    </div>
  </form>
{:else}
  {@const c = datos.cierre}
  <p class="muted">
    Empezado el {fecha(c.iniciado)}{c.iniciado_por ? ` por ${c.iniciado_por}` : ''}: {c.motivo}. Sus datos se conservan
    hasta el {fecha(c.conservar_hasta)}.
  </p>
  <ol class="pasos">
    {#each datos.pasos as p (p.clave)}
      {@const a = accion(p)}
      <li class:hecho={p.hecho}>
        <span class="marca" aria-hidden="true">
          <Icono nombre={p.hecho ? 'check' : p.obligatorio ? 'circle-alert' : 'square-dashed'} tamano={16} />
        </span>
        <div class="texto">
          <strong>{p.nombre}</strong>
          <span class="tipo">{p.obligatorio ? 'Obligatorio' : 'Si se autoriza'}{p.hecho ? ' · hecho' : ''}</span>
          <p class="muted">{p.detalle}</p>
          {#if p.clave === 'exportacion' && !p.hecho && !c.exportacion_autorizada && datos.puede_autorizar}
            <div class="autorizar">
              <input
                placeholder="Motivo de la autorización"
                aria-label="Motivo de la autorización"
                maxlength="300"
                bind:value={motivoExportacion}
              />
              <button
                class="btn"
                type="button"
                disabled={ocupado || !motivoExportacion.trim()}
                onclick={() =>
                  hacer(
                    () =>
                      api('POST', '/api/organizaciones/{id}/cierre/autorizar-exportacion', {
                        params,
                        body: { motivo: motivoExportacion },
                      }),
                    'Exportación autorizada',
                  )}
              >
                Autorizar
              </button>
            </div>
          {/if}
        </div>
        {#if a}
          <button class="btn" type="button" disabled={ocupado} onclick={a.hacer}>{a.texto}</button>
        {/if}
      </li>
    {/each}
  </ol>
  <p class="muted">
    Se conservan siempre, también al eliminarla, {datos.evidencia.auditoria} apuntes de auditoría y
    {datos.evidencia.documentos} documentos. Al eliminarla se borran los datos personales de su gente.
  </p>
  {#if datos.estado === 'archivada'}
    <div class="fila">
      <button
        class="btn peligro"
        type="button"
        disabled={ocupado || datos.falta_para_eliminar.length > 0}
        onclick={() => estado('eliminada')}
      >
        <Icono nombre="trash-2" tamano={15} />Eliminar
      </button>
    </div>
  {/if}
  {#if datos.falta_para_eliminar.length && datos.estado !== 'eliminada'}
    <p class="muted" role="status">Para eliminarla falta {datos.falta_para_eliminar.join(', ')}.</p>
  {/if}
{/if}

<style>
  .pasos {
    list-style: none;
    padding: 0;
    margin: 1rem 0;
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
  .autorizar {
    display: flex;
    gap: 0.5rem;
    margin-top: 0.5rem;
  }
  .autorizar input {
    flex: 1;
  }
</style>
