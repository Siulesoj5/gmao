<script lang="ts">
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { PRIORIDADES, TIPOS } from '#lib/features/ordenes/etiquetas.ts';
  import { consecuencias, faltaEnPalabras, pideMotivo } from '#lib/features/plan/cambio.ts';
  import MotivoCambio from '#lib/features/plan/MotivoCambio.svelte';
  import CargaFutura from '#lib/features/plan/CargaFutura.svelte';
  import Borradores from '#lib/features/plan/Borradores.svelte';
  import Turno from '#lib/features/plan/Turno.svelte';
  import Semana from '#lib/features/plan/Semana.svelte';
  import { page } from '$app/state';
  import { colocar, posicionAhora, reloj, turnoDe } from '#lib/features/plan/dia.ts';
  import Avatar from '#lib/ui/Avatar.svelte';
  import Grupo from '#lib/ui/Grupo.svelte';
  import { Plegados, Recordado } from '#lib/ui/recordar.svelte.ts';
  import SelectorVista from '#lib/ui/SelectorVista.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { AVISOS_VISITA, ESTADOS_VISITA } from '#lib/features/servicios/vista.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal, numero, sumarDias } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { conFicha } from '#lib/features/usuarios/ficha-breve.svelte.ts';

  /**
   * Planificación: a la izquierda, las órdenes por programar (sin día, sin persona o atrasadas); a la derecha, la
   * semana por persona (una casilla por día con su carga) o la línea de tiempo de un día. Se programa arrastrando una
   * orden a la casilla de una persona y un día (o a su fila en la línea de tiempo), o con los desplegables de la
   * tarjeta (en el móvil). Debajo, plegadas, las ventanas en que producción deja parar una máquina.
   * La cartera (backlog) se mide en semanas de trabajo del equipo; una cartera sana suele estar entre 2 y 4 semanas
   * (Palmer, «Maintenance Planning and Scheduling Handbook», 4.ª ed., McGraw-Hill, 2019).
   */
  const sesion = leerSesion();
  type Plan = Awaited<ReturnType<typeof cargar>>;
  type OrdenPlan = Plan['ordenes'][number];
  const DIAS = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
  const DIAS_LARGOS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  /** La jornada empieza a las 7:00 en la línea de tiempo. */
  const INICIO = 7;
  const VISTAS = [
    { valor: 'semana', nombre: 'Semana', icono: 'calendar' },
    { valor: 'dia', nombre: 'Línea de tiempo', icono: 'list' },
    { valor: 'carga', nombre: 'Trabajo que viene', icono: 'activity' },
  ] as const;
  type Vista = (typeof VISTAS)[number]['valor'];
  const vista = new Recordado<Vista>(
    'plan.vista',
    'semana',
    VISTAS.map((v) => v.valor),
  );
  const plegados = new Plegados('plan', ['ventanas']);
  let especialidad = $state('');
  let abierta = $state(0);
  /** La que se está adelantando o retrasando. */
  let cambiando = $state(0);

  const lunesDe = (f: string) => {
    const d = new Date(`${f}T12:00:00Z`);
    return sumarDias(f, -((d.getUTCDay() + 6) % 7));
  };
  let desde = $state(lunesDe(page.url.searchParams.get('dia') ?? fechaLocal()));
  const hasta = $derived(sumarDias(desde, 6));
  const dias = $derived(Array.from({ length: 7 }, (_, i) => sumarDias(desde, i)));
  const hoy = fechaLocal();
  let diaElegido = $state(fechaLocal());
  // El día de la línea de tiempo sigue a la semana: si se cambia de semana, su lunes (o hoy, si es esta).
  $effect(() => {
    if (diaElegido < desde || diaElegido > hasta) diaElegido = hoy >= desde && hoy <= hasta ? hoy : desde;
  });
  const ahora = new Date();
  const horaAhora = ahora.getHours() + ahora.getMinutes() / 60;
  const rango = $derived(
    `${Number(desde.slice(8))}${desde.slice(5, 7) === hasta.slice(5, 7) ? '' : ` ${MESES[Number(desde.slice(5, 7)) - 1]}`} – ${Number(hasta.slice(8))} ${MESES[Number(hasta.slice(5, 7)) - 1]} ${hasta.slice(0, 4)}`,
  );
  let version = $state(0);
  const cargar = (d: string, h: string) => api('GET', '/api/plan', { query: { desde: d, hasta: h } });
  const plan = $derived.by(() => {
    void version;
    return cargar(desde, hasta);
  });
  // Los planes en borrador. Dentro de uno, lo que se mueve no cambia nada de verdad.
  let borrador = $state(0);
  let borradores = $state.raw<Respuesta<'/api/plan/borradores'> | null>(null);
  $effect(() => {
    void version;
    const lunes = desde;
    api('GET', '/api/plan/borradores', { query: { dia: lunes } }).then(
      (r) => {
        if (lunes === desde) borradores = r;
      },
      () => (borradores = null),
    );
  });
  const enBorrador = $derived(borradores?.borradores.find((b) => b.id === borrador));
  function irASemana(lunes: string) {
    desde = lunes;
    borrador = 0;
    borradores = null;
  }
  const activos = api('GET', '/api/activos');
  // Nombres de las especialidades (en las órdenes va el código).
  let especialidades = $state<Record<string, string>>({});
  void api('GET', '/api/maestros/{lista}', { params: { lista: 'especialidades' } }).then(
    (m) => (especialidades = Object.fromEntries(m.filas.map((f) => [f.codigo, f.nombre]))),
  );
  const form = new EstadoForm();

  const deEspecialidad = (e: string | null) => !especialidad || e === especialidad;
  const porProgramar = (p: Plan) =>
    p.ordenes.filter(
      (o) => deEspecialidad(o.especialidad) && (!o.fecha_programada || o.fecha_programada < desde || !o.asignado_id),
    );
  /** Por qué va en ese puesto: lo mismo que mira el servidor para ordenarlas, en el mismo orden. */
  const porQue = (o: OrdenPlan) =>
    [
      `${o.plan_prioridad ? 'puesta como ' : ''}${PRIORIDADES[turnoDe(o)]?.toLowerCase()}`,
      o.limite ? `hasta el ${fecha(o.limite)}` : 'sin plazo',
      `máquina ${o.criticidad}`,
      `del ${fecha(o.creada)}`,
    ].join(', ');
  const personasDe = (p: Plan) => p.personas.filter((x) => deEspecialidad(x.especialidad));
  /** Lunes a viernes, y sábado y domingo solo si hay algo programado o alguien trabaja. */
  const diasVisibles = (p: Plan) =>
    dias.filter(
      (d, i) =>
        i < 5 ||
        p.ordenes.some((o) => o.fecha_programada === d && o.asignado_id) ||
        p.personas.some((x) => libres(x, d) > 0),
    );
  /** Las horas con las que se puede contar ese día: su turno, sin el descanso, las otras tareas ni las ausencias. */
  const deDia = (x: Pick<Plan['personas'][number], 'dias'>, d: string) => x.dias.find((y) => y.dia === d);
  const libres = (x: Pick<Plan['personas'][number], 'dias'>, d: string) => deDia(x, d)?.libres ?? 0;
  const MOTIVOS = { no_esta: 'No está', cerrado: 'Cerrado', libra: 'Libra' } as const;
  const TONO_TIPO: Record<string, string> = { correctiva: 'correctiva', preventiva: 'preventiva', mejora: 'mejora' };
  const enCasilla = (p: Plan, persona: number | null, dia: string) =>
    p.ordenes.filter((o) => o.fecha_programada === dia && o.asignado_id === persona);
  const horasDe = (l: OrdenPlan[]) => l.reduce((s, o) => s + (o.horas_estimadas ?? 0), 0);
  const almacenesQueCuentan = (p: Plan, dia: string) => [
    ...new Set(p.recuentos.filter((r) => r.dia === dia && !r.hecho).map((r) => r.almacen)),
  ];
  const ventanasDe = (p: Plan, dia: string) =>
    p.ventanas.filter((v) => dia >= v.desde.slice(0, 10) && dia <= v.hasta.slice(0, 10));

  // Lo que se acaba de mover sale ya en su sitio nuevo; si el servidor lo rechaza, vuelve a donde estaba.
  type Movida = { id: number; fecha_programada: string | null; asignado_id: number | null };
  let movidas = $state.raw<Movida[]>([]);
  const conMovidas = (p: Plan): Plan => {
    const puestas = [
      ...(enBorrador?.cambios.map((x) => ({ ...x, id: x.orden_id })) ?? []).filter((x) => !x.viejo),
      ...movidas,
    ];
    if (!puestas.length) return p;
    const de = new Map(puestas.map((x) => [x.id, x]));
    return {
      ...p,
      ordenes: p.ordenes.map((o) => {
        const x = de.get(o.id);
        if (!x) return o;
        const falta = o.falta.filter((f) => f !== 'persona' && f !== 'habilitacion');
        return {
          ...o,
          fecha_programada: x.fecha_programada,
          asignado_id: x.asignado_id,
          falta: x.asignado_id ? falta : ['persona' as const, ...falta],
        };
      }),
    };
  };

  let cambio = $state<MotivoCambio>();
  function programar(p: Plan, o: OrdenPlan, dia: string | null, persona: number | null) {
    if (dia === o.fecha_programada && persona === o.asignado_id) return;
    void form.run(async () => {
      if (borrador) {
        await api('PUT', '/api/plan/borradores/{id}/ordenes/{orden}', {
          params: { id: borrador, orden: o.id },
          body: { fecha_programada: dia, asignado_id: persona },
        });
        version++;
        return;
      }
      const dicho = await cambio?.preguntar({
        avisos: consecuencias(o, dia, persona, p),
        obligatorio: pideMotivo(p.acordadas, o.fecha_programada, dia),
      });
      if (!dicho) return;
      const vista = { fecha_programada: o.fecha_programada, asignado_id: o.asignado_id };
      const antes = {
        fecha_programada: o.fecha_programada,
        ...(persona !== o.asignado_id ? { asignado_id: o.asignado_id } : {}),
        ...dicho,
      };
      const movida: Movida = { id: o.id, fecha_programada: dia, asignado_id: persona };
      const olvidar = () => (movidas = movidas.filter((m) => m !== movida));
      movidas = [...movidas, movida];
      try {
        await api('PUT', '/api/ordenes/{id}/planificacion', {
          params: { id: o.id },
          body: {
            fecha_programada: dia,
            ...(persona !== o.asignado_id ? { asignado_id: persona } : {}),
            ...dicho,
            vista,
          },
        });
      } catch (e) {
        olvidar();
        throw e;
      }
      avisos.hecho(
        dia ? `OT ${o.id} programada el ${fecha(dia)}` : `OT ${o.id} sin programar`,
        () => api('PUT', '/api/ordenes/{id}/planificacion', { params: { id: o.id }, body: antes }),
        () => version++,
      );
      version++;
      // Al llegar el plan nuevo ya trae el cambio.
      plan.then(olvidar, olvidar);
    });
  }

  // Arrastrar y soltar (en pantallas grandes).
  let arrastrando = $state<OrdenPlan | null>(null);
  let sobre = $state('');
  function soltar(p: Plan, e: DragEvent, dia: string, persona: number | null) {
    e.preventDefault();
    sobre = '';
    if (arrastrando) programar(p, arrastrando, dia, persona);
    arrastrando = null;
  }

  // Programar desde la lista (móvil).
  const eleccion = $state<Record<number, { dia: string; persona: number }>>({});
  const elegido = (o: OrdenPlan) =>
    eleccion[o.id] ?? {
      dia: o.fecha_programada && o.fecha_programada >= hoy ? o.fecha_programada : hoy,
      persona: o.asignado_id ?? 0,
    };

  // Ventanas de parada.
  let nuevaVentana = $state(false);
  let v_activo = $state(0);
  let v_desde = $state(fechaLocal());
  let v_hasta = $state(fechaLocal());
  let v_motivo = $state('');
  function crearVentana(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const { id } = await api('POST', '/api/plan/ventanas', {
        body: { activo_id: v_activo || null, desde: v_desde, hasta: v_hasta, motivo: v_motivo.trim() },
      });
      avisos.hecho(
        'Ventana de parada añadida',
        () => api('DELETE', '/api/plan/ventanas/{id}', { params: { id } }),
        () => version++,
      );
      nuevaVentana = false;
      v_motivo = '';
      version++;
    });
  }
  function quitarVentana(v: Plan['ventanas'][number]) {
    const antes = { activo_id: v.activo_id, desde: v.desde, hasta: v.hasta, motivo: v.motivo };
    void form.run(async () => {
      await api('DELETE', '/api/plan/ventanas/{id}', { params: { id: v.id } });
      avisos.hecho(
        'Ventana de parada quitada',
        () => api('POST', '/api/plan/ventanas', { body: antes }),
        () => version++,
      );
      version++;
    });
  }
  /** `reserva`: la parte de la jornada que se deja para urgencias. Sin ella, avisa al 80 %. */
  const tonoCarga = (horas: number, capacidad: number, reserva: number) =>
    capacidad <= 0
      ? ''
      : horas > capacidad
        ? 'exceso'
        : (reserva ? sinHueco(horas, capacidad, reserva) : horas >= capacidad * 0.8)
          ? 'lleno'
          : '';
  const sinHueco = (horas: number, capacidad: number, reserva: number) =>
    reserva > 0 && horas <= capacidad && horas > capacidad * (1 - reserva / 100) + 0.001;
  const ancho = (horas: number, capacidad: number) => `${Math.min(100, capacidad ? (horas / capacidad) * 100 : 0)}%`;
  const diaTexto = (d: string, i: number) => `${DIAS[i]} ${Number(d.slice(8))}`;
</script>

<MotivoCambio bind:this={cambio} />
<div class="cabecera">
  <h1>Planificación</h1>
  <SelectorVista opciones={VISTAS} valor={vista.valor} cambiar={(v) => vista.poner(v)} />
  {#if vista.valor !== 'carga'}
    <span class="semana">
      <button class="btn" type="button" aria-label="Semana anterior" onclick={() => irASemana(sumarDias(desde, -7))}>
        <Icono nombre="arrow-left" tamano={15} />
      </button>
      <button class="btn" type="button" onclick={() => irASemana(lunesDe(fechaLocal()))}>Esta semana</button>
      <button class="btn" type="button" aria-label="Semana siguiente" onclick={() => irASemana(sumarDias(desde, 7))}>
        <Icono nombre="chevron-right" tamano={15} />
      </button>
      <b>{rango}</b>
    </span>
  {/if}
  <div class="herramientas">
    {#if vista.valor !== 'carga'}
      <a class="btn" href="{resolve('/plan/hoja')}?dia={desde}">
        <Icono nombre="printer" tamano={15} />Llevársela
      </a>
    {/if}
    <select bind:value={especialidad} aria-label="Especialidad">
      <option value="">Todas las especialidades</option>
      {#each Object.entries(especialidades) as [c, n] (c)}<option value={c}>{n}</option>{/each}
    </select>
  </div>
</div>

{#if vista.valor === 'carga'}
  <CargaFutura {especialidad} />
{:else}
  <Cargando promesa={plan}>
    {#snippet children(recibido)}
      {@const p = conMovidas(recibido)}
      {@const personas = personasDe(p)}
      {@const pendientes = porProgramar(p)}
      {@const visibles = diasVisibles(p)}
      {@const programadas = p.ordenes.filter(
        (o) => o.asignado_id && o.fecha_programada && o.fecha_programada >= desde && o.fecha_programada <= hasta,
      )}
      {@const capacidadSemana = personas.reduce((s, x) => s + x.dias.reduce((t, d) => t + d.libres, 0), 0)}
      <p class="resumen">
        <span><b>{p.cartera.ordenes}</b> órdenes abiertas</span>
        <span>
          <b>{numero(horasDe(programadas.filter((o) => personas.some((x) => x.id === o.asignado_id))), 1)} h</b>
          planificadas de {numero(capacidadSemana, 0)} h
        </span>
        <span class:alerta={p.cartera.sin_estimar > 0}><b>{p.cartera.sin_estimar}</b> sin estimar</span>
        <span class:alerta={(p.cartera.semanas ?? 0) > 4}>
          <b>{p.cartera.semanas === null ? '—' : numero(p.cartera.semanas, 1)}</b> semanas de cartera
        </span>
      </p>
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      {#if borradores}
        <Borradores
          lunes={desde}
          pasada={hasta < hoy}
          datos={borradores}
          plan={recibido}
          elegido={enBorrador ? borrador : 0}
          elegir={(id) => (borrador = id)}
          alCambiar={() => version++}
        />
      {/if}
      {#key recibido}<Semana lunes={desde} plan={recibido.ordenes} alCambiar={() => version++} />{/key}

      <div class="plano">
        <aside class="pendientes" aria-label="Por programar">
          <div class="pend-cabeza"><b>Por programar</b><span class="muted">{pendientes.length}</span></div>
          {#if pendientes.length > 1}
            <p class="muted ayuda">Van por prioridad, plazo, lo que importa la máquina y antigüedad.</p>
          {/if}
          {#each pendientes as o (o.id)}
            {@const e = elegido(o)}
            {@const falta = o.falta.filter((f) => f !== 'persona' && f !== 'horas' && f !== 'permiso')}
            <div
              class="tarjeta {TONO_TIPO[o.tipo]}"
              role="group"
              aria-label={`Orden ${o.id}`}
              draggable="true"
              ondragstart={() => (arrastrando = o)}
              ondragend={() => (arrastrando = null)}
            >
              <a class="t-titulo" href={resolve('/ordenes/[id]', { id: String(o.id) })}>{o.titulo}</a>
              <div class="t-pie">
                <span class="muted">{o.id} · {o.activo_codigo}</span>
                {#if o.horas_estimadas === null}<span class="rojo">sin estimar</span>
                {:else}<span class="muted">{numero(o.horas_estimadas)} h</span>{/if}
              </div>
              {#if o.prioridad === 1 || (o.fecha_programada && o.fecha_programada < desde) || o.maquina_parada || (o.permiso && !o.permiso_autorizado)}
                <div class="t-avisos">
                  {#if o.prioridad === 1}<span class="rojo">{PRIORIDADES[1]}</span>{/if}
                  {#if o.fecha_programada && o.fecha_programada < desde}
                    <span class="rojo">atrasada ({fecha(o.fecha_programada)})</span>
                  {/if}
                  {#if o.maquina_parada}<span class="rojo">máquina parada</span>{/if}
                  {#if o.permiso && !o.permiso_autorizado}<span class="muted">permiso sin autorizar</span>{/if}
                </div>
              {/if}
              {#if falta.length || (o.limite && o.limite < hoy)}
                <div class="t-avisos">
                  {#if o.limite && o.limite < hoy}<span class="rojo">fuera de plazo</span>{/if}
                  {#if falta.length}<span class="rojo">{faltaEnPalabras(falta, o.material_llega)}</span>{/if}
                </div>
              {/if}
              <div class="t-avisos muted">{porQue(o)}</div>
              {#if o.plan_motivo}<div class="t-avisos muted">«{o.plan_motivo}»</div>{/if}
              {#if cambiando === o.id}
                <Turno
                  orden={o}
                  alGuardar={() => {
                    cambiando = 0;
                    version++;
                  }}
                  alCancelar={() => (cambiando = 0)}
                />
              {:else if abierta === o.id}
                <div class="programar">
                  <select
                    aria-label="Quién"
                    value={e.persona}
                    onchange={(ev) => (eleccion[o.id] = { ...e, persona: Number(ev.currentTarget.value) })}
                  >
                    <option value={0}>Sin asignar</option>
                    {#each p.personas as per (per.id)}<option value={per.id}>{per.nombre}</option>{/each}
                  </select>
                  <CampoFecha aria-label="Día" value={e.dia} cambiar={(v) => (eleccion[o.id] = { ...e, dia: v })} />
                  <button
                    class="btn primario peq"
                    type="button"
                    disabled={form.ocupado}
                    onclick={() => programar(p, o, e.dia, e.persona || null)}
                  >
                    Programar
                  </button>
                </div>
              {:else}
                <div class="t-botones">
                  <button class="btn sutil peq abrir" type="button" onclick={() => (abierta = o.id)}>Programar…</button>
                  {#if !borrador}
                    <button class="btn sutil peq abrir" type="button" onclick={() => (cambiando = o.id)}>
                      Antes o después…
                    </button>
                  {/if}
                </div>
              {/if}
            </div>
          {:else}
            <p class="muted">Todo lo abierto está programado y asignado.</p>
          {/each}
          {#if pendientes.length}
            <p class="muted ayuda">
              Arrastra una orden a la casilla de una persona y un día{vista.valor === 'dia' ? ' o a su fila' : ''}.
            </p>
          {/if}
        </aside>

        <div class="derecha">
          {#if vista.valor === 'semana'}
            <div class="tabla-ancha">
              <table class="tablero" style:--dias={visibles.length}>
                <thead>
                  <tr>
                    <th class="persona">Persona</th>
                    {#each visibles as d (d)}
                      {@const i = dias.indexOf(d)}
                      <th class:hoy={d === hoy}>
                        {diaTexto(d, i)}
                        {#each ventanasDe(p, d) as v (v.id)}
                          <div class="ventana" title={v.motivo}>Parada: {v.activo_codigo ?? 'toda la planta'}</div>
                        {/each}
                        {#each almacenesQueCuentan(p, d) as a (a)}<div class="recuento">Se cuenta: {a}</div>{/each}
                      </th>
                    {/each}
                  </tr>
                </thead>
                <tbody>
                  {#each [...personas.map( (x) => ({ id: x.id as number | null, nombre: x.nombre, horas_dia: x.horas_dia, dias: x.dias, especialidad: x.especialidad }) ), { id: null, nombre: 'Sin asignar', horas_dia: 0, dias: [], especialidad: '' }] as per (per.id ?? 0)}
                    <tr>
                      <th class="persona">
                        <span class="quien">
                          {#if per.id}<span {...conFicha(per.id, per.nombre)}><Avatar nombre={per.nombre} /></span>{/if}
                          <span>
                            <span {...conFicha(per.id, per.nombre)}>{per.nombre}</span>
                            {#if per.horas_dia}
                              <span class="sub">
                                {per.especialidad
                                  ? `${especialidades[per.especialidad] ?? per.especialidad} · `
                                  : ''}{numero(per.horas_dia)} h/día
                              </span>
                            {/if}
                          </span>
                        </span>
                      </th>
                      {#each visibles as d (d)}
                        {@const lista = enCasilla(p, per.id, d)}
                        {@const horas = horasDe(lista)}
                        {@const capacidad = libres(per, d)}
                        {@const motivo = deDia(per, d)?.motivo}
                        {@const otras = deDia(per, d)?.otras}
                        <td
                          class="casilla"
                          class:sobre={sobre === `${per.id}-${d}`}
                          ondragover={(e) => {
                            e.preventDefault();
                            sobre = `${per.id}-${d}`;
                          }}
                          ondragleave={() => (sobre = '')}
                          ondrop={(e) => soltar(p, e, d, per.id)}
                        >
                          {#if motivo}
                            <div class={lista.length ? 'rojo' : 'muted'}>{MOTIVOS[motivo]}</div>
                          {/if}
                          {#if otras}<div class="muted">{numero(otras)} h en otras tareas</div>{/if}
                          {#each lista as o (o.id)}
                            <a
                              title="{o.activo_codigo} · {o.titulo}"
                              class="ficha {TONO_TIPO[o.tipo]}"
                              href={resolve('/ordenes/[id]', { id: String(o.id) })}
                              draggable="true"
                              ondragstart={() => (arrastrando = o)}
                            >
                              <span class="f-titulo"><b>{o.activo_codigo}</b> {o.titulo}</span>
                              <span class="f-horas">
                                {o.horas_estimadas === null ? 'sin estimar' : `${numero(o.horas_estimadas)} h`}
                              </span>
                              {#if per.id && o.falta.some((f) => f !== 'horas')}
                                <span class="f-horas rojo">
                                  {faltaEnPalabras(
                                    o.falta.filter((f) => f !== 'horas'),
                                    o.material_llega,
                                  )}
                                </span>
                              {/if}
                            </a>
                          {/each}
                          {#if lista.length && capacidad}
                            <div class="barra">
                              <span class={tonoCarga(horas, capacidad, p.reserva)} style:width={ancho(horas, capacidad)}
                              ></span>
                            </div>
                            <div class="carga">
                              {numero(horas)} de {numero(capacidad)} h{sinHueco(horas, capacidad, p.reserva)
                                ? ', sin hueco para urgencias'
                                : ''}
                            </div>
                          {/if}
                        </td>
                      {/each}
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
          {:else}
            {@const jornada = Math.max(8, ...personas.map((x) => Math.ceil(libres(x, diaElegido))))}
            <div class="dias" role="group" aria-label="Día">
              {#each visibles as d (d)}
                {@const i = dias.indexOf(d)}
                {@const horas = horasDe(
                  p.ordenes.filter((o) => o.fecha_programada === d && personas.some((x) => x.id === o.asignado_id)),
                )}
                {@const cap = personas.reduce((s, x) => s + libres(x, d), 0)}
                <button type="button" class="dia" aria-pressed={d === diaElegido} onclick={() => (diaElegido = d)}>
                  <b class:hoy={d === hoy}>{diaTexto(d, i)}</b>
                  <span class="muted">{numero(horas, 1)} de {numero(cap, 0)} h</span>
                  <span class="barra">
                    <span class={tonoCarga(horas, cap, p.reserva)} style:width={ancho(horas, cap)}></span>
                  </span>
                </button>
              {/each}
            </div>
            {@const ahoraX = diaElegido === hoy ? posicionAhora(horaAhora, INICIO, jornada) : null}
            <div class="linea" style:--horas={jornada}>
              <div class="l-fila l-cabeza">
                <div class="l-quien">{DIAS_LARGOS[dias.indexOf(diaElegido)]} {Number(diaElegido.slice(8))}</div>
                <div class="l-pista">
                  {#each Array.from({ length: jornada }, (_, h) => h) as h (h)}
                    <span class="l-hora" style:left="{(h / jornada) * 100}%">{reloj(INICIO, h)}</span>
                  {/each}
                </div>
              </div>
              {#each personas as per (per.id)}
                {@const r = colocar(enCasilla(p, per.id, diaElegido), libres(per, diaElegido) || jornada)}
                {@const nada = deDia(per, diaElegido)?.motivo}
                <div
                  class="l-fila"
                  class:sobre={sobre === `${per.id}-${diaElegido}`}
                  role="group"
                  aria-label={per.nombre}
                  ondragover={(e) => {
                    e.preventDefault();
                    sobre = `${per.id}-${diaElegido}`;
                  }}
                  ondragleave={() => (sobre = '')}
                  ondrop={(e) => soltar(p, e, diaElegido, per.id)}
                >
                  <div class="l-quien">
                    <span class="quien">
                      <span {...conFicha(per.id, per.nombre)}><Avatar nombre={per.nombre} /></span>
                      <span>
                        <span {...conFicha(per.id, per.nombre)}>{per.nombre}</span>
                        <span class="sub">
                          {per.especialidad ? `${especialidades[per.especialidad] ?? per.especialidad} · ` : ''}{nada
                            ? `${MOTIVOS[nada]} · ${numero(r.ocupadas, 1)} h`
                            : `${numero(r.ocupadas, 1)} de ${numero(libres(per, diaElegido))} h`}
                        </span>
                      </span>
                    </span>
                  </div>
                  <div class="l-pista">
                    {#each Array.from({ length: jornada }, (_, h) => h) as h (h)}
                      <span class="l-raya" style:left="{(h / jornada) * 100}%"></span>
                    {/each}
                    {#each r.tramos as t (t.orden.id)}
                      <a
                        class="bloque {TONO_TIPO[t.orden.tipo]}"
                        style:left="{(t.desde / jornada) * 100}%"
                        style:width="calc({(Math.min(t.horas, jornada - t.desde) / jornada) * 100}% - 4px)"
                        href={resolve('/ordenes/[id]', { id: String(t.orden.id) })}
                        draggable="true"
                        ondragstart={() => (arrastrando = t.orden)}
                        title="{t.orden.activo_codigo} · {t.orden.titulo}"
                      >
                        <b>{t.orden.activo_codigo} · {t.orden.titulo}</b>
                        <span class="sub">
                          {t.orden.id} · {t.sinEstimar ? 'sin estimar' : `${numero(t.horas)} h`} · {TIPOS[t.orden.tipo]}
                        </span>
                      </a>
                    {/each}
                    {#if !nada && r.libre > 0 && r.fin < jornada}
                      <span
                        class="libre"
                        style:left="{(r.fin / jornada) * 100}%"
                        style:width="calc({(r.libre / jornada) * 100}% - 4px)"
                      >
                        libre {numero(r.libre, 1)} h
                      </span>
                    {/if}
                  </div>
                </div>
              {/each}
              {#if ahoraX !== null}
                <span class="ahora" style:--x={ahoraX} aria-hidden="true"></span>
              {/if}
            </div>
            <p class="leyenda">
              <span><span class="cuadro correctiva"></span>Correctiva</span>
              <span><span class="cuadro preventiva"></span>Preventiva</span>
              <span><span class="cuadro mejora"></span>Mejora</span>
              <span><span class="raya-ahora"></span>Ahora</span>
              <span class="muted">
                Las órdenes no llevan hora: se colocan una tras otra desde las {reloj(INICIO, 0)}, primero las urgentes.
              </span>
            </p>
          {/if}
        </div>
      </div>

      <p class="muted nota">
        La cartera es el trabajo pendiente medido en semanas del equipo. Entre 2 y 4 semanas es lo habitual: menos, hay
        gente ociosa; más, el trabajo se acumula. Las órdenes sin horas estimadas no cuentan: estímalas.
      </p>

      {#if p.visitas.length}
        <Grupo
          nombre="Visitas de proveedores"
          n={p.visitas.length}
          plegado={plegados.plegado('visitas')}
          alternar={() => plegados.alternar('visitas')}
        >
          <ul>
            {#each p.visitas as v (v.id)}
              <li>
                {fecha(v.dia)} a las {v.hora}: {v.proveedor}, {numero(v.horas, 2)} h.
                <a href={resolve('/ordenes/[id]', { id: String(v.orden_id) })}>{v.activo_codigo} · {v.titulo}</a>
                <span class="chapa {ESTADOS_VISITA[v.estado].tono}">{ESTADOS_VISITA[v.estado].nombre}</span>
                {#if v.responsable}<span class="muted">Le recibe {v.responsable}.</span>{/if}
                {#each v.avisos as a (a)}<span class="chapa alerta">{AVISOS_VISITA[a]}</span>{/each}
              </li>
            {/each}
          </ul>
        </Grupo>
      {/if}

      {#if p.recuentos.length}
        <Grupo
          nombre="Recuentos del almacén"
          n={p.recuentos.length}
          plegado={plegados.plegado('recuentos')}
          alternar={() => plegados.alternar('recuentos')}
        >
          <p class="muted nota">Esos días puede costar más sacar repuestos. Si un trabajo los lleva, sácalos antes.</p>
          <ul>
            {#each p.recuentos as r (r.id)}
              <li>
                {fecha(r.dia)}: {r.almacen}{r.zona ? `, ${r.zona}` : ''}.
                {#if sesion.puede('almacen.ver')}
                  <a href={resolve('/almacen/inventarios/[id]', { id: String(r.inventario_id) })}>{r.inventario}</a>
                {:else}{r.inventario}{/if}
                {#if r.hecho}<span class="chapa bien">Contado</span>{/if}
              </li>
            {/each}
          </ul>
        </Grupo>
      {/if}

      <Grupo
        nombre="Ventanas de parada de producción"
        n={p.ventanas.length}
        plegado={plegados.plegado('ventanas')}
        alternar={() => plegados.alternar('ventanas')}
      >
        <p class="muted nota">
          Cuándo producción deja parar una máquina (o la planta) para hacer el preventivo sin quitarle horas.
        </p>
        {#if p.ventanas.length}
          <ul>
            {#each p.ventanas as v (v.id)}
              <li>
                {v.activo_codigo ?? 'Toda la planta'}: {fecha(v.desde)}{v.hasta.slice(0, 10) !== v.desde.slice(0, 10)
                  ? ` – ${fecha(v.hasta)}`
                  : ''}
                {#if v.motivo}<span class="muted">· {v.motivo}</span>{/if}
                {#if v.parada_id}
                  <a href={resolve('/paradas/[id]', { id: String(v.parada_id) })}>Ver la parada</a>
                {:else}
                  <button class="btn sutil" type="button" onclick={() => quitarVentana(v)}>Quitar</button>
                {/if}
              </li>
            {/each}
          </ul>
        {/if}
        {#if nuevaVentana}
          <form class="fila ventana-form" onsubmit={crearVentana}>
            <label class="campo">
              <span>Máquina</span>
              <select bind:value={v_activo}>
                <option value={0}>Toda la planta</option>
                {#await activos then lista}
                  {#each lista as a (a.id)}<option value={a.id}>{a.codigo} · {a.nombre}</option>{/each}
                {/await}
              </select>
            </label>
            <label class="campo"><span>Desde</span><CampoFecha required bind:value={v_desde} /></label>
            <label class="campo">
              <span>Hasta</span><CampoFecha required min={v_desde} bind:value={v_hasta} />
            </label>
            <label class="campo"><span>Motivo</span><input maxlength="200" bind:value={v_motivo} /></label>
            <button class="btn primario" disabled={form.ocupado}>Añadir</button>
            <button class="btn sutil" type="button" onclick={() => (nuevaVentana = false)}>Cancelar</button>
          </form>
        {:else}
          <button class="btn" type="button" onclick={() => (nuevaVentana = true)}>Añadir ventana de parada</button>
        {/if}
      </Grupo>
    {/snippet}
  </Cargando>
{/if}

<style>
  .semana {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .semana b {
    margin-left: 6px;
    font-size: 15px;
  }
  .nota {
    font-size: 13px;
  }
  .rojo {
    color: var(--danger);
  }
  .plano {
    display: grid;
    grid-template-columns: 270px minmax(0, 1fr);
    gap: 18px;
    align-items: start;
    margin-bottom: 16px;
  }
  .pendientes {
    border: 1px solid var(--border);
    border-radius: 9px;
    background: var(--hoja);
    padding: 12px;
    display: grid;
    gap: 8px;
  }
  .pend-cabeza {
    display: flex;
    justify-content: space-between;
    padding: 0 4px 4px;
  }
  .tarjeta {
    border: 1px solid var(--border);
    border-left: 3px solid var(--accent);
    border-radius: 7px;
    padding: 8px 10px;
    background: var(--hoja);
    cursor: grab;
    display: grid;
    gap: 3px;
    font-size: 13.5px;
  }
  .t-botones {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .t-titulo {
    color: var(--text);
    text-decoration: none;
    font-weight: 550;
    font-size: 14px;
  }
  .t-pie,
  .t-avisos {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
    font-size: 12.5px;
  }
  .abrir {
    justify-self: start;
    padding-left: 0;
    font-size: 12.5px;
    color: var(--link);
  }
  .programar {
    display: grid;
    gap: 6px;
    margin-top: 4px;
  }
  .ayuda {
    font-size: 12.5px;
    margin: 4px;
  }
  /* Colores por tipo de orden: correctiva en rojo, preventiva en azul, mejora en violeta. */
  .correctiva {
    --tipo: var(--danger);
    --tipo-suave: var(--danger-soft);
  }
  .preventiva {
    --tipo: var(--accent);
    --tipo-suave: var(--accent-soft);
  }
  .mejora {
    --tipo: var(--violeta);
    --tipo-suave: var(--violeta-soft);
  }
  .tarjeta.correctiva,
  .tarjeta.preventiva,
  .tarjeta.mejora {
    border-left-color: var(--tipo);
  }
  .tablero {
    table-layout: fixed;
    min-width: 760px;
  }
  .tablero th.persona {
    width: 190px;
    text-align: left;
    font-weight: 450;
    vertical-align: top;
  }
  .tablero thead th.hoy {
    color: var(--link);
    font-weight: 650;
  }
  .quien {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    white-space: normal;
  }
  .casilla {
    vertical-align: top;
    height: 70px;
    border-left: 1px solid var(--border);
  }
  .casilla.sobre,
  .l-fila.sobre {
    outline: 2px dashed var(--accent);
    outline-offset: -2px;
  }
  .f-titulo {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
  }
  .f-horas {
    display: block;
    color: var(--muted);
    font-size: 12px;
  }
  .ficha {
    display: block;
    text-decoration: none;
    font-size: 12.5px;
    line-height: 1.35;
    color: var(--text);
    padding: 5px 7px;
    margin-bottom: 5px;
    border-radius: 5px;
    border-left: 3px solid var(--tipo, var(--accent));
    background: var(--tipo-suave, var(--accent-soft));
    white-space: normal;
    cursor: grab;
  }
  .barra {
    display: block;
    height: 4px;
    border-radius: 2px;
    background: var(--panel-2);
    overflow: hidden;
    margin-top: 6px;
  }
  .barra > span {
    display: block;
    height: 100%;
    background: var(--ok);
  }
  .barra > .lleno {
    background: var(--warn);
  }
  .barra > .exceso {
    background: var(--danger);
  }
  .carga {
    font-size: 12px;
    color: var(--muted);
    margin-top: 3px;
  }
  .recuento {
    color: var(--muted);
    font-size: 11px;
    font-weight: 400;
  }
  .ventana {
    font-size: 11px;
    font-weight: 400;
    color: var(--ok);
  }
  .dias {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
    gap: 8px;
    margin-bottom: 12px;
  }
  .dia {
    font: inherit;
    text-align: left;
    display: grid;
    gap: 2px;
    padding: 8px 12px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--hoja);
    color: var(--text);
    cursor: pointer;
    font-size: 13px;
  }
  .dia[aria-pressed='true'] {
    border-color: var(--accent);
    box-shadow: 0 0 0 1px var(--accent);
  }
  .dia b.hoy {
    color: var(--link);
  }
  .linea {
    position: relative;
    border: 1px solid var(--border);
    border-radius: 9px;
    background: var(--hoja);
    overflow: hidden;
  }
  .l-fila {
    display: grid;
    grid-template-columns: 210px minmax(0, 1fr);
    border-bottom: 1px solid var(--border);
    min-height: 74px;
  }
  .l-fila:last-of-type {
    border-bottom: 0;
  }
  .l-cabeza {
    min-height: 0;
    font-size: 13px;
    color: var(--muted);
  }
  .l-quien {
    padding: 10px 14px;
    border-right: 1px solid var(--border);
    font-size: 14px;
  }
  .l-cabeza .l-quien {
    font-size: 13px;
  }
  .l-pista {
    position: relative;
  }
  .l-hora {
    position: absolute;
    top: 10px;
    padding-left: 6px;
  }
  .l-raya {
    position: absolute;
    top: 0;
    bottom: 0;
    border-left: 1px solid var(--border);
  }
  .bloque {
    text-decoration: none;
    position: absolute;
    top: 8px;
    bottom: 8px;
    margin-left: 2px;
    padding: 5px 8px;
    border-radius: 6px;
    border: 1px solid color-mix(in srgb, var(--tipo) 35%, transparent);
    border-left: 3px solid var(--tipo);
    background: var(--tipo-suave);
    color: var(--text);
    font-size: 13px;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    cursor: grab;
  }
  .bloque b {
    display: block;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .bloque .sub {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .libre {
    position: absolute;
    top: 8px;
    bottom: 8px;
    margin-left: 2px;
    border: 1px dashed var(--linea);
    border-radius: 6px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--muted);
    font-size: 12.5px;
  }
  /* «Ahora»: una línea fina semitransparente por delante de los bloques, sin puntos en los extremos. */
  .ahora {
    position: absolute;
    top: 0;
    bottom: 0;
    left: calc(210px + (100% - 210px) * var(--x) / 100);
    width: 2px;
    background: var(--danger);
    opacity: 0.45;
    z-index: 2;
    pointer-events: none;
  }
  .leyenda {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 18px;
    font-size: 13px;
    margin: 10px 0;
  }
  .leyenda > span {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .cuadro {
    width: 10px;
    height: 10px;
    border-radius: 2px;
    background: var(--tipo);
  }
  .raya-ahora {
    width: 2px;
    height: 13px;
    background: var(--danger);
    opacity: 0.45;
  }
  .ventana-form {
    align-items: end;
    flex-wrap: wrap;
  }
  @media (max-width: 1000px) {
    .plano {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
