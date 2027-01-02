<script lang="ts">
  import { noEsta } from '#lib/features/usuarios/personas.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import Adjuntos from '#lib/features/adjuntos/Adjuntos.svelte';
  import Conversacion from '#lib/features/ordenes/Conversacion.svelte';
  import Antecedentes from '#lib/features/ordenes/Antecedentes.svelte';
  import QueSeNota from '#lib/features/ordenes/QueSeNota.svelte';
  import Respuesta from '#lib/features/ordenes/Respuesta.svelte';
  import Checklist from '#lib/features/ordenes/Checklist.svelte';
  import MaquinaFuera from '#lib/features/activos/MaquinaFuera.svelte';
  import Condiciones from '#lib/features/ordenes/Condiciones.svelte';
  import DejarPendiente from '#lib/features/ordenes/DejarPendiente.svelte';
  import Cierre from '#lib/features/ordenes/Cierre.svelte';
  import Materiales from '#lib/features/ordenes/Materiales.svelte';
  import Partes from '#lib/features/ordenes/Partes.svelte';
  import Frenos from '#lib/features/ordenes/Frenos.svelte';
  import Planificacion from '#lib/features/ordenes/Planificacion.svelte';
  import Etiquetas from '#lib/features/ordenes/Etiquetas.svelte';
  import Prioridad from '#lib/features/ordenes/Prioridad.svelte';
  import ControlesDe from '#lib/features/calidad/ControlesDe.svelte';
  import CalidadOrden from '#lib/features/calidad/CalidadOrden.svelte';
  import ServiciosOrden from '#lib/features/servicios/ServiciosOrden.svelte';
  import Cobertura from '#lib/features/ordenes/Cobertura.svelte';
  import FacturaOrden from '#lib/features/costes/FacturaOrden.svelte';
  import InversionOrden from '#lib/features/costes/InversionOrden.svelte';
  import RepartoOrden from '#lib/features/costes/RepartoOrden.svelte';
  import PresupuestoDeOrden from '#lib/features/costes/PresupuestoDeOrden.svelte';
  import Externalizacion from '#lib/features/ordenes/Externalizacion.svelte';
  import PonerOtro from '#lib/features/ordenes/PonerOtro.svelte';
  import Reservar from '#lib/features/ordenes/Reservar.svelte';
  import Urgencia from '#lib/features/ordenes/Urgencia.svelte';
  import Vinculos from '#lib/features/ordenes/Vinculos.svelte';
  import Seguimiento from '#lib/features/ordenes/Seguimiento.svelte';
  import Seguridad from '#lib/features/ordenes/Seguridad.svelte';
  import {
    ACCIONES,
    MOTIVOS_ESPERA,
    MOTIVOS_RECHAZO,
    type MotivoRechazo,
    type MotivoEspera,
    accionPrincipal,
    ESTADOS,
    esPropuesta,
    fechaCorta,
    nombreEstado,
    pasado,
    PRIORIDADES,
    RESULTADOS_INSPECCION,
    tonoEstado,
    TIPOS,
    type Accion,
    type Pendiente,
  } from '#lib/features/ordenes/etiquetas.ts';
  import { avisarCambioDeEstado } from '#lib/features/ordenes/deshacer.ts';
  import { MODALIDADES } from '#lib/features/preventivo/etiquetas.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros, fecha, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { conFicha } from '#lib/features/usuarios/ficha-breve.svelte.ts';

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
  let motivo_espera = $state<MotivoEspera | ''>('');
  let motivo_rechazo = $state<MotivoRechazo | ''>('');
  let area = $state('');
  let encargado = $state(0);
  /** Al no aceptar una propuesta del preventivo, cuándo se vuelve a proponer. */
  let hasta = $state('');
  // Un aviso se puede pasar a cualquiera de la organización, no solo a quien hace órdenes.
  const personasTodas = $derived(
    motivo_rechazo === 'otra_area' ? api('GET', '/api/turnos').then((t) => t.personas) : Promise.resolve([]),
  );
  let pendientes = $state<Pendiente[]>([]);
  let cerrando = $state(false);
  // Antes de empezar en una máquina con riesgos o consignación, se confirma que está consignada y con los EPI.
  let confirmando = $state(false);
  let consignada = $state(false);
  const form = new EstadoForm();
  const yo = $derived(sesion.yo!.id);
  const planifica = $derived(sesion.puede('ordenes.planificar'));

  async function hacer(accion: Accion, extra: Record<string, unknown> = {}) {
    const antes = (await datos).orden.asignado_id;
    const r = await api('POST', '/api/ordenes/{id}/acciones', {
      params: { id },
      body: { accion, ...(comentario.trim() ? { comentario: comentario.trim() } : {}), ...extra },
    });
    avisarCambioDeEstado(id, accion, r.estado, () => version++, antes);
    comentario = '';
    pendientes = [];
    cerrando = false;
    version++;
  }

  /** ¿Trabaja esta persona en la orden? Quien planifica, quien la tiene asignada o quien ayuda. */
  const trabaja = (o: { asignado_id: number | null; ayudantes: { id: number }[] }) =>
    planifica || o.asignado_id === yo || o.ayudantes.some((a) => a.id === yo);

  function quitarReserva(o: { id: number }, r: { repuesto_id: number; cantidad: number }) {
    const params = { id: o.id };
    const { repuesto_id, cantidad } = r;
    void form.run(async () => {
      await api('DELETE', '/api/ordenes/{id}/reservas/{repuesto}', { params: { ...params, repuesto: repuesto_id } });
      avisos.hecho(
        'Reserva quitada',
        () => api('POST', '/api/ordenes/{id}/reservas', { params, body: { repuesto_id, cantidad } }),
        () => version++,
      );
      version++;
    });
  }

  function pulsar(accion: Accion, pideSeguridad: boolean, propuesta: boolean) {
    if (accion === 'terminar') {
      cerrando = true;
      return;
    }
    if (accion === 'iniciar' && pideSeguridad) {
      consignada = false;
      confirmando = true;
      return;
    }
    if (accion === 'rechazar' && propuesta) {
      if (!hasta || !comentario.trim()) {
        form.error = 'Pon cuándo se vuelve a proponer y, en el comentario, por qué no se hace ahora';
        return;
      }
      void form.run(() => hacer('rechazar', { hasta }));
      return;
    }
    if (accion === 'rechazar' && !motivo_rechazo) {
      form.error = 'Elige por qué no sigue el aviso';
      return;
    }
    if (accion === 'rechazar' && motivo_rechazo === 'otra_area' && !(area.trim() && encargado)) {
      form.error = 'Pon a qué área se pasa y quién se va a encargar';
      return;
    }
    if (accion === 'rechazar' && !comentario.trim()) {
      form.error = 'Explica en el comentario por qué se rechaza. Le llegará a quien avisó';
      return;
    }
    if (accion === 'cancelar' && !comentario.trim()) {
      form.error = 'Explica en el comentario por qué se cancela';
      return;
    }
    if (accion === 'pausar' && !motivo_espera) {
      form.error = 'Elige por qué se para';
      return;
    }
    if (accion === 'asignar' && !asignado_id) {
      form.error = 'Elige a quién asignarla';
      return;
    }
    if (accion === 'cerrar' && pendientes.some((x) => !x.que.trim() || !x.responsable_id || !x.limite)) {
      form.error = 'De lo que queda pendiente falta qué es, quién se encarga o para cuándo';
      return;
    }
    const pasa = motivo_rechazo === 'otra_area' ? { area: area.trim(), persona_id: encargado } : {};
    const extra =
      accion === 'asignar'
        ? { asignado_id }
        : accion === 'pausar'
          ? { motivo_espera }
          : accion === 'rechazar'
            ? { motivo_rechazo, ...pasa }
            : accion === 'cerrar' && pendientes.length
              ? { condiciones: pendientes.map((x) => ({ ...x, que: x.que.trim() })) }
              : {};
    void form.run(() => hacer(accion, extra));
  }
</script>

<p><a href={resolve('/ordenes')}>← Órdenes</a></p>
<Cargando promesa={datos}>
  {#snippet children({ orden: o, activo })}
    <h1>OT {o.id} · {o.titulo}</h1>
    <div class="fila cabecera">
      <span class="chapa {tonoEstado(o.estado)}">{nombreEstado(o)}</span>
      {#if o.maquina_parada && !['terminada', 'cerrada', 'cancelada'].includes(o.estado)}
        <span class="chapa alerta">Máquina parada</span>
      {/if}
      {#if o.riesgo}<span class="chapa alerta">Peligro</span>{/if}
      {#if pasado(o.vence)}<span class="chapa alerta">Fuera de plazo</span>{/if}
      {#if o.tipo_inspeccion}<span class="chapa aviso">Inspección obligatoria</span>{/if}
      <span>{TIPOS[o.tipo]}</span>
      {#if o.modalidad}<span class="muted">· {MODALIDADES[o.modalidad] ?? o.modalidad}</span>{/if}
      <span class="muted">· {PRIORIDADES[o.prioridad]}</span>
      {#if o.punto_id}
        <a href={resolve('/preventivo/puntos/[id]', { id: String(o.punto_id) })}>Ver las medidas</a>
      {/if}
    </div>

    {#if o.estado === 'cerrada'}
      <p><a href={resolve('/ordenes/[id]/expediente', { id: String(o.id) })}>Todo lo que se hizo, en una hoja</a></p>
    {/if}

    <Etiquetas orden={o} {planifica} alCambiar={() => version++} />

    <div class="rejilla datos">
      <div class="panel">
        <div class="muted">Máquina</div>
        <a href={resolve('/activos/[id]', { id: String(o.activo_id) })}>{o.activo_codigo} · {o.activo_nombre}</a>
        <div class="muted">{activo.clase ?? 'Sin clase'} · criticidad {activo.criticidad}</div>
      </div>
      <div class="panel">
        <div class="muted">{o.solicitante ? 'Avisó' : 'Creada'}</div>
        <span {...conFicha(o.solicitante_id, o.solicitante)}>
          {o.solicitante ?? (o.plan_id ? 'Plan preventivo' : '—')}
        </span>
        · {fechaCorta(o.creada)}
      </div>
      <div class="panel">
        <div class="muted">Asignada a</div>
        <span {...conFicha(o.asignado_id, o.asignado)}>{o.asignado ?? 'Nadie todavía'}</span>
        {#if o.ayudantes.length}<div class="muted">
            Con {#each o.ayudantes as a, i (a.id)}{i ? ', ' : ''}<span {...conFicha(a.id, a.nombre)}>
                {a.nombre}
              </span>{/each}
          </div>{/if}
      </div>
      {#if o.fecha_programada || o.horas_estimadas !== null}
        <div class="panel">
          <div class="muted">Programada</div>
          {o.fecha_programada ? fecha(o.fecha_programada) : 'Sin día'}{o.horas_estimadas !== null
            ? ` · ${numero(o.horas_estimadas)} h previstas`
            : ''}
        </div>
      {/if}
      {#if o.horas_uso_fallo !== null}
        <div class="panel">
          <div class="muted">Horas de la máquina al fallar</div>
          {o.horas_uso_fallo} h
        </div>
      {/if}
    </div>

    {#if !['cerrada', 'cancelada'].includes(o.estado)}<MaquinaFuera activo={o.activo_id} />{/if}

    {#if o.condiciones.length}{#key o}<Condiciones orden={o} {planifica} alCambiar={() => version++} />{/key}{/if}

    {#if o.descripcion}<p class="panel descripcion">{o.descripcion}</p>{/if}

    {#key o}<Urgencia orden={o} alCambiar={() => version++} />{/key}
    {#key o}<Respuesta orden={o} alCambiar={() => version++} />{/key}

    {#key o}<Cobertura orden={o} alCambiar={() => version++} />{/key}
    {#key o}<Antecedentes orden={o.id} alCambiar={() => version++} />{/key}
    <Prioridad orden={o} {planifica} alCambiar={() => version++} />

    {#if o.tipo === 'correctiva'}{#key o}<QueSeNota orden={o} alCambiar={() => version++} />{/key}{/if}

    <Conversacion orden={o} {planifica} alCambiar={() => version++} />

    {#if planifica && !['terminada', 'cerrada', 'cancelada'].includes(o.estado)}
      {#await asignables then personas}
        <Planificacion orden={o} {personas} alCambiar={() => version++} />
      {/await}
    {/if}

    {#key o}<Frenos orden={o} alCambiar={() => version++} />{/key}

    {#key o}
      <Externalizacion orden={o} alCambiar={() => version++} />
      <PresupuestoDeOrden orden={o.id} />
      {#key o}<FacturaOrden orden={o.id} alCambiar={() => version++} />{/key}
      <RepartoOrden orden={o.id} maquina={o.activo_id} />
      <InversionOrden orden={o.id} />
      <ServiciosOrden orden={o} alCambiar={() => version++} />
      <ControlesDe orden={o.id} cerrada={['terminada', 'cerrada', 'cancelada', 'rechazada'].includes(o.estado)} />
      <CalidadOrden orden={o.id} />
    {/key}

    <Seguridad orden={o} {planifica} alCambiar={() => version++} />

    {#if o.trabajo_realizado}
      <h2>Cierre</h2>
      <div class="panel">
        <p>{o.trabajo_realizado}</p>
        {#if o.resultado_inspeccion}
          <p>
            Resultado de la inspección:
            <strong>{RESULTADOS_INSPECCION[o.resultado_inspeccion]}</strong>
          </p>
        {/if}
        <p class="muted">
          {numero(o.horas_trabajo)} h de trabajo{o.horas_parada !== null
            ? ` · ${numero(o.horas_parada)} h de parada`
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
        {#if o.tipo_reparacion_nombre}<p>Qué se hizo: <strong>{o.tipo_reparacion_nombre}</strong></p>{/if}
      </div>
    {/if}

    {#if o.tareas.length}
      <Checklist
        ordenId={o.id}
        tareas={o.tareas}
        editable={o.estado === 'en_curso' && trabaja(o)}
        firma={o.estado === 'en_curso' &&
        (['ordenes.avisar', 'ordenes.ejecutar', 'ordenes.planificar'] as const).some((p) => sesion.puede(p))
          ? { yo, trabaja: o.asignado_id === yo || o.ayudantes.some((a) => a.id === yo) }
          : undefined}
        decide={['en_curso', 'en_espera', 'terminada'].includes(o.estado) && trabaja(o)}
        alCambiar={() => version++}
      />
    {/if}

    {@const puedeReservar =
      planifica &&
      sesion.tieneModulo('almacen') &&
      ['pendiente', 'asignada', 'en_curso', 'en_espera'].includes(o.estado)}
    {#if o.reservas.length || puedeReservar}
      <section>
        <h2>Repuestos previstos</h2>
        <p class="muted">Reservados en el almacén para esta orden hasta que se saquen.</p>
        <ul>
          {#each o.reservas as r (r.repuesto_id)}
            <li>
              {r.codigo} · {r.descripcion}: {numero(r.cantidad)}
              {r.unidad}
              {#if r.en_lugar_de}<span class="muted">en lugar de {r.en_lugar_de}</span>{/if}
              {#if r.sacada >= r.cantidad}<span class="chapa bien">Sacado</span>{:else if r.sacada > 0}<span
                  class="muted"
                >
                  (sacado {numero(r.sacada)})
                </span>{/if}
              {#if puedeReservar && r.sacada === 0}
                <button class="btn sutil" type="button" onclick={() => quitarReserva(o, r)}>Quitar</button>
              {/if}
            </li>
          {/each}
        </ul>
        {#if o.reservas.length && sesion.tieneModulo('almacen')}
          {#key o}<PonerOtro ordenId={o.id} puedeCambiar={puedeReservar} alCambiar={() => version++} />{/key}
        {/if}
        {#if puedeReservar}<Reservar ordenId={o.id} reservas={o.reservas} alCambiar={() => version++} />{/if}
      </section>
    {/if}

    {#if o.partes.length || (sesion.puede('ordenes.ejecutar') && ['asignada', 'en_curso', 'en_espera', 'terminada'].includes(o.estado) && trabaja(o))}
      {#await asignables then personas}
        <Partes
          ordenId={o.id}
          partes={o.partes}
          correcciones={o.correcciones}
          puedeCorregir={sesion.puede('ordenes.ejecutar') && !['cerrada', 'cancelada'].includes(o.estado)}
          {yo}
          {planifica}
          {personas}
          puedeApuntar={sesion.puede('ordenes.ejecutar') &&
            ['asignada', 'en_curso', 'en_espera', 'terminada'].includes(o.estado) &&
            trabaja(o)}
          alCambiar={() => version++}
        />
      {/await}
    {/if}

    {#if sesion.puede('almacen.ver') && sesion.tieneModulo('almacen') && (o.materiales.length || CON_MATERIALES.includes(o.estado))}
      <Materiales
        ordenId={o.id}
        activoId={o.activo_id}
        materiales={o.materiales}
        puedeMover={sesion.puede('almacen.consumir') && CON_MATERIALES.includes(o.estado) && trabaja(o)}
        alCambiar={() => version++}
      />
      {#if sesion.puede('almacen.consumir') && CON_MATERIALES.includes(o.estado)}
        <p>
          <a class="btn" href="{resolve('/almacen/solicitudes')}?orden={o.id}">
            <Icono nombre="shopping-cart" tamano={15} />Pedir que se compre algo
          </a>
        </p>
      {/if}
    {/if}

    {#if o.acciones.length}
      <h2>Qué puedes hacer</h2>
      <div class="formulario">
        {#if o.acciones.includes('asignar')}
          {#await asignables then personas}
            <label class="campo">
              <span><Icono nombre="user" tamano={16} />Asignar a</span>
              <select bind:value={asignado_id}>
                <option value={0}>Elige…</option>
                {#each personas as p (p.id)}
                  <option value={p.id}>
                    {p.nombre}{p.especialidad ? ` (${p.especialidad.replaceAll('_', ' ')})` : ''} · {p.ordenes_abiertas}
                    {p.ordenes_abiertas === 1 ? 'orden' : 'órdenes'}{p.horas_pendientes
                      ? `, ${numero(p.horas_pendientes)} h`
                      : ''}{noEsta(p.no_esta)}
                  </option>
                {/each}
              </select>
            </label>
          {/await}
        {/if}
        {#if o.acciones.includes('pausar')}
          <label class="campo">
            <span><Icono nombre="timer" tamano={16} />Si se para, por qué</span>
            <select bind:value={motivo_espera}>
              <option value="">Elige…</option>
              {#each Object.entries(MOTIVOS_ESPERA) as [v, n] (v)}<option value={v}>{n}</option>{/each}
            </select>
          </label>
        {/if}
        {#if o.acciones.includes('rechazar') && esPropuesta(o)}
          <label class="campo">
            <span><Icono nombre="calendar" tamano={16} />Si no se hace ahora, volver a proponerla el</span>
            <CampoFecha bind:value={hasta} />
          </label>
        {:else if o.acciones.includes('rechazar')}
          <label class="campo">
            <span><Icono nombre="x" tamano={16} />Si no sigue, por qué</span>
            <select bind:value={motivo_rechazo}>
              <option value="">Elige…</option>
              {#each Object.entries(MOTIVOS_RECHAZO) as [v, n] (v)}<option value={v}>{n}</option>{/each}
            </select>
          </label>
          {#if motivo_rechazo === 'otra_area'}
            <label class="campo">
              <span><Icono nombre="users" tamano={16} />A qué área</span>
              <input maxlength="80" placeholder="Calidad, prevención, informática…" bind:value={area} />
            </label>
            {#await personasTodas then personas}
              <label class="campo">
                <span><Icono nombre="user" tamano={16} />Quién se va a encargar</span>
                <select bind:value={encargado}>
                  <option value={0}>Elige…</option>
                  {#each personas as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
                </select>
              </label>
            {/await}
          {/if}
        {/if}
        {#if o.validacion === 'otra'}
          <p class="muted">Has trabajado en esta orden: la tiene que validar otra persona.</p>
        {:else if o.validacion === 'explicar'}
          <p class="muted">
            Es un trabajo delicado y lo has hecho tú. Como nadie más puede validarlo, explica en el comentario cómo has
            comprobado que está bien.
          </p>
        {/if}
        {#if o.acciones.includes('cerrar') && o.validacion !== 'otra' && o.admite_condiciones}
          <DejarPendiente bind:lista={pendientes} />
        {/if}
        <label class="campo">
          <span><Icono nombre="message-square" tamano={16} />Comentario</span><input
            placeholder="Añadir"
            bind:value={comentario}
          />
        </label>
        <div class="fila">
          {#each o.acciones.filter((a) => a !== 'cerrar' || o.validacion !== 'otra') as a (a)}
            <button
              class="btn"
              class:primario={a === accionPrincipal(o.acciones)}
              type="button"
              disabled={form.ocupado}
              onclick={() => pulsar(a, o.pide_seguridad, esPropuesta(o))}
            >
              {a === 'rechazar' && esPropuesta(o) ? 'No hacerla ahora' : ACCIONES[a]}
            </button>
          {/each}
        </div>
        {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      </div>
      {#if confirmando}
        <div class="panel confirmar" role="dialog" aria-label="Confirmar la seguridad">
          <h3>Antes de empezar</h3>
          {#if o.seguridad.consignacion}<p class="texto">{o.seguridad.consignacion}</p>{/if}
          {#if o.seguridad.epis}<p><strong>EPI:</strong> {o.seguridad.epis}</p>{/if}
          <label class="fila">
            <input type="checkbox" bind:checked={consignada} />
            He consignado la máquina (sin energía, bloqueada y señalizada) y llevo los EPI.
          </label>
          <div class="fila">
            <button
              class="btn primario"
              type="button"
              disabled={!consignada || form.ocupado}
              onclick={() =>
                form.run(async () => {
                  await hacer('iniciar', { seguridad: true });
                  confirmando = false;
                })}
            >
              Empezar
            </button>
            <button class="btn sutil" type="button" onclick={() => (confirmando = false)}>Cancelar</button>
          </div>
        </div>
      {/if}
      {#if cerrando}
        <Cierre orden={{ ...o, clase_id: activo.clase_id }} alTerminar={(d) => hacer('terminar', d)} />
      {/if}
    {/if}

    <Adjuntos
      entidad="orden"
      id={o.id}
      {yo}
      puedeSubir={sesion.puede('ordenes.avisar') && !['cerrada', 'cancelada'].includes(o.estado)}
      puedeBorrarTodo={planifica}
    />

    <Seguimiento orden={o} {planifica} />
    <Vinculos orden={o} {planifica} alCambiar={() => version++} />

    <h2>Historial</h2>
    <ol class="historial">
      {#each o.historial as h, i (i)}
        <li>
          <span class="muted">{fechaCorta(h.creado)}</span> ·
          <span {...conFicha(h.usuario_id, h.usuario)}>{h.usuario ?? '—'}</span>:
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
  .historial {
    display: grid;
    gap: 8px;
  }
  .cabecera {
    flex-wrap: wrap;
  }
  .descripcion,
  .texto {
    white-space: pre-line;
  }
  .confirmar {
    display: grid;
    gap: 10px;
    margin-bottom: 16px;
    border-left: 4px solid var(--warn);
  }
  .confirmar h3 {
    margin: 0;
  }
  section {
    margin: 24px 0;
  }
</style>
