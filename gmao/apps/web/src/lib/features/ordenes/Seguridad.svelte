<script lang="ts">
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { PERMISOS_TRABAJO, type Orden } from './etiquetas.ts';
  import { conFicha } from '#lib/features/usuarios/ficha-breve.svelte.ts';

  type Detalle = Respuesta<'/api/ordenes/{id}'>;

  /**
   * Seguridad de la orden: riesgos de la máquina, cómo consignarla (dejarla sin energía, bloqueada y señalizada), los
   * EPI y el permiso de trabajo si lo pide. La evaluación de riesgos y la planificación preventiva son obligación de
   * la empresa (Ley 31/1995, art. 16); aquí solo se recuerdan en el momento de trabajar y queda constancia de quién
   * confirmó que la máquina estaba consignada.
   */
  let { orden, planifica, alCambiar }: { orden: Detalle; planifica: boolean; alCambiar: () => void } = $props();
  const form = new EstadoForm();
  const abierta = $derived(['pendiente', 'asignada', 'en_espera'].includes(orden.estado));

  function autorizar() {
    void form.run(async () => {
      await api('POST', '/api/ordenes/{id}/permiso', { params: { id: orden.id } });
      avisos.ok('Permiso de trabajo autorizado');
      alCambiar();
    });
  }
  const permiso = (p: Orden['permiso']) => PERMISOS_TRABAJO[p];
</script>

{#if orden.pide_seguridad || orden.permiso}
  <section class="seguridad">
    <h2>Seguridad</h2>
    {#if orden.seguridad.riesgos.length}
      <div class="fila riesgos">
        {#each orden.seguridad.riesgos as r (r.codigo)}<span class="chapa aviso">{r.nombre}</span>{/each}
      </div>
    {/if}
    <dl class="datos">
      {#if orden.seguridad.consignacion}
        <dt>Consignación</dt>
        <dd class="texto">{orden.seguridad.consignacion}</dd>
      {/if}
      {#if orden.seguridad.epis}
        <dt>EPI</dt>
        <dd>{orden.seguridad.epis}</dd>
      {/if}
      {#if orden.permiso}
        <dt>Permiso de trabajo</dt>
        <dd>
          {permiso(orden.permiso)} ·
          {#if orden.permiso_autorizado}
            <span class="chapa bien">Autorizado</span>
            <span class="muted">
              por <span
                {...conFicha(orden.seguridad.permiso_autorizado_por_id, orden.seguridad.permiso_autorizado_por)}
              >
                {orden.seguridad.permiso_autorizado_por ?? '—'}
              </span>, {fechaHora(orden.permiso_autorizado)}
            </span>
          {:else}
            <span class="chapa alerta">Sin autorizar</span>
            {#if planifica && abierta}
              <button class="btn" type="button" disabled={form.ocupado} onclick={autorizar}>Autorizar</button>
            {:else}
              <span class="muted">No se puede empezar hasta que el responsable lo autorice.</span>
            {/if}
          {/if}
        </dd>
      {/if}
      {#if orden.seguridad_confirmada}
        <dt>Consignación confirmada</dt>
        <dd>
          <span {...conFicha(orden.seguridad.confirmada_por_id, orden.seguridad.confirmada_por)}>
            {orden.seguridad.confirmada_por ?? '—'}
          </span>, {fechaHora(orden.seguridad_confirmada)}
        </dd>
      {/if}
    </dl>
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  </section>
{/if}

<style>
  .riesgos {
    flex-wrap: wrap;
    margin-bottom: 8px;
  }
  .texto {
    white-space: pre-line;
  }
</style>
