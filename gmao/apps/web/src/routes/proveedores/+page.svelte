<script lang="ts">
  import { PaginaAlta } from '#lib/ui/pagina-alta.svelte.ts';
  import { menuContextual } from '#lib/ui/clic-derecho.ts';
  import type { EntradaMenu } from '#lib/ui/menu.svelte.ts';
  import { copiar } from '#lib/ui/portapapeles.ts';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { diaMes } from '#lib/features/almacen/vistas.ts';
  import { ESTADOS, tonoEstado } from '#lib/features/ordenes/etiquetas.ts';
  import { TIPOS_PROVEEDOR } from '#lib/features/proveedores/etiquetas.ts';
  import {
    GRUPOS_TRABAJO,
    grupoTrabajo,
    ICONO_TIPO,
    muchasIncidencias,
    ORDEN_TIPOS,
    TIPOS_PLURAL,
    tonoATiempo,
    UMBRAL_A_TIEMPO,
  } from '#lib/features/proveedores/evaluacion.ts';
  import FormProveedor from '#lib/features/proveedores/FormProveedor.svelte';
  import Pendientes from '#lib/features/servicios/Pendientes.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import CabeceraColumna from '#lib/ui/CabeceraColumna.svelte';
  import FiltrosColumnas from '#lib/ui/FiltrosColumnas.svelte';
  import { ListaColumnas } from '#lib/ui/columnas.svelte.ts';
  import { euros, fechaLocal, numero } from '#lib/ui/formato.ts';
  import Grupo from '#lib/ui/Grupo.svelte';
  import Interruptor from '#lib/ui/Interruptor.svelte';
  import { Plegados, Recordado } from '#lib/ui/recordar.svelte.ts';
  import SelectorVista from '#lib/ui/SelectorVista.svelte';

  /**
   * Servicios externos: los proveedores agrupados por tipo, con su evaluación (entregas a tiempo, plazo real,
   * incidencias y lo que se les ha pagado), en lista o en tarjetas; y los trabajos que hacen en las órdenes, por estado.
   */
  const sesion = leerSesion();
  const TODAS = [
    { valor: 'proveedores', nombre: 'Proveedores', icono: 'externos' },
    { valor: 'trabajos', nombre: 'Trabajos externos', icono: 'briefcase' },
    { valor: 'entre_manos', nombre: 'Entre manos', icono: 'clock' },
  ] as const;
  type Pestana = (typeof TODAS)[number]['valor'];
  const PESTANAS = TODAS.filter((p) => p.valor !== 'entre_manos' || sesion.tieneModulo('externos'));
  const pestana = new Recordado<Pestana>(
    'proveedores.pestana',
    'proveedores',
    PESTANAS.map((p) => p.valor),
  );
  const VISTAS = [
    { valor: 'lista', nombre: 'Lista', icono: 'list' },
    { valor: 'tarjetas', nombre: 'Tarjetas', icono: 'layout-grid' },
  ] as const;
  const vista = new Recordado<'lista' | 'tarjetas'>('proveedores.vista', 'lista', ['lista', 'tarjetas']);
  const plegados = new Plegados('proveedores');
  const plegadosTrabajos = new Plegados('proveedores.trabajos');

  const hoy = fechaLocal();
  const inicioMes = `${hoy.slice(0, 7)}-01`;
  const proveedores = api('GET', '/api/proveedores');
  // Las cifras de cada proveedor vienen en su ficha: se piden todas a la vez, solo las de los que están de alta.
  const estadisticas = proveedores.then(async (lista) => {
    const fichas = await Promise.all(
      lista.filter((p) => p.activo).map((p) => api('GET', '/api/proveedores/{id}', { params: { id: p.id } })),
    );
    return Object.fromEntries(fichas.map((f) => [f.id, f.estadisticas]));
  });
  let cifras = $state.raw<Awaited<typeof estadisticas>>({});
  void estadisticas.then(
    (e) => (cifras = e),
    () => undefined,
  );
  const trabajos = $derived(
    pestana.valor === 'trabajos' && sesion.puede('ordenes.ver_todas')
      ? api('GET', '/api/ordenes', { query: { desde: inicioMes } })
      : Promise.resolve([]),
  );
  // La búsqueda general llega con ?nueva=1 para dar de alta.
  const pideAlta = page.url.searchParams.get('nueva') === '1' && sesion.puede('catalogos.gestionar');
  const alta = new PaginaAlta('proveedor', pideAlta);
  if (pideAlta) pestana.poner('proveedores');
  let buscar = $state('');
  let verBajas = $state(false);
  // ── Clic derecho ──
  type Prov = Awaited<typeof proveedores>[number];
  const textoHomologacion = (p: Prov) =>
    !p.homologado ? 'Sin homologar' : p.homologacion_vigente ? 'Homologado' : 'Caducada';
  const pagado = (p: Prov) => (cifras[p.id]?.importe ?? 0) + (cifras[p.id]?.coste_intervenciones ?? 0);
  const actividad = (p: Prov) =>
    p.tipo === 'servicio_tecnico' || p.tipo === 'subcontrata' ? p.intervenciones : p.pedidos;
  const columnas = new ListaColumnas<Prov>('proveedores', {
    proveedor: { nombre: 'Proveedor', valor: (p) => p.nombre },
    homologacion: { nombre: 'Homologación', valor: textoHomologacion },
    entregas: { nombre: 'Entregas', tipo: 'numero', unidad: '%', valor: (p) => cifras[p.id]?.a_tiempo_pct },
    plazo: { nombre: 'Plazo real', tipo: 'numero', unidad: 'días', valor: (p) => cifras[p.id]?.plazo_medio_dias },
    incidencias: { nombre: 'Incidencias', tipo: 'numero', unidad: '%', valor: (p) => cifras[p.id]?.incidencias_pct },
    pagado: { nombre: 'Pagado', tipo: 'numero', unidad: '€', valor: pagado },
    actividad: { nombre: 'Actividad', tipo: 'numero', valor: actividad },
  });
  type Trabajo = Awaited<typeof trabajos>[number];
  const columnasTrabajos = new ListaColumnas<Trabajo>('proveedores.trabajos', {
    trabajo: { nombre: 'Trabajo', valor: (o) => o.titulo, etiquetas: (o) => `${o.activo_codigo} ${o.activo_nombre}` },
    proveedor: { nombre: 'Proveedor', valor: (o) => o.proveedor },
    fecha: {
      nombre: 'Fecha',
      tipo: 'fecha',
      valor: (o) => (grupoTrabajo(o, inicioMes) === 'terminado' && o.fin ? o.fin : (o.inicio ?? o.fecha_programada)),
    },
    parada: { nombre: 'Parada', tipo: 'numero', unidad: 'h', valor: (o) => o.horas_parada || null },
    coste: {
      nombre: 'Coste',
      tipo: 'numero',
      unidad: '€',
      valor: (o) => o.coste_externo || o.presupuesto_externo || null,
    },
    orden: { nombre: 'Orden', valor: (o) => ESTADOS[o.estado] },
  });
  const irA = (ruta: string) =>
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- las rutas salen de resolve()
    void goto(ruta);
  const menuProveedor = (p: Prov): EntradaMenu[] => [
    { titulo: p.nombre },
    { texto: 'Abrir', icono: 'arrow-right', hacer: () => irA(resolve('/proveedores/[id]', { id: String(p.id) })) },
    {
      texto: 'Abrir en una pestaña nueva',
      icono: 'external-link',
      hacer: () => window.open(resolve('/proveedores/[id]', { id: String(p.id) }), '_blank', 'noopener'),
    },
    'raya',
    sesion.puede('almacen.gestionar') &&
      p.activo && {
        texto: 'Nuevo pedido de repuestos',
        icono: 'shopping-cart',
        hacer: () => irA(`${resolve('/almacen')}?pedir=${p.id}`),
      },
    p.email && { texto: 'Escribir un correo', icono: 'mail', hacer: () => window.open(`mailto:${p.email}`) },
    'raya',
    p.email && { texto: 'Copiar el correo', icono: 'mail', hacer: () => copiar(p.email!, 'Correo copiado') },
    p.telefono && { texto: 'Copiar el teléfono', icono: 'phone', hacer: () => copiar(p.telefono!, 'Teléfono copiado') },
    { texto: 'Copiar el código', icono: 'hash', hacer: () => copiar(p.codigo, 'Código copiado') },
  ];
  const pct = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${numero(v, 0)} %`);
  const dias = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${numero(v, 1)} d`);
</script>

{#if alta.abierta}
  <FormProveedor
    alGuardar={(id) => goto(resolve('/proveedores/[id]', { id: String(id) }), { replace: true })}
    alCancelar={() => alta.cerrar()}
  />
{:else}
  <div class="cabecera">
    <h1>Servicios externos</h1>
    <div class="herramientas">
      {#if pestana.valor === 'proveedores'}
        <SelectorVista opciones={VISTAS} valor={vista.valor} cambiar={(v) => vista.poner(v)} />
      {/if}
      <input
        type="search"
        placeholder={pestana.valor === 'proveedores' ? 'Nombre, NIF o contacto' : 'Trabajo, máquina o proveedor'}
        aria-label="Buscar"
        bind:value={buscar}
      />
      {#if pestana.valor === 'proveedores'}
        <a class="btn" href={resolve('/proveedores/valoraciones')}>Valoración</a>
        <a class="btn" href={resolve('/proveedores/revisiones')}>Si compensa</a>
        <a class="btn" href={resolve('/proveedores/papeles')}>Papeles</a>
        <Interruptor bind:marcado={verBajas} texto="Ver de baja" borde />
        {#if sesion.puede('catalogos.gestionar')}
          <a class="btn" href={resolve('/proveedores/repetidos')}>Repetidos</a>
          <button class="btn primario" type="button" onclick={() => alta.abrir()}>
            <Icono nombre="plus" tamano={15} />Nuevo proveedor
          </button>
        {/if}
      {:else if sesion.puede('ordenes.planificar')}
        <a class="btn primario" href="{resolve('/ordenes')}?nueva=1">
          <Icono nombre="plus" tamano={15} />Pedir un trabajo
        </a>
      {/if}
    </div>
  </div>

  <div class="pestanas" role="group" aria-label="Apartado">
    {#each PESTANAS as p (p.valor)}
      <button type="button" aria-pressed={pestana.valor === p.valor} onclick={() => pestana.poner(p.valor)}>
        <Icono nombre={p.icono} tamano={15} />{p.nombre}
      </button>
    {/each}
  </div>

  {#snippet entregas(v: number | null | undefined)}
    {#if v === null || v === undefined}
      <span class="muted">sin pedidos recibidos</span>
    {:else}
      <span class="entregas">
        <span><b class={tonoATiempo(v)}>{pct(v)}</b> a tiempo</span>
        <span class="barra {tonoATiempo(v)}" style:--lleno={v / 100}></span>
      </span>
    {/if}
  {/snippet}

  {#snippet homologacion(p: { homologado: boolean | number; homologacion_vigente: boolean })}
    {#if !p.homologado}<span class="chapa aviso">Sin homologar</span>
    {:else if !p.homologacion_vigente}<span class="chapa alerta">Caducada</span>
    {:else}<span class="chapa bien">Homologado</span>{/if}
  {/snippet}

  {#if pestana.valor === 'entre_manos'}
    <Pendientes {buscar} />
  {:else if pestana.valor === 'proveedores'}
    <Cargando promesa={proveedores}>
      {#snippet children(lista)}
        {@const q = buscar.trim().toLowerCase()}
        {@const coinciden = lista.filter(
          (p) => (verBajas || p.activo) && `${p.codigo} ${p.nombre} ${p.nif} ${p.contacto}`.toLowerCase().includes(q),
        )}
        {@const visibles = columnas.filtrar(coinciden)}
        {@const activos = lista.filter((p) => p.activo)}
        {#await estadisticas}
          <p class="resumen"><span><b>{activos.length}</b> proveedores activos</span></p>
        {:then est}
          {@const gasto = activos.reduce(
            (s, p) => s + (est[p.id]?.importe ?? 0) + (est[p.id]?.coste_intervenciones ?? 0),
            0,
          )}
          {@const flojos = activos.filter((p) => (est[p.id]?.a_tiempo_pct ?? 100) < UMBRAL_A_TIEMPO).length}
          {@const sinHomologar = activos.filter((p) => !p.homologado || !p.homologacion_vigente).length}
          <p class="resumen">
            <span><b>{activos.length}</b> proveedores activos</span>
            <span><b>{euros(gasto)}</b> pagados en pedidos y trabajos</span>
            <span class:alerta={sinHomologar > 0}><b>{sinHomologar}</b> sin homologar o caducados</span>
            <span class:alerta={flojos > 0}><b>{flojos}</b> por debajo del {UMBRAL_A_TIEMPO} % a tiempo</span>
          </p>

          <FiltrosColumnas lista={columnas} filas={coinciden} />

          {#if vista.valor === 'tarjetas'}
            <div class="tarjetas">
              {#each ORDEN_TIPOS.flatMap((t) => visibles.filter((p) => p.tipo === t)) as p (p.id)}
                {@const e = est[p.id]}
                {@const servicio = p.tipo === 'servicio_tecnico' || p.tipo === 'subcontrata'}
                <a
                  class="tarjeta"
                  class:inactiva={!p.activo}
                  href={resolve('/proveedores/[id]', { id: String(p.id) })}
                  use:menuContextual={() => menuProveedor(p)}
                >
                  <div class="tarjeta-cabeza">
                    <span class="icono"><Icono nombre={ICONO_TIPO[p.tipo] ?? 'boxes'} tamano={18} /></span>
                    <span>
                      <span class="nombre">{p.nombre}</span>
                      <span class="sub">{p.codigo} · {TIPOS_PROVEEDOR[p.tipo]}</span>
                      {@render homologacion(p)}
                    </span>
                  </div>
                  {@render entregas(e?.a_tiempo_pct)}
                  <div class="mini">
                    <span><b>{dias(e?.plazo_medio_dias)}</b>plazo real</span>
                    <span>
                      <b class:alerta={muchasIncidencias(e?.incidencias_pct ?? null)}>
                        {pct(e?.incidencias_pct)}
                      </b>incidencias
                    </span>
                    <span>
                      <b>{euros((e?.importe ?? 0) + (e?.coste_intervenciones ?? 0))}</b>
                      {servicio
                        ? `${p.intervenciones} ${p.intervenciones === 1 ? 'trabajo' : 'trabajos'}`
                        : `${p.pedidos} ${p.pedidos === 1 ? 'pedido' : 'pedidos'}`}
                    </span>
                  </div>
                </a>
              {:else}
                <p class="muted vacio">No hay proveedores{buscar ? ' que coincidan' : ' todavía'}.</p>
              {/each}
            </div>
          {:else}
            {#each ORDEN_TIPOS as t (t)}
              {@const deEste = visibles.filter((p) => p.tipo === t)}
              {#if deEste.length}
                <Grupo
                  nombre={TIPOS_PLURAL[t]}
                  n={deEste.length}
                  plegado={plegados.plegado(t)}
                  alternar={() => plegados.alternar(t)}
                >
                  {#snippet cabeza()}<Icono nombre={ICONO_TIPO[t] ?? 'boxes'} tamano={16} /><span class="grupo-nombre">
                      {TIPOS_PLURAL[t]}
                    </span>{/snippet}
                  <div class="tabla-ancha">
                    <table class="fija">
                      <colgroup>
                        <col /><col style:width="150px" /><col style:width="180px" /><col style:width="170px" /><col
                          style:width="125px"
                        /><col style:width="120px" /><col style:width="115px" />
                      </colgroup>
                      <thead>
                        <tr>
                          <th aria-sort={columnas.sentido('proveedor')}>
                            <CabeceraColumna lista={columnas} columna="proveedor" />
                          </th><th aria-sort={columnas.sentido('homologacion')}>
                            <CabeceraColumna lista={columnas} columna="homologacion" />
                          </th><th aria-sort={columnas.sentido('entregas')}>
                            <CabeceraColumna lista={columnas} columna="entregas" />
                          </th><th aria-sort={columnas.sentido('plazo')}>
                            <CabeceraColumna lista={columnas} columna="plazo" />
                          </th><th aria-sort={columnas.sentido('incidencias')}>
                            <CabeceraColumna lista={columnas} columna="incidencias" />
                          </th>
                          <th class="num" aria-sort={columnas.sentido('pagado')}>
                            <CabeceraColumna lista={columnas} columna="pagado" />
                          </th><th class="num" aria-sort={columnas.sentido('actividad')}>
                            <CabeceraColumna lista={columnas} columna="actividad" />
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {#each columnas.ordenar(deEste) as p (p.id)}
                          {@const e = est[p.id]}
                          <tr class:inactiva={!p.activo} use:menuContextual={() => menuProveedor(p)}>
                            <td class="nombre-celda">
                              <a href={resolve('/proveedores/[id]', { id: String(p.id) })}>{p.nombre}</a>
                              <span class="codigo">{p.codigo}</span>
                            </td>
                            <td>{@render homologacion(p)}</td>
                            <td>{@render entregas(e?.a_tiempo_pct)}</td>
                            <td>
                              <b>{dias(e?.plazo_medio_dias)}</b>
                              {#if p.plazo_entrega_dias !== null}<span class="muted">
                                  · pactado {p.plazo_entrega_dias} d
                                </span>{/if}
                            </td>
                            <td class:alerta={muchasIncidencias(e?.incidencias_pct ?? null)}>
                              {pct(e?.incidencias_pct)}
                            </td>
                            <td class="num">{euros((e?.importe ?? 0) + (e?.coste_intervenciones ?? 0))}</td>
                            <td class="num muted">
                              {t === 'servicio_tecnico' || t === 'subcontrata'
                                ? `${p.intervenciones} ${p.intervenciones === 1 ? 'trabajo' : 'trabajos'}`
                                : `${p.pedidos} ${p.pedidos === 1 ? 'pedido' : 'pedidos'}`}
                            </td>
                          </tr>
                        {/each}
                      </tbody>
                    </table>
                  </div>
                </Grupo>
              {/if}
            {/each}
            {#if !visibles.length}
              <p class="muted vacio">
                No hay proveedores{buscar || columnas.filtradas.length ? ' que coincidan' : ' todavía'}.
              </p>
            {/if}
          {/if}
          <p class="muted nota">
            A tiempo: pedidos recibidos en la fecha prevista o antes. Plazo real: días entre el pedido y su recepción.
            Incidencias: pedidos recibidos con material mal, roto o incompleto. Sirven para evaluar a los proveedores
            externos (ISO 9001:2015, apartado 8.4.1).
          </p>
        {/await}
      {/snippet}
    </Cargando>
  {:else}
    <Cargando promesa={trabajos}>
      {#snippet children(lista)}
        {@const q = buscar.trim().toLowerCase()}
        {@const coinciden = lista.filter(
          (o) =>
            o.proveedor_id &&
            `${o.titulo} ${o.activo_codigo} ${o.activo_nombre} ${o.proveedor ?? ''}`.toLowerCase().includes(q),
        )}
        {@const externos = columnasTrabajos.filtrar(coinciden)}
        {@const grupos = GRUPOS_TRABAJO.map((g) => ({
          ...g,
          ordenes: externos.filter((o) => grupoTrabajo(o, inicioMes) === g.clave),
        }))}
        {@const abiertos = externos.filter((o) => grupoTrabajo(o, inicioMes) !== 'terminado')}
        {@const terminados = grupos.find((g) => g.clave === 'terminado')?.ordenes ?? []}
        {#if !sesion.puede('ordenes.ver_todas')}
          <p class="muted vacio">Los trabajos externos los ven quienes planifican las órdenes.</p>
        {:else}
          <p class="resumen">
            <span><b>{abiertos.length}</b> trabajos abiertos</span>
            <span>
              <b>
                {numero(
                  abiertos.reduce((s, o) => s + (o.horas_parada ?? 0), 0),
                  1,
                )} h
              </b>
              de parada esperando a terceros
            </span>
            <span><b>{euros(terminados.reduce((s, o) => s + (o.coste_externo ?? 0), 0))}</b> este mes</span>
          </p>
          <FiltrosColumnas lista={columnasTrabajos} filas={coinciden} />
          {#each grupos as g (g.clave)}
            {#if g.ordenes.length}
              <Grupo
                nombre={g.nombre}
                n={g.ordenes.length}
                plegado={plegadosTrabajos.plegado(g.clave)}
                alternar={() => plegadosTrabajos.alternar(g.clave)}
              >
                {#snippet cabeza()}<span class="chapa {g.tono}">{g.nombre}</span>{/snippet}
                <div class="tabla-ancha">
                  <table class="fija">
                    <colgroup>
                      <col /><col style:width="230px" /><col style:width="120px" /><col style:width="100px" /><col
                        style:width="150px"
                      /><col style:width="110px" />
                    </colgroup>
                    <thead>
                      <tr>
                        <th aria-sort={columnasTrabajos.sentido('trabajo')}>
                          <CabeceraColumna lista={columnasTrabajos} columna="trabajo" />
                        </th><th aria-sort={columnasTrabajos.sentido('proveedor')}>
                          <CabeceraColumna lista={columnasTrabajos} columna="proveedor" />
                        </th><th aria-sort={columnasTrabajos.sentido('fecha')}>
                          <CabeceraColumna lista={columnasTrabajos} columna="fecha" />
                        </th><th aria-sort={columnasTrabajos.sentido('parada')}>
                          <CabeceraColumna lista={columnasTrabajos} columna="parada" />
                        </th><th class="num" aria-sort={columnasTrabajos.sentido('coste')}>
                          <CabeceraColumna lista={columnasTrabajos} columna="coste" />
                        </th>
                        <th class="num" aria-sort={columnasTrabajos.sentido('orden')}>
                          <CabeceraColumna lista={columnasTrabajos} columna="orden" />
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {#each columnasTrabajos.ordenar(g.ordenes) as o (o.id)}
                        <tr>
                          <td class="nombre-celda">
                            <a href={resolve('/ordenes/[id]', { id: String(o.id) })}>{o.titulo}</a>
                            <span class="sub">{o.activo_codigo} · {o.activo_nombre}</span>
                          </td>
                          <td class="nombre-celda">
                            {#if o.proveedor_id}<a
                                class="tenue"
                                href={resolve('/proveedores/[id]', { id: String(o.proveedor_id) })}
                              >
                                {o.proveedor}
                              </a>{/if}
                          </td>
                          <td class="muted">
                            {#if g.clave === 'terminado' && o.fin}{diaMes(o.fin)}
                            {:else if o.inicio}desde {diaMes(o.inicio)}
                            {:else if o.fecha_programada}{diaMes(o.fecha_programada)}
                            {:else}sin fecha{/if}
                          </td>
                          <td class="muted">{o.horas_parada ? `${numero(o.horas_parada, 1)} h` : '—'}</td>
                          <td class="num">
                            {#if o.coste_externo}{euros(o.coste_externo)}
                            {:else if o.presupuesto_externo}<span
                                class="muted presupuesto"
                                title="Presupuestado, aún sin factura"
                              >
                                {euros(o.presupuesto_externo)} presup.
                              </span>
                            {:else}—{/if}
                          </td>
                          <td class="num">
                            <span class="chapa {tonoEstado(o.estado)} sin-punto peq">{ESTADOS[o.estado]}</span>
                          </td>
                        </tr>
                      {/each}
                    </tbody>
                  </table>
                </div>
              </Grupo>
            {/if}
          {/each}
          {#if !externos.length}
            <p class="muted vacio">
              No hay trabajos de proveedores{buscar || columnasTrabajos.filtradas.length
                ? ' que coincidan'
                : ' abiertos ni terminados este mes'}.
            </p>
          {/if}
        {/if}
      {/snippet}
    </Cargando>
  {/if}
{/if}

<style>
  .vacio {
    text-align: center;
    padding: 32px 0;
  }
  .nota {
    font-size: 13px;
  }
  .fija {
    table-layout: fixed;
  }
  /* En el móvil cada fila es una tarjeta; en lo demás, el nombre no se queda sin sitio. */
  @media (min-width: 721px) {
    .fija {
      min-width: 1060px;
    }
  }
  .grupo-nombre {
    font-weight: 600;
    font-size: 14.5px;
  }
  .nombre-celda {
    white-space: normal;
  }
  .nombre-celda > a {
    color: var(--text);
    font-weight: 550;
  }
  .nombre-celda > a.tenue {
    font-weight: 450;
  }
  .codigo {
    color: var(--muted);
    font-size: 12.5px;
    margin-left: 6px;
    white-space: nowrap;
  }
  .sub {
    display: block;
    color: var(--muted);
    font-size: 13px;
  }
  td.alerta,
  b.alerta {
    color: var(--danger);
    font-weight: 600;
  }
  .entregas {
    display: block;
    font-size: 13.5px;
    color: var(--muted);
  }
  .entregas b {
    color: var(--text);
  }
  .entregas b.alerta {
    color: var(--danger);
  }
  .barra {
    display: block;
    height: 5px;
    margin-top: 4px;
    border-radius: 3px;
    background: var(--panel-2);
    background-image: linear-gradient(var(--color), var(--color));
    background-repeat: no-repeat;
    background-size: calc(var(--lleno) * 100%) 100%;
    --color: var(--accent);
  }
  .barra.bien {
    --color: var(--ok);
  }
  .barra.aviso {
    --color: var(--warn);
  }
  .barra.alerta {
    --color: var(--danger);
  }
  .tarjetas {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
    gap: 14px;
    margin-bottom: 14px;
  }
  .tarjeta {
    display: grid;
    gap: 12px;
    background: var(--hoja);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 16px 18px;
    color: var(--text);
    text-decoration: none;
  }
  .tarjeta:hover {
    border-color: var(--linea);
  }
  .tarjeta-cabeza {
    display: flex;
    gap: 12px;
    align-items: flex-start;
  }
  .tarjeta-cabeza .chapa {
    margin-top: 6px;
  }
  .icono {
    flex: none;
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border-radius: 8px;
    background: var(--panel-2);
    color: var(--muted);
  }
  .nombre {
    display: block;
    font-weight: 600;
  }
  .mini {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
    border-top: 1px solid var(--border);
    padding-top: 10px;
    font-size: 12.5px;
    color: var(--muted);
  }
  .mini b {
    display: block;
    font-size: 15px;
    color: var(--text);
  }
  .peq {
    font-size: 12px;
  }
  .presupuesto {
    white-space: nowrap;
  }
</style>
