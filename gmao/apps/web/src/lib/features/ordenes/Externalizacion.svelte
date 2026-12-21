<script lang="ts">
  import { untrack } from 'svelte';
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros, fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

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
  const proveedores = puedeCambiar
    ? api('GET', '/api/proveedores').then((l) => l.filter((p) => p.activo))
    : Promise.resolve([]);
  const motivos = puedeCambiar
    ? api('GET', '/api/maestros/{lista}', { params: { lista: 'motivos_externalizacion' } }).then((m) =>
        m.filas.filter((f) => f.activo),
      )
    : Promise.resolve([]);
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
      await api('POST', '/api/ordenes/{id}/aprobar-gasto', { params: { id: o.id } });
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
    <p>
      <strong>{EJECUCION[o.ejecucion]}</strong>
      {#if o.ejecucion !== 'interna'}
        · {o.proveedor ?? 'sin proveedor'}{o.motivo_externalizacion ? ` · motivo: ${o.motivo_externalizacion}` : ''}
        {#if o.presupuesto_externo !== null}
          · presupuesto {euros(o.presupuesto_externo)}
          {#if o.gasto_aprobado}
            <span class="chapa bien">Aprobado por {o.gasto_aprobado_por} el {fechaHora(o.gasto_aprobado)}</span>
          {:else if o.gasto_rechazado}
            <span class="chapa alerta">Rechazado por {o.gasto_rechazado_por} el {fechaHora(o.gasto_rechazado)}</span>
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
              <span>Proveedor (homologado)</span>
              <select bind:value={proveedor_id} required>
                <option value={0}>Elige…</option>
                {#await proveedores then lista}
                  {#each lista as p (p.id)}
                    <option value={p.id} disabled={!p.homologacion_vigente}>
                      {p.nombre}{p.homologacion_vigente ? '' : ' (homologación no vigente)'}
                    </option>
                  {/each}
                {/await}
              </select>
            </label>
            <label class="campo">
              <span>Motivo</span>
              <select bind:value={motivo} required>
                <option value="">Elige…</option>
                {#await motivos then lista}
                  {#each lista as m (m.codigo)}<option value={m.codigo}>{m.nombre}</option>{/each}
                {/await}
              </select>
            </label>
            <label class="campo">
              <span>Presupuesto del proveedor (€)</span>
              <input type="number" min="0" step="0.01" bind:value={presupuesto} />
            </label>
          </div>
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
