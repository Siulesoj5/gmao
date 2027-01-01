<script lang="ts">
  import Icono from '#lib/features/marco/Icono.svelte';
  import { untrack } from 'svelte';
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import SelectorMaestro from '#lib/features/maestros/SelectorMaestro.svelte';
  import ProveedoresDe from '#lib/features/proveedores/ProveedoresDe.svelte';
  import SelectorProveedor from '#lib/features/proveedores/SelectorProveedor.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros, fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { conFicha } from '#lib/features/usuarios/ficha-breve.svelte.ts';

  type Orden = Respuesta<'/api/ordenes/{id}'>;

  /**
   * Quién hace la orden: personal propio (interna), un proveedor homologado (externa) o los dos (mixta), con el motivo
   * y el presupuesto del proveedor. Lo técnico lo decide quien planifica; aprobar el gasto es un permiso económico
   * aparte.
   */
  let { orden, alCambiar }: { orden: Orden; alCambiar: () => void } = $props();
  const sesion = leerSesion();
  const o = untrack(() => orden);
  const EJECUCION = { interna: 'Interna (personal propio)', externa: 'Externa (proveedor)', mixta: 'Mixta (los dos)' };
  const abierta = !['terminada', 'cerrada', 'cancelada'].includes(o.estado);
  const puedeCambiar = abierta && sesion.puede('ordenes.planificar') && sesion.tieneModulo('externos');

  let editando = $state(false);
  let ejecucion = $state(o.ejecucion);
  let proveedor_id = $state(o.proveedor_id ?? 0);
  let motivo = $state(o.motivo_externalizacion ?? '');
  let presupuesto = $state<number | null>(o.presupuesto_externo);
  const form = new EstadoForm();

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('PUT', '/api/ordenes/{id}/externalizacion', {
        params: { id: o.id },
        body: {
          ejecucion,
          proveedor_id: ejecucion === 'interna' ? null : proveedor_id || null,
          motivo_externalizacion: ejecucion === 'interna' ? null : motivo || null,
          presupuesto_externo: ejecucion === 'interna' ? null : presupuesto,
        },
      });
      avisos.ok('Guardado');
      editando = false;
      alCambiar();
    });
  }
  const sinAprobar =
    abierta && o.ejecucion !== 'interna' && !!o.presupuesto_externo && !o.gasto_aprobado && !o.gasto_rechazado;
  const queda =
    sinAprobar && (sesion.puede('compras.aprobar') || sesion.puede('costes.ver'))
      ? api('GET', '/api/ordenes/{id}/presupuesto', { params: { id: o.id } }).catch(() => null)
      : Promise.resolve(null);
  /** Por qué se aprueba aunque no llegue el presupuesto. */
  let porque = $state('');
  let rechazando = $state(false);
  let motivoRechazo = $state('');
  async function rechazar(e: SubmitEvent) {
    e.preventDefault();
    try {
      await api('POST', '/api/ordenes/{id}/rechazar-gasto', { params: { id: o.id }, body: { motivo: motivoRechazo } });
      avisos.ok('Gasto rechazado');
      rechazando = false;
      motivoRechazo = '';
      alCambiar();
    } catch (err) {
      avisos.error(mensajeDeError(err));
    }
  }
  async function aprobar() {
    try {
      await api('POST', '/api/ordenes/{id}/aprobar-gasto', {
        params: { id: o.id },
        body: { motivo: porque.trim() },
      });
      avisos.ok('Gasto aprobado');
      alCambiar();
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }
</script>

{#if o.ejecucion !== 'interna' || puedeCambiar}
  <section>
    <h2>Quién la hace</h2>
    {#if !editando}
      <p>
        <strong>{EJECUCION[o.ejecucion]}</strong>
        {#if o.ejecucion !== 'interna'}
          · {o.proveedor ?? 'sin proveedor'}{o.motivo_externalizacion ? ` · motivo: ${o.motivo_externalizacion}` : ''}
          {#if o.presupuesto_externo !== null}
            · presupuesto {euros(o.presupuesto_externo)}
            {#if o.gasto_aprobado}
              <span class="chapa bien">
                Aprobado por <span {...conFicha(o.gasto_aprobado_por_id, o.gasto_aprobado_por)}>
                  {o.gasto_aprobado_por}
                </span>
                el {fechaHora(o.gasto_aprobado)}
              </span>
            {:else if o.gasto_rechazado}
              <span class="chapa alerta">
                Rechazado por <span {...conFicha(o.gasto_rechazado_por_id, o.gasto_rechazado_por)}>
                  {o.gasto_rechazado_por}
                </span>
                el {fechaHora(o.gasto_rechazado)}
              </span>
            {:else}
              <span class="chapa alerta">Gasto sin aprobar</span>
            {/if}
          {/if}
        {/if}
      </p>
      {#if o.gasto_rechazado && !o.gasto_aprobado}
        <p class="muted">
          Motivo: «{o.gasto_rechazo_motivo}». Para seguir, cambia el presupuesto o el proveedor, o hazla interna.
        </p>
      {/if}
      {#await queda then q}
        {#if q?.falta}
          <div class="falta">
            <p><strong>No llega el presupuesto de {q.anio}.</strong></p>
            <ul>
              {#each q.ambitos.filter((a) => a.falta) as a (a.maquina)}
                <li>
                  {a.maquina ? `De ${a.maquina}` : 'De todo el taller'}
                  {a.libre > 0 ? `quedan ${euros(a.libre)}` : 'no queda nada'} y faltan {euros(a.falta)}.
                </li>
              {/each}
            </ul>
            {#if sesion.puede('compras.aprobar')}
              {#if q.para && !q.urgente && !sesion.puede('costes.gestionar')}
                <p>Lo tiene que aprobar alguien que lleve el presupuesto.</p>
              {:else}
                <label>
                  Por qué se aprueba así{q.para ? '' : ', si quieres decirlo'}
                  <input maxlength="300" bind:value={porque} />
                </label>
              {/if}
            {/if}
          </div>
        {/if}
      {/await}
      <div class="fila">
        {#if puedeCambiar && !editando}
          <button class="btn" type="button" onclick={() => (editando = true)}>Cambiar</button>
        {/if}
        {#if o.ejecucion !== 'interna' && o.presupuesto_externo !== null && !o.gasto_aprobado && sesion.puede('compras.aprobar')}
          {#if !o.gasto_rechazado}
            <button class="btn primario" type="button" onclick={aprobar}>Aprobar el gasto</button>
            <button class="btn" type="button" onclick={() => (rechazando = !rechazando)}>Rechazar</button>
          {/if}
        {/if}
      </div>
      {#if rechazando}
        <form class="fila" onsubmit={rechazar}>
          <input
            aria-label="Motivo del rechazo"
            placeholder="Por qué se rechaza (queda en el historial)"
            required
            minlength="3"
            maxlength="300"
            bind:value={motivoRechazo}
          />
          <button class="btn peligro" disabled={motivoRechazo.trim().length < 3}>Rechazar el gasto</button>
          <button class="btn sutil" type="button" onclick={() => (rechazando = false)}>Cancelar</button>
        </form>
      {/if}
    {/if}
    {#if editando}
      <form class="formulario" onsubmit={guardar}>
        <div class="pestanas" role="group" aria-label="Ejecución">
          {#each Object.entries(EJECUCION) as [v, n] (v)}
            <button type="button" aria-pressed={ejecucion === v} onclick={() => (ejecucion = v as typeof ejecucion)}>
              {n}
            </button>
          {/each}
        </div>
        {#if ejecucion !== 'interna'}
          <div class="rejilla">
            <label class="campo">
              <span><Icono nombre="shield-check" tamano={16} />Proveedor (homologado)</span>
              <SelectorProveedor homologado required bind:valor={proveedor_id} />
            </label>
            <label class="campo">
              <span><Icono nombre="message-square" tamano={16} />Motivo</span>
              <SelectorMaestro lista="motivos_externalizacion" required bind:valor={motivo} />
            </label>
            <label class="campo">
              <span><Icono nombre="euro" tamano={16} />Presupuesto del proveedor (€)</span>
              <input placeholder="Añadir" type="number" max="10000000" min="0" step="0.01" bind:value={presupuesto} />
            </label>
          </div>
          <ProveedoresDe
            activo={o.activo_id}
            especialidad={o.especialidad ?? ''}
            alElegir={(id) => (proveedor_id = id)}
          />
          <p class="muted">Cambiar el presupuesto anula la aprobación del gasto.</p>
        {/if}
        {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
        <div class="fila">
          <button class="btn primario" disabled={form.ocupado}>Guardar</button>
          <button class="btn sutil" type="button" onclick={() => (editando = false)}>Cancelar</button>
        </div>
      </form>
    {/if}
  </section>
{/if}

<style>
  .falta {
    margin: 10px 0;
    padding: 10px 14px;
    border-left: 3px solid var(--warn);
  }
  .falta p,
  .falta ul {
    margin: 0 0 6px;
  }
  .falta label {
    display: grid;
    gap: 4px;
    max-width: 520px;
  }
</style>
