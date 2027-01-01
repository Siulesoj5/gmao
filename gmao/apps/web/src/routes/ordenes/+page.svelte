<script lang="ts">
  import { PaginaAlta } from '#lib/ui/pagina-alta.svelte.ts';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import {
    esPropuesta,
    ESTADOS,
    pasado,
    PRIORIDADES,
    tonoEstado,
    TIPOS,
    type Estado,
  } from '#lib/features/ordenes/etiquetas.ts';
  import {
    ORDEN_ESTADOS,
    CRITERIOS,
    diaCorto,
    hoyTexto,
    ordenar,
    porEstado,
    vencida,
    type Criterio,
  } from '#lib/features/ordenes/lista.ts';
  import Busquedas from '#lib/features/ordenes/Busquedas.svelte';
  import SelectorMaestro from '#lib/features/maestros/SelectorMaestro.svelte';
  import ApuntarUrgencia from '#lib/features/ordenes/ApuntarUrgencia.svelte';
  import PendientesCerradas from '#lib/features/ordenes/PendientesCerradas.svelte';
  import NuevaOrden from '#lib/features/ordenes/NuevaOrden.svelte';
  import { accionesOrden } from '#lib/features/ordenes/acciones-orden.ts';
  import { menuOrden, type OrdenMenu } from '#lib/features/ordenes/menu-orden.ts';
  import { menuContextual } from '#lib/ui/clic-derecho.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Avatar from '#lib/ui/Avatar.svelte';
  import Calendario from '#lib/ui/Calendario.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import CabeceraColumna from '#lib/ui/CabeceraColumna.svelte';
  import FiltrosColumnas from '#lib/ui/FiltrosColumnas.svelte';
  import { ListaColumnas } from '#lib/ui/columnas.svelte.ts';
  import Grupo from '#lib/ui/Grupo.svelte';
  import Interruptor from '#lib/ui/Interruptor.svelte';
  import Kanban from '#lib/ui/Kanban.svelte';
  import { Plegados, Recordado } from '#lib/ui/recordar.svelte.ts';
  import SelectorVista from '#lib/ui/SelectorVista.svelte';
  import { conFicha } from '#lib/features/usuarios/ficha-breve.svelte.ts';

  /**
   * Órdenes de trabajo: lista agrupada por estado (por defecto), Kanban con una columna por estado o calendario por la
   * fecha prevista. Encima, pestañas por tipo y los filtros; todo queda en la dirección para volver igual.
   */
  const sesion = leerSesion();
  const veTodas = sesion.puede('ordenes.ver_todas');
  const q = page.url.searchParams;

  const VISTAS = [
    { valor: 'lista', nombre: 'Lista', icono: 'list' },
    { valor: 'kanban', nombre: 'Kanban', icono: 'kanban' },
    { valor: 'calendario', nombre: 'Calendario', icono: 'calendar' },
  ] as const;
  type Vista = (typeof VISTAS)[number]['valor'];
  const vista = new Recordado<Vista>(
    'ordenes.vista',
    'lista',
    VISTAS.map((v) => v.valor),
  );
  const criterio = new Recordado<Criterio>('ordenes.orden', 'urgencia', Object.keys(CRITERIOS) as Criterio[]);
  const plegados = new Plegados('ordenes', ['cerrada', 'cancelada']);

  // Los enlaces del inicio llegan con el filtro puesto: ?estado=aviso, ?mias=1, ?nueva=1.
  const estadoInicial = q.get('estado');
  let estado = $state<Estado | ''>(estadoInicial && estadoInicial in ESTADOS ? (estadoInicial as Estado) : '');
  let verAcabadas = $state(estadoInicial === 'todas');
  let mias = $state(!veTodas || q.get('mias') === '1');
  const nueva = new PaginaAlta('orden', q.get('nueva') === '1');
  const urgencia = new PaginaAlta('urgencia', q.get('urgencia') === '1' && sesion.puede('ordenes.ejecutar'));
  const tipoInicial = q.get('tipo');
  let tipo = $state<keyof typeof TIPOS | ''>(
    tipoInicial && tipoInicial in TIPOS ? (tipoInicial as keyof typeof TIPOS) : '',
  );
  let activo_id = $state(Number(q.get('activo_id')) || 0);
  let asignado_id = $state(Number(q.get('asignado_id')) || 0);
  let etiqueta = $state(q.get('etiqueta') ?? '');
  let texto = $state(q.get('q') ?? '');
  // El texto se busca cuando se deja de escribir un momento, no con cada letra.
  let buscado = $state((q.get('q') ?? '').trim());
  $effect(() => {
    const t = texto.trim();
    const espera = setTimeout(() => (buscado = t), 350);
    return () => clearTimeout(espera);
  });
  const consulta = $derived({
    estado: estado || (verAcabadas ? undefined : ('abiertas' as const)),
    mias: mias ? ('1' as const) : undefined,
    activo_id: activo_id || undefined,
    asignado_id: asignado_id || undefined,
    etiqueta: etiqueta || undefined,
    q: buscado || undefined,
  });
  // Elegir varias para ponerles día y persona de una vez.
  let eligiendo = $state(false);
  let elegidas = $state<number[]>([]);
  const alternar = (id: number) =>
    (elegidas = elegidas.includes(id) ? elegidas.filter((x) => x !== id) : [...elegidas, id]);
  const SE_PLANIFICA: readonly Estado[] = ['pendiente', 'asignada', 'en_curso', 'en_espera'];
  // El tipo se filtra aquí, para poder decir cuántas hay de cada uno en las pestañas.
  // Sube al cambiar una orden desde el clic derecho, para volver a cargar la lista.
  let version = $state(0);
  const ordenes = $derived.by(() => {
    void version;
    return api('GET', '/api/ordenes', { query: consulta });
  });
  // Los filtros quedan en la dirección: al abrir una orden y volver atrás siguen puestos, y se puede compartir.
  const filtros = $derived(
    Object.entries({
      ...consulta,
      estado: estado || (verAcabadas ? 'todas' : undefined),
      tipo: tipo || undefined,
    })
      .filter(([, v]) => v)
      .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
      .join('&'),
  );
  $effect(() => {
    const busqueda = filtros ? `?${filtros}` : '';
    // Se sustituye la entrada del historial (no se añade otra), sin mover el foco ni el scroll.
    if (busqueda !== page.url.search)
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- es la misma página: solo cambia la consulta.
      void goto(`${resolve('/ordenes')}${busqueda}`, { replace: true, reset: false });
  });
  /** Pone los filtros de una búsqueda guardada. */
  function aplicar(guardada: string) {
    const p = new URLSearchParams(guardada);
    const e = p.get('estado') ?? '';
    estado = e in ESTADOS ? (e as Estado) : '';
    verAcabadas = e === 'todas';
    const t = p.get('tipo') ?? '';
    tipo = t in TIPOS ? (t as keyof typeof TIPOS) : '';
    mias = !veTodas || p.get('mias') === '1';
    activo_id = Number(p.get('activo_id')) || 0;
    asignado_id = Number(p.get('asignado_id')) || 0;
    etiqueta = p.get('etiqueta') ?? '';
    texto = buscado = p.get('q') ?? '';
  }
  const activos = api('GET', '/api/activos');
  const personas = sesion.puede('ordenes.planificar') ? api('GET', '/api/asignables') : Promise.resolve([]);
  const hoy = hoyTexto();
  const ICONO_TIPO = { correctiva: 'wrench', preventiva: 'planes', mejora: 'lightbulb' } as const;
  let asignables = $state<{ id: number; nombre: string }[]>([]);
  void personas.then(
    (l) => (asignables = l),
    () => undefined,
  );
  const accOrden = accionesOrden(sesion.puede('ordenes.planificar'), () => version++);
  const quien = { yo: sesion.yo?.id, puede: (p: Parameters<typeof sesion.puede>[0]) => sesion.puede(p) };
  const menuDe = (o: OrdenMenu) => menuOrden(o, quien, asignables, accOrden);
  const prioridadCorta = (p: number) => (p === 1 ? 'Urgente' : PRIORIDADES[p]);
  type Orden = Awaited<typeof ordenes>[number];
  const columnas = new ListaColumnas<Orden>('ordenes', {
    orden: { nombre: 'Orden', valor: (o) => o.titulo, etiquetas: (o) => `${o.activo_codigo} ${o.activo_nombre}` },
    prioridad: {
      nombre: 'Prioridad',
      valor: (o) => o.prioridad,
      etiquetas: (o) => prioridadCorta(o.prioridad) ?? String(o.prioridad),
      porValor: true,
      sentidos: ['La más urgente primero', 'La menos urgente primero'],
    },
    asignado: { nombre: 'Asignada a', valor: (o) => o.asignado, etiquetas: (o) => o.asignado ?? 'Sin asignar' },
    creada: { nombre: 'Creada', tipo: 'fecha', valor: (o) => o.creada },
    prevista: { nombre: 'Fecha prevista', tipo: 'fecha', valor: (o) => o.fecha_programada },
  });
</script>

{#if nueva.abierta}
  {#await activos then lista}
    <NuevaOrden
      planifica={sesion.puede('ordenes.planificar')}
      activos={lista}
      activoInicial={activo_id || null}
      alCancelar={() => nueva.cerrar()}
      alCrear={(id) => goto(resolve('/ordenes/[id]', { id: String(id) }), { replace: true })}
    />
  {/await}
{:else if urgencia.abierta}
  {#await activos then lista}
    <ApuntarUrgencia
      activos={lista}
      activoInicial={activo_id || null}
      alCancelar={() => urgencia.cerrar()}
      alCrear={(id) => goto(resolve('/ordenes/[id]', { id: String(id) }), { replace: true })}
    />
  {/await}
{:else}
  <div class="cabecera">
    <h1>Órdenes de trabajo</h1>
    <SelectorVista opciones={VISTAS} valor={vista.valor} cambiar={(v) => vista.poner(v)} />
    <div class="herramientas">
      <input type="search" bind:value={texto} placeholder="Buscar" aria-label="Buscar en el título o la descripción" />
      {#if sesion.puede('ordenes.ejecutar')}
        <button class="btn" type="button" onclick={() => urgencia.abrir()}>
          <Icono nombre="clock" tamano={15} />Urgencia ya atendida
        </button>
      {/if}
      {#if sesion.puede('ordenes.avisar')}
        <button class="btn primario" type="button" onclick={() => nueva.abrir()}>
          <Icono nombre="plus" tamano={15} />
          {sesion.puede('ordenes.planificar') ? 'Nueva orden' : 'Avisar de una avería'}
        </button>
      {/if}
    </div>
  </div>
  <div class="herramientas segunda">
    {#await activos then lista}
      <select bind:value={activo_id} aria-label="Máquina">
        <option value={0}>Todas las máquinas</option>
        {#each lista as a (a.id)}<option value={a.id}>{a.codigo} · {a.nombre}</option>{/each}
      </select>
    {/await}
    {#await personas then lista}
      {#if lista.length}
        <select bind:value={asignado_id} aria-label="Asignada a">
          <option value={0}>Todas las personas</option>
          {#each lista as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
        </select>
      {/if}
    {/await}
    <SelectorMaestro lista="etiquetas" vacio="Todas las etiquetas" etiqueta="Etiqueta" fijo bind:valor={etiqueta} />
    {#if veTodas}<Interruptor bind:marcado={mias} texto="Solo las mías" borde />{/if}
    <Interruptor bind:marcado={verAcabadas} texto="Ver cerradas" borde />
    {#if vista.valor !== 'calendario'}
      <select
        value={vista.valor === 'lista' && columnas.orden ? 'columna' : criterio.valor}
        onchange={(e) => {
          if (e.currentTarget.value === 'columna') return;
          columnas.quitarOrden();
          criterio.poner(e.currentTarget.value as Criterio);
        }}
        aria-label="Orden de la lista"
      >
        {#if vista.valor === 'lista' && columnas.orden}
          <option value="columna">Por {columnas.columnas[columnas.orden.columna]?.nombre.toLowerCase()}</option>
        {/if}
        {#each Object.entries(CRITERIOS) as [k, n] (k)}<option value={k}>{n}</option>{/each}
      </select>
    {/if}
    {#if estado}
      <button class="btn" type="button" onclick={() => (estado = '')}>
        Solo «{ESTADOS[estado]}» <Icono nombre="x" tamano={14} />
      </button>
    {/if}
    {#if vista.valor === 'lista' && sesion.puede('ordenes.planificar')}
      <Interruptor bind:marcado={eligiendo} texto="Elegir varias" borde cambiar={() => (elegidas = [])} />
    {/if}
    <Busquedas
      {filtros}
      {aplicar}
      guarda={sesion.puede('ordenes.avisar')}
      comparte={sesion.puede('ordenes.planificar')}
    />
  </div>

  <PendientesCerradas />
  <Cargando promesa={ordenes}>
    {#snippet children(todas)}
      {@const delTipo = tipo ? todas.filter((o) => o.tipo === tipo) : todas}
      {@const lista = columnas.filtrar(delTipo)}
      <div class="pestanas" role="group" aria-label="Tipo de orden">
        <button type="button" aria-pressed={tipo === ''} onclick={() => (tipo = '')}>
          <Icono nombre="ordenes" tamano={15} />Todas <span class="n">{todas.length}</span>
        </button>
        {#each Object.entries(ICONO_TIPO) as [t, icono] (t)}
          <button type="button" aria-pressed={tipo === t} onclick={() => (tipo = t as keyof typeof TIPOS)}>
            <Icono nombre={icono} tamano={15} />{t === 'correctiva'
              ? 'Correctivas'
              : t === 'preventiva'
                ? 'Preventivas'
                : 'Mejora'}
            <span class="n">{todas.filter((o) => o.tipo === t).length}</span>
          </button>
        {/each}
      </div>
      <FiltrosColumnas lista={columnas} filas={delTipo} />
      {#if eligiendo && vista.valor === 'lista'}
        {@const seVen = lista.filter((o) => SE_PLANIFICA.includes(o.estado)).map((o) => o.id)}
        <div class="varias">
          <span>{elegidas.length === 1 ? '1 elegida' : `${elegidas.length} elegidas`}</span>
          <button class="btn sutil" type="button" onclick={() => (elegidas = seVen.slice(0, 200))}>
            {seVen.length > 200 ? 'Elegir las 200 primeras' : `Elegir las ${seVen.length} que se pueden planificar`}
          </button>
          {#if elegidas.length}
            <a class="btn primario" href="{resolve('/masivas')}?operacion=ordenes.planificar&ids={elegidas.join(',')}">
              <Icono nombre="calendar" tamano={15} />Poner día y persona
            </a>
          {/if}
        </div>
      {/if}
      {#if todas.length === 500}<p class="muted">Se enseñan las 500 primeras: afina el filtro.</p>{/if}

      {#if lista.length === 0}
        <p class="muted vacio">No hay órdenes con estos filtros.</p>
      {:else if vista.valor === 'lista'}
        {#each porEstado(lista, criterio.valor) as g (g.estado)}
          <Grupo
            nombre={g.nombre}
            n={g.ordenes.length}
            plegado={plegados.plegado(g.estado)}
            alternar={() => plegados.alternar(g.estado)}
          >
            {#snippet cabeza()}<span class="chapa {tonoEstado(g.estado)}">{g.nombre}</span>{/snippet}
            <div class="tabla-ancha">
              <table class="fija">
                <colgroup>
                  <col /><col class="ancho" style:width="125px" /><col style:width="230px" /><col
                    class="ancho"
                    style:width="110px"
                  /><col style:width="150px" />
                </colgroup>
                <thead>
                  <tr>
                    <th aria-sort={columnas.sentido('orden')}>
                      <CabeceraColumna lista={columnas} columna="orden" />
                    </th><th class="ancho" aria-sort={columnas.sentido('prioridad')}>
                      <CabeceraColumna lista={columnas} columna="prioridad" />
                    </th><th aria-sort={columnas.sentido('asignado')}>
                      <CabeceraColumna lista={columnas} columna="asignado" />
                    </th><th class="ancho" aria-sort={columnas.sentido('creada')}>
                      <CabeceraColumna lista={columnas} columna="creada" />
                    </th><th aria-sort={columnas.sentido('prevista')}>
                      <CabeceraColumna lista={columnas} columna="prevista" />
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {#each columnas.ordenar(g.ordenes) as o (o.id)}
                    <tr use:menuContextual={() => menuDe(o)}>
                      <td class="titulo">
                        {#if eligiendo && SE_PLANIFICA.includes(o.estado)}
                          <input
                            type="checkbox"
                            aria-label="Elegir la orden {o.id}"
                            checked={elegidas.includes(o.id)}
                            onchange={() => alternar(o.id)}
                          />
                        {/if}
                        <a href={resolve('/ordenes/[id]', { id: String(o.id) })}>
                          <span class="numero">{o.id}</span>
                          {o.titulo}
                        </a>
                        {#if o.maquina_parada}<span class="parada" title="Máquina parada">
                            <Icono nombre="circle-alert" tamano={15} />
                          </span>{/if}
                        {#if esPropuesta(o)}<span class="chapa sin-punto">Propuesta</span>{/if}
                        {#if o.riesgo}<span class="chapa alerta sin-punto">Peligro</span>{/if}
                        {#if pasado(o.vence)}<span class="chapa alerta sin-punto">Fuera de plazo</span>{/if}
                        <span class="sub">{o.activo_codigo} · {o.activo_nombre} · {TIPOS[o.tipo]}</span>
                        {#if o.etiquetas.length}
                          <div class="etiquetas">
                            {#each o.etiquetas as e (e.codigo)}
                              <span class="chapa gris sin-punto">{e.nombre}</span>
                            {/each}
                          </div>
                        {/if}
                      </td>
                      <td class="ancho" class:urgente={o.prioridad === 1}>{prioridadCorta(o.prioridad)}</td>
                      <td>
                        {#if o.asignado}<span class="persona" {...conFicha(o.asignado_id, o.asignado)}>
                            <Avatar nombre={o.asignado} />{o.asignado}
                          </span>
                        {:else}<span class="muted">Sin asignar</span>{/if}
                      </td>
                      <td class="ancho muted">{diaCorto(o.creada)}</td>
                      <td class:alerta={vencida(o, hoy)}>{diaCorto(o.fecha_programada)}</td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
          </Grupo>
        {/each}
      {:else if vista.valor === 'kanban'}
        <Kanban
          columnas={ORDEN_ESTADOS.filter((e) => verAcabadas || (e !== 'cerrada' && e !== 'cancelada')).map((e) => ({
            nombre: ESTADOS[e],
            tono: tonoEstado(e),
            elementos: ordenar(
              lista.filter((o) => o.estado === e),
              criterio.valor,
            ),
          }))}
          clave={(o) => o.id}
          menu={menuDe}
        >
          {#snippet tarjeta(o)}
            <a class="tarjeta-titulo" href={resolve('/ordenes/[id]', { id: String(o.id) })}>{o.titulo}</a>
            <span class="sub">{o.activo_codigo} · {TIPOS[o.tipo]}</span>
            <div class="pie">
              <span class="numero">{o.id}</span>
              {#if o.prioridad === 1}<span class="chapa alerta sin-punto">Urgente</span>{/if}
              {#if pasado(o.vence)}<span class="chapa alerta sin-punto">Fuera de plazo</span>{/if}
              <span class="espacio"></span>
              {#if o.fecha_programada}<span class:alerta={vencida(o, hoy)}>{diaCorto(o.fecha_programada)}</span>{/if}
              <span {...conFicha(o.asignado_id, o.asignado)}><Avatar nombre={o.asignado} /></span>
            </div>
          {/snippet}
        </Kanban>
      {:else}
        <Calendario
          elementos={ordenar(lista, 'urgencia')}
          fecha={(o) => o.fecha_programada}
          clave={(o) => o.id}
          menu={menuDe}
        >
          {#snippet elemento(o)}
            <a
              class="en-dia {tonoEstado(o.estado)}"
              href={resolve('/ordenes/[id]', { id: String(o.id) })}
              title="{o.id} · {o.titulo}"
            >
              <span class="codigo">{o.activo_codigo}</span>
              {o.titulo}
            </a>
          {/snippet}
        </Calendario>
      {/if}
    {/snippet}
  </Cargando>
{/if}

<style>
  .segunda {
    margin: 4px 0 14px;
  }
  .fija {
    table-layout: fixed;
  }
  .fija td {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .varias {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin: 8px 0;
  }
  .vacio {
    text-align: center;
    padding: 32px 0;
  }
  .titulo a {
    color: var(--text);
    font-weight: 550;
  }
  .etiquetas {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-top: 4px;
  }
  .numero {
    color: var(--muted);
    font-weight: 450;
    font-variant-numeric: tabular-nums;
  }
  .parada {
    color: var(--danger);
    vertical-align: -2px;
    margin-left: 4px;
  }
  .urgente {
    color: var(--danger);
    font-weight: 550;
  }
  .alerta {
    color: var(--danger);
    font-weight: 600;
  }
  .persona {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  .tarjeta-titulo {
    color: var(--text);
    font-weight: 550;
    text-decoration: none;
    display: block;
  }
  .pie {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 8px;
    font-size: 12.5px;
  }
  .espacio {
    flex: 1;
  }
  .en-dia {
    display: block;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    text-decoration: none;
    color: var(--text);
    border-left: 3px solid var(--accent);
    background: var(--panel-2);
    border-radius: 3px;
    padding: 1px 5px;
  }
  .en-dia.alerta {
    border-left-color: var(--danger);
  }
  .en-dia.bien {
    border-left-color: var(--ok);
  }
  .en-dia.aviso {
    border-left-color: var(--warn);
  }
  .en-dia.violeta {
    border-left-color: var(--violeta);
  }
  .en-dia.gris {
    border-left-color: var(--linea);
  }
  /* En el móvil sobran la prioridad y la creación: se ven al abrir la orden. */
  @media (max-width: 720px) {
    .ancho {
      display: none;
    }
    .fija {
      table-layout: auto;
    }
    .fija col {
      width: auto !important;
    }
  }
</style>
