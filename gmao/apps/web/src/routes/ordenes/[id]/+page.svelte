<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import Cierre from '#lib/features/ordenes/Cierre.svelte';
  import Materiales from '#lib/features/ordenes/Materiales.svelte';
  import {
    ACCIONES,
    accionPrincipal,
    ESTADOS,
    fechaCorta,
    PRIORIDADES,
    tonoEstado,
    TIPOS,
    type Accion,
  } from '#lib/features/ordenes/etiquetas.ts';
  import { MODALIDADES } from '#lib/features/preventivo/etiquetas.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Estados en los que se pueden sacar repuestos para la orden. */
  const CON_MATERIALES = ['asignada', 'en_curso', 'en_espera'];

  const sesion = leerSesion();
  const id = $derived(Number(page.params.id));
  let version = $state(0);
  const datos = $derived.by(() => {
    void version;
    return api('GET', '/api/ordenes/{id}', { params: { id } }).then(async (orden) => ({
      orden,
      activo: await api('GET', '/api/activos/{id}', { params: { id: orden.activo_id } }),
    }));
  });
  const asignables = $derived(sesion.puede('ordenes.planificar') ? api('GET', '/api/asignables') : Promise.resolve([]));
  let asignado_id = $state(0);
  let comentario = $state('');
  let cerrando = $state(false);
  const form = new EstadoForm();

  async function hacer(accion: Accion, extra: Record<string, unknown> = {}) {
    const r = await api('POST', '/api/ordenes/{id}/acciones', {
      params: { id },
      body: { accion, ...(comentario.trim() ? { comentario: comentario.trim() } : {}), ...extra },
    });
    avisos.ok(`Orden ${ESTADOS[r.estado].toLowerCase()}`);
    comentario = '';
    cerrando = false;
    version++;
  }

  function pulsar(accion: Accion) {
    if (accion === 'terminar') {
      cerrando = true;
      return;
    }
    if (accion === 'asignar' && !asignado_id) {
      form.error = 'Elige a quién asignarla';
      return;
    }
    void form.run(() => hacer(accion, accion === 'asignar' ? { asignado_id } : {}));
  }
</script>

<p><a href={resolve('/ordenes')}>← Órdenes</a></p>
<Cargando promesa={datos}>
  {#snippet children({ orden: o, activo })}
    <h1>OT {o.id} · {o.titulo}</h1>
    <div class="fila">
      <span class="chapa {tonoEstado(o.estado)}">{ESTADOS[o.estado]}</span>
      <span>{TIPOS[o.tipo]}</span>
      {#if o.modalidad}<span class="muted">· {MODALIDADES[o.modalidad] ?? o.modalidad}</span>{/if}
      <span class="muted">· {PRIORIDADES[o.prioridad]}</span>
      {#if o.punto_id}
        <a href={resolve('/preventivo/puntos/[id]', { id: String(o.punto_id) })}>Ver las medidas</a>
      {/if}
    </div>

    <div class="rejilla datos">
      <div class="panel">
        <div class="muted">Máquina</div>
        <a href={resolve('/activos/[id]', { id: String(o.activo_id) })}>{o.activo_codigo} · {o.activo_nombre}</a>
        <div class="muted">{activo.clase ?? 'Sin clase'} · criticidad {activo.criticidad}</div>
      </div>
      <div class="panel">
        <div class="muted">Avisó</div>
        {o.solicitante ?? '—'} · {fechaCorta(o.creada)}
      </div>
      <div class="panel">
        <div class="muted">Asignada a</div>
        {o.asignado ?? 'Nadie todavía'}
      </div>
      {#if o.horas_uso_fallo !== null}
        <div class="panel">
          <div class="muted">Horas de la máquina al fallar</div>
          {o.horas_uso_fallo} h
        </div>
      {/if}
    </div>

    {#if o.descripcion}<p class="panel">{o.descripcion}</p>{/if}

    {#if o.trabajo_realizado}
      <h2>Cierre</h2>
      <div class="panel">
        <p>{o.trabajo_realizado}</p>
        <p class="muted">
          {o.horas_trabajo} h de trabajo{o.horas_parada !== null
            ? ` · ${o.horas_parada} h de parada`
            : ''}{o.coste_materiales !== null ? ` · ${euros(o.coste_materiales)} en materiales` : ''}{o.proveedor
            ? ` · ${o.proveedor}: ${euros(o.coste_externo)}`
            : ''}
        </p>
        {#if o.modo}
          <p>
            Modo <strong>{o.modo}</strong> · mecanismo <strong>{o.mecanismo}</strong> · causa <strong>{o.causa}</strong>
            · detección <strong>{o.deteccion}</strong>
          </p>
        {/if}
      </div>
    {/if}

    {#if sesion.puede('almacen.ver') && (o.materiales.length || CON_MATERIALES.includes(o.estado))}
      <Materiales
        ordenId={o.id}
        activoId={o.activo_id}
        materiales={o.materiales}
        puedeMover={sesion.puede('almacen.consumir') &&
          CON_MATERIALES.includes(o.estado) &&
          (sesion.puede('ordenes.planificar') || o.asignado_id === sesion.yo?.id)}
        alCambiar={() => version++}
      />
    {/if}

    {#if o.acciones.length}
      <h2>Qué puedes hacer</h2>
      <div class="panel acciones">
        {#if o.acciones.includes('asignar')}
          {#await asignables then personas}
            <label class="campo">
              <span>Asignar a</span>
              <select bind:value={asignado_id}>
                <option value={0}>Elige…</option>
                {#each personas as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
              </select>
            </label>
          {/await}
        {/if}
        <label class="campo"><span>Comentario (opcional)</span><input bind:value={comentario} /></label>
        <div class="fila">
          {#each o.acciones as a (a)}
            <button
              class="btn"
              class:primario={a === accionPrincipal(o.acciones)}
              type="button"
              disabled={form.ocupado}
              onclick={() => pulsar(a)}
            >
              {ACCIONES[a]}
            </button>
          {/each}
        </div>
        {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      </div>
      {#if cerrando}
        <Cierre orden={{ ...o, clase_id: activo.clase_id }} alTerminar={(d) => hacer('terminar', d)} />
      {/if}
    {/if}

    <h2>Historial</h2>
    <ol class="historial">
      {#each o.historial as h, i (i)}
        <li>
          <span class="muted">{fechaCorta(h.creado)}</span> · {h.usuario ?? '—'}:
          {h.de ? `${ESTADOS[h.de as keyof typeof ESTADOS]} → ` : ''}<strong>
            {ESTADOS[h.a as keyof typeof ESTADOS]}
          </strong>
          {#if h.comentario}<div class="muted">«{h.comentario}»</div>{/if}
        </li>
      {/each}
    </ol>
  {/snippet}
</Cargando>

<style>
  .datos {
    margin: 24px 0;
  }
  .datos .muted:first-child {
    font-size: 13px;
  }
  .acciones {
    display: grid;
    gap: 12px;
    margin-bottom: 16px;
  }
  .historial {
    display: grid;
    gap: 8px;
  }
</style>
