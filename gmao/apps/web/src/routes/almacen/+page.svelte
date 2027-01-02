<script lang="ts">
  import { PaginaAlta } from '#lib/ui/pagina-alta.svelte.ts';
  import { menuContextual } from '#lib/ui/clic-derecho.ts';
  import type { EntradaMenu } from '#lib/ui/menu.svelte.ts';
  import { copiar } from '#lib/ui/portapapeles.ts';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import FormRepuesto from '#lib/features/almacen/FormRepuesto.svelte';
  import ListaCompra from '#lib/features/almacen/ListaCompra.svelte';
  import NuevoPedido from '#lib/features/almacen/NuevoPedido.svelte';
  import {
    barraExistencias,
    conRetraso,
    diaMes,
    ESTADOS_KANBAN_PEDIDO,
    porDia,
    porExistencias,
    TIPOS_MOV,
    conSigno,
    nombreCorto as corto,
  } from '#lib/features/almacen/vistas.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { ESTADOS_PEDIDO, tonoPedido } from '#lib/features/proveedores/etiquetas.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Avatar from '#lib/ui/Avatar.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import MalGuardado from '#lib/features/almacen/MalGuardado.svelte';
  import CabeceraColumna from '#lib/ui/CabeceraColumna.svelte';
  import FiltrosColumnas from '#lib/ui/FiltrosColumnas.svelte';
  import { ListaColumnas } from '#lib/ui/columnas.svelte.ts';
  import { euros, fechaLocal, numero, sumarDias } from '#lib/ui/formato.ts';
  import Grupo from '#lib/ui/Grupo.svelte';
  import Kanban from '#lib/ui/Kanban.svelte';
  import { Plegados, Recordado } from '#lib/ui/recordar.svelte.ts';
  import SelectorVista from '#lib/ui/SelectorVista.svelte';
  import { conFicha } from '#lib/features/usuarios/ficha-breve.svelte.ts';

  /**
   * Repuestos: los artículos agrupados por cómo están de existencias (hay que pedir, pedido en camino, con
   * existencias), en lista o en Kanban; los pedidos a proveedores por estado; y los movimientos por día. Las salidas a
   * las órdenes se hacen desde cada orden de trabajo.
   */
  const sesion = leerSesion();
  const gestiona = sesion.puede('almacen.gestionar');
  const hoy = fechaLocal();

  const PESTANAS = [
    { valor: 'repuestos', nombre: 'Repuestos', icono: 'package' },
    { valor: 'pedidos', nombre: 'Pedidos', icono: 'shopping-cart' },
    { valor: 'movimientos', nombre: 'Movimientos', icono: 'arrow-left-right' },
  ] as const;
  type Pestana = (typeof PESTANAS)[number]['valor'];
  const pestana = new Recordado<Pestana>(
    'almacen.pestana',
    'repuestos',
    PESTANAS.map((p) => p.valor),
  );
  const VISTAS = [
    { valor: 'lista', nombre: 'Lista', icono: 'list' },
    { valor: 'kanban', nombre: 'Kanban', icono: 'kanban' },
  ] as const;
  type Vista = (typeof VISTAS)[number]['valor'];
  const vistaRepuestos = new Recordado<Vista>('almacen.vista', 'lista', ['lista', 'kanban']);
  const vistaPedidos = new Recordado<Vista>('almacen.pedidos.vista', 'kanban', ['lista', 'kanban']);
  // La búsqueda general llega con ?pestana=<cuál>.
  const pestanaPedida = PESTANAS.find((p) => p.valor === page.url.searchParams.get('pestana'));
  if (pestanaPedida) pestana.poner(pestanaPedida.valor);
  const vista = $derived(pestana.valor === 'pedidos' ? vistaPedidos : vistaRepuestos);
  const plegados = new Plegados('almacen', ['baja']);
  const plegadosPedidos = new Plegados('almacen.pedidos', ['recibido', 'cancelado']);
  const plegadosMov = new Plegados('almacen.movimientos');

  let version = $state(0);
  const repuestos = $derived.by(() => {
    void version;
    return api('GET', '/api/almacen/repuestos');
  });
  const pedidos = $derived.by(() => {
    void version;
    return pestana.valor === 'pedidos' ? api('GET', '/api/almacen/pedidos') : Promise.resolve([]);
  });
  const movimientos = $derived(
    pestana.valor === 'movimientos' ? api('GET', '/api/almacen/movimientos') : Promise.resolve([]),
  );
  const pideAlta = page.url.searchParams.get('nueva') === '1' && gestiona;
  const alta = new PaginaAlta('repuesto', pideAlta);
  if (pideAlta) pestana.poner('repuestos');
  interface Borrador {
    proveedor: number;
    lineas: { repuesto_id: number; cantidad: number; precio: null }[];
  }
  let borrador = $state<Borrador>({ proveedor: 0, lineas: [] });
  // Desde el clic derecho de un proveedor se llega con ?pedir=<proveedor>: se abre un pedido nuevo para él. Desde la
  // búsqueda general, con ?pedir=0: el proveedor se elige en el formulario.
  const pedirA = Number(page.url.searchParams.get('pedir')) || 0;
  const pidePedido = pedirA > 0 || (gestiona && page.url.searchParams.get('pedir') === '0');
  if (pidePedido) {
    pestana.poner('repuestos');
    borrador = { proveedor: pedirA, lineas: [] };
  }
  const pedido = new PaginaAlta('pedido', pidePedido);
  function pedir(b: Borrador) {
    borrador = b;
    pedido.abrir();
  }
  let buscar = $state('');
  let familia = $state('');
  let clase = $state('');
  let proveedor = $state('');
  let tipoMov = $state('');
  let periodo = $state<'7' | '30' | 'todo'>('7');
  const CLASES = {
    repuesto: 'Repuesto',
    consumible: 'Consumible',
    herramienta: 'Herramienta',
    instrumento: 'Instrumento',
    epi: 'EPI',
  };
  const pedirUno = (r: { id: number; proveedor_id: number | null; cantidad_sugerida: number }) =>
    pedir({
      proveedor: r.proveedor_id ?? 0,
      lineas: [{ repuesto_id: r.id, cantidad: r.cantidad_sugerida, precio: null }],
    });

  // ── Clic derecho ──
  type Rep = Awaited<typeof repuestos>[number];
  type Ped = Awaited<typeof pedidos>[number];
  const columnas = new ListaColumnas<Rep>('almacen', {
    repuesto: { nombre: 'Repuesto', valor: (r) => r.descripcion, etiquetas: (r) => CLASES[r.clase] },
    familia: { nombre: 'Familia', valor: (r) => r.familia_nombre },
    existencias: { nombre: 'Existencias', tipo: 'numero', valor: (r) => r.existencias },
    hueco: { nombre: 'Hueco', valor: (r) => r.hueco },
    precio: { nombre: 'Precio medio', tipo: 'numero', unidad: '€', valor: (r) => r.precio },
    valor: { nombre: 'Valor', tipo: 'numero', unidad: '€', valor: (r) => r.valor },
  });
  const columnasPedidos = new ListaColumnas<Ped>('almacen.pedidos', {
    pedido: { nombre: 'Pedido', tipo: 'numero', valor: (p) => p.id },
    proveedor: { nombre: 'Proveedor', valor: (p) => p.proveedor },
    que: { nombre: 'Qué se pide', valor: (p) => p.resumen },
    cuando: {
      nombre: 'Cuándo',
      tipo: 'fecha',
      valor: (p) => (p.estado === 'recibido' ? (p.fecha_recepcion ?? p.fecha_prevista) : p.fecha_prevista),
    },
    importe: { nombre: 'Importe', tipo: 'numero', unidad: '€', valor: (p) => p.importe },
  });
  type Mov = Awaited<typeof movimientos>[number];
  const origen = (m: Mov) =>
    m.orden_id
      ? 'Orden de trabajo'
      : m.pedido_id
        ? 'Pedido'
        : m.corrige_id
          ? 'Corrección'
          : m.tipo === 'ajuste'
            ? 'Recuento de inventario'
            : m.tipo === 'entrada'
              ? 'Entrada sin pedido'
              : TIPOS_MOV[m.tipo].nombre;
  const columnasMov = new ListaColumnas<Mov>('almacen.movimientos', {
    hora: { nombre: 'Hora', tipo: 'fecha', valor: (m) => m.creado, sinFiltro: true },
    repuesto: { nombre: 'Repuesto', valor: (m) => m.repuesto },
    origen: { nombre: 'Origen', valor: origen },
    cantidad: { nombre: 'Cantidad', tipo: 'numero', valor: (m) => m.cantidad },
    precio: { nombre: 'Precio', tipo: 'numero', unidad: '€', valor: (m) => m.precio },
    quien: { nombre: 'Quién', valor: (m) => m.usuario },
  });
  const irA = (ruta: string) =>
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- las rutas salen de resolve()
    void goto(ruta);
  const aparte = (ruta: string) => window.open(ruta, '_blank', 'noopener');
  const menuRepuesto = (r: Rep): EntradaMenu[] => [
    { titulo: `${r.codigo} · ${r.descripcion}` },
    { texto: 'Abrir', icono: 'arrow-right', hacer: () => irA(resolve('/almacen/[id]', { id: String(r.id) })) },
    {
      texto: 'Abrir en una pestaña nueva',
      icono: 'external-link',
      hacer: () => aparte(resolve('/almacen/[id]', { id: String(r.id) })),
    },
    'raya',
    gestiona &&
      r.activo && {
        texto: r.proveedor ? `Pedir a ${r.proveedor}` : 'Pedir',
        icono: 'shopping-cart',
        hacer: () => {
          pestana.poner('repuestos');
          pedir({
            proveedor: r.proveedor_id ?? 0,
            lineas: [{ repuesto_id: r.id, cantidad: r.cantidad_sugerida || 1, precio: null }],
          });
        },
      },
    r.pedido_en_camino && {
      texto: `Ver el pedido ${r.pedido_en_camino}`,
      icono: 'truck',
      hacer: () => irA(resolve('/almacen/pedidos/[id]', { id: String(r.pedido_en_camino) })),
    },
    'raya',
    { texto: 'Copiar el código', icono: 'hash', hacer: () => copiar(r.codigo, 'Código copiado') },
    r.referencia_fabricante && {
      texto: 'Copiar la referencia del fabricante',
      icono: 'copy',
      hacer: () => copiar(r.referencia_fabricante!, 'Referencia copiada'),
    },
  ];
  const menuPedido = (p: Ped): EntradaMenu[] => [
    { titulo: `Pedido ${p.id} · ${p.proveedor}` },
    { texto: 'Abrir', icono: 'arrow-right', hacer: () => irA(resolve('/almacen/pedidos/[id]', { id: String(p.id) })) },
    {
      texto: 'Abrir en una pestaña nueva',
      icono: 'external-link',
      hacer: () => aparte(resolve('/almacen/pedidos/[id]', { id: String(p.id) })),
    },
    'raya',
    { texto: 'Copiar el número', icono: 'hash', hacer: () => copiar(String(p.id), 'Número copiado') },
  ];
</script>

{#if alta.abierta}
  <FormRepuesto
    alGuardar={(id) => goto(resolve('/almacen/[id]', { id: String(id) }), { replace: true })}
    alCancelar={() => alta.cerrar()}
  />
{:else if pedido.abierta}
  <Cargando promesa={repuestos}>
    {#snippet children(lista)}
      <NuevoPedido
        repuestos={lista}
        proveedorInicial={borrador.proveedor}
        lineasIniciales={borrador.lineas}
        alCrear={(id) => goto(resolve('/almacen/pedidos/[id]', { id: String(id) }), { replace: true })}
        alCancelar={() => pedido.cerrar()}
      />
    {/snippet}
  </Cargando>
{:else}
  <div class="cabecera">
    <h1>Repuestos</h1>
    <div class="herramientas">
      {#if pestana.valor !== 'movimientos'}
        <SelectorVista opciones={VISTAS} valor={vista.valor} cambiar={(v) => vista.poner(v)} />
      {/if}
      <input
        type="search"
        placeholder={pestana.valor === 'repuestos'
          ? 'Código o descripción'
          : pestana.valor === 'pedidos'
            ? 'Pedido o proveedor'
            : 'Repuesto u orden'}
        aria-label="Buscar"
        bind:value={buscar}
      />
      {#if pestana.valor === 'repuestos'}
        <a class="btn" href={resolve('/almacen/leer')}>Leer un código</a>
        <a class="btn" href={resolve('/almacen/etiquetas')}>Etiquetas</a>
        <a class="btn" href={resolve('/almacen/familias')}>Comparar</a>
      {/if}
      {#if gestiona && pestana.valor === 'repuestos'}
        <a class="btn" href={resolve('/almacen/repetidos')}>Repetidos</a>
        <button class="btn primario" type="button" onclick={() => alta.abrir()}>
          <Icono nombre="plus" tamano={15} />Nuevo repuesto
        </button>
      {:else if gestiona && pestana.valor === 'pedidos'}
        <button class="btn primario" type="button" onclick={() => pedir({ proveedor: 0, lineas: [] })}>
          <Icono nombre="plus" tamano={15} />Nuevo pedido
        </button>
      {/if}
    </div>
  </div>
  <MalGuardado />

  <div class="pestanas" role="group" aria-label="Apartado">
    {#each PESTANAS as p (p.valor)}
      <button type="button" aria-pressed={pestana.valor === p.valor} onclick={() => pestana.poner(p.valor)}>
        <Icono nombre={p.icono} tamano={15} />{p.nombre}
      </button>
    {/each}
  </div>

  {#snippet existencias(r: {
    existencias: number;
    punto_efectivo: number;
    stock_maximo: number | null;
    unidad: string;
    a_pedir: boolean;
    reservado: number;
  })}
    {@const b = barraExistencias(r)}
    <span class="existencias">
      <span>
        <b class:falta={r.a_pedir}>{numero(r.existencias)} {r.unidad}</b> · pedir a {numero(r.punto_efectivo)}
      </span>
      {#if r.reservado > 0}<span class="reservado">{numero(r.reservado)} reservado</span>{/if}
    </span>
    <span class="barra" class:falta={r.a_pedir} style:--lleno={b.lleno} style:--marca={b.marca}></span>
  {/snippet}

  <Cargando promesa={repuestos}>
    {#snippet children(lista)}
      {#if pestana.valor === 'repuestos'}
        {@const familias = [...new Set(lista.map((r) => r.familia_nombre).filter((f): f is string => !!f))].sort()}
        {@const q = buscar.trim().toLowerCase()}
        {@const coinciden = lista.filter(
          (r) =>
            (!familia || r.familia_nombre === familia) &&
            (!clase || r.clase === clase) &&
            `${r.codigo} ${r.descripcion} ${r.referencia_fabricante} ${r.fabricante}`.toLowerCase().includes(q),
        )}
        {@const visibles = columnas.filtrar(coinciden)}
        {@const grupos = porExistencias(visibles)}
        {@const activos = lista.filter((r) => r.activo)}
        {@const enCamino = new Set(activos.map((r) => r.pedido_en_camino).filter((p) => p)).size}
        {@const aPedir = activos.filter((r) => r.a_pedir && !r.en_camino).length}
        {@const bajoCritico = activos.filter((r) => r.nivel === 'critico').length}

        <div class="herramientas segunda">
          <select aria-label="Familia" bind:value={familia}>
            <option value="">Todas las familias</option>
            {#each familias as f (f)}<option value={f}>{f}</option>{/each}
          </select>
          <select aria-label="Clase" bind:value={clase}>
            <option value="">Todas las clases</option>
            {#each Object.entries(CLASES) as [v, n] (v)}<option value={v}>{n}</option>{/each}
          </select>
          <FiltrosColumnas lista={columnas} filas={coinciden} enFila />
        </div>
        <p class="resumen">
          <span><b>{activos.length}</b> repuestos</span>
          <span><b>{euros(lista.reduce((s, r) => s + r.valor, 0))}</b> en almacén</span>
          <span class:alerta={aPedir > 0}><b>{aPedir}</b> hay que pedir</span>
          <span><b>{enCamino}</b> {enCamino === 1 ? 'pedido' : 'pedidos'} en camino</span>
          {#if bajoCritico}<span class="alerta"><b>{bajoCritico}</b> bajo el stock crítico</span>{/if}
        </p>

        {#if vistaRepuestos.valor === 'kanban'}
          <Kanban
            columnas={grupos
              .filter((g) => g.clave !== 'baja')
              .map((g) => ({ nombre: g.nombre, tono: g.tono, elementos: g.elementos }))}
            clave={(r) => r.id}
            menu={menuRepuesto}
          >
            {#snippet tarjeta(r)}
              <div class="tarjeta-cabeza">
                <span class="codigo">{r.codigo}</span>
                {#if r.familia_nombre}<span class="etiqueta" title={r.familia_nombre}>{r.familia_nombre}</span>{/if}
              </div>
              <a class="tarjeta-titulo" href={resolve('/almacen/[id]', { id: String(r.id) })}>{r.descripcion}</a>
              {@render existencias(r)}
              <div class="pie">
                {#if r.en_camino && r.llega}
                  <span class="muted con-icono"><Icono nombre="truck" tamano={14} />llega {diaMes(r.llega)}</span>
                {:else if r.a_pedir && gestiona}
                  <button class="btn peq" type="button" onclick={() => pedirUno(r)}>
                    <Icono nombre="shopping-cart" tamano={14} />Pedir {numero(r.cantidad_sugerida)}
                  </button>
                {:else if r.hueco}
                  <span class="muted con-icono"><Icono nombre="map-pin" tamano={14} />{r.hueco}</span>
                {/if}
                <span class="espacio"></span>
                <span class="muted">{euros(r.precio)}</span>
              </div>
            {/snippet}
          </Kanban>
        {:else}
          {#if gestiona}
            <!-- Lo que hay que pedir sale como lista de compra: marcar, elegir proveedor y preparar los pedidos. -->
            <ListaCompra alPreparar={() => version++} />
          {/if}
          {#each grupos as g (g.clave)}
            {#if g.elementos.length && !(gestiona && g.clave === 'pedir')}
              <Grupo
                nombre={g.nombre}
                n={g.elementos.length}
                plegado={plegados.plegado(g.clave)}
                alternar={() => plegados.alternar(g.clave)}
              >
                {#snippet cabeza()}<span class="chapa {g.tono}">{g.nombre}</span>{/snippet}
                <div class="tabla-ancha">
                  <table class="fija">
                    <colgroup>
                      <col /><col style:width="130px" /><col style:width="210px" /><col style:width="95px" /><col
                        style:width="135px"
                      /><col style:width="100px" /><col style:width="190px" />
                    </colgroup>
                    <thead>
                      <tr>
                        <th aria-sort={columnas.sentido('repuesto')}>
                          <CabeceraColumna lista={columnas} columna="repuesto" />
                        </th><th aria-sort={columnas.sentido('familia')}>
                          <CabeceraColumna lista={columnas} columna="familia" />
                        </th><th aria-sort={columnas.sentido('existencias')}>
                          <CabeceraColumna lista={columnas} columna="existencias" />
                        </th><th aria-sort={columnas.sentido('hueco')}>
                          <CabeceraColumna lista={columnas} columna="hueco" />
                        </th>
                        <th class="num" aria-sort={columnas.sentido('precio')}>
                          <CabeceraColumna lista={columnas} columna="precio" />
                        </th><th class="num" aria-sort={columnas.sentido('valor')}>
                          <CabeceraColumna lista={columnas} columna="valor" />
                        </th><th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {#each columnas.ordenar(g.elementos) as r (r.id)}
                        <tr class:inactiva={!r.activo} use:menuContextual={() => menuRepuesto(r)}>
                          <td class="nombre">
                            <a href={resolve('/almacen/[id]', { id: String(r.id) })}>{r.descripcion}</a>
                            <span class="codigo">{r.codigo}</span>
                            {#if r.critico}<span class="chapa alerta sin-punto">Crítico</span>{/if}
                            {#if r.clase !== 'repuesto'}<span class="muted">
                                · {CLASES[r.clase].toLowerCase()}
                              </span>{/if}
                          </td>
                          <td>
                            {#if r.familia_nombre}<span class="etiqueta" title={r.familia_nombre}>
                                {r.familia_nombre}
                              </span>{/if}
                          </td>
                          <td>{@render existencias(r)}</td>
                          <td class="muted">{r.hueco || '—'}</td>
                          <td class="num">{euros(r.precio)}</td>
                          <td class="num">{euros(r.valor)}</td>
                          <td class="accion">
                            {#if r.en_camino && r.pedido_en_camino}
                              <a
                                class="muted"
                                href={resolve('/almacen/pedidos/[id]', { id: String(r.pedido_en_camino) })}
                              >
                                Pedido {r.pedido_en_camino}{r.llega ? ` · llega ${diaMes(r.llega)}` : ''}
                              </a>
                            {:else if r.a_pedir && gestiona}
                              <button class="btn peq" type="button" onclick={() => pedirUno(r)}>
                                <Icono nombre="shopping-cart" tamano={14} />Pedir {numero(r.cantidad_sugerida)}
                              </button>
                            {/if}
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
              No hay repuestos{buscar || familia || clase || columnas.filtradas.length ? ' que coincidan' : ' todavía'}.
            </p>
          {/if}
        {/if}
        <p class="muted nota">
          Se pide al llegar al punto de pedido (o al stock mínimo si no lo tiene), hasta el stock máximo, contando lo
          reservado para órdenes abiertas. El precio medio es el ponderado de las entradas.
        </p>
      {/if}
    {/snippet}
  </Cargando>

  {#if pestana.valor === 'pedidos'}
    <Cargando promesa={pedidos}>
      {#snippet children(lista)}
        {@const proveedores = [...new Set(lista.map((p) => p.proveedor))].sort()}
        {@const q = buscar.trim().toLowerCase()}
        {@const coinciden = lista.filter(
          (p) =>
            (!proveedor || p.proveedor === proveedor) &&
            `${p.id} ${p.proveedor} ${p.referencia} ${p.resumen ?? ''}`.toLowerCase().includes(q),
        )}
        {@const visibles = columnasPedidos.filtrar(coinciden)}
        {@const abiertos = lista.filter((p) => p.estado === 'pedido' || p.estado === 'parcial')}
        {@const tarde = abiertos.filter((p) => conRetraso(p, hoy)).length}
        {@const estados = vistaPedidos.valor === 'kanban' ? ESTADOS_KANBAN_PEDIDO : Object.keys(ESTADOS_PEDIDO)}
        {@const columnas = (estados as (keyof typeof ESTADOS_PEDIDO)[]).map((e) => ({
          clave: e,
          nombre: ESTADOS_PEDIDO[e],
          tono: tonoPedido(e),
          elementos: visibles.filter((p) => p.estado === e),
        }))}

        <div class="herramientas segunda">
          <select aria-label="Proveedor" bind:value={proveedor}>
            <option value="">Todos los proveedores</option>
            {#each proveedores as p (p)}<option value={p}>{p}</option>{/each}
          </select>
          <FiltrosColumnas lista={columnasPedidos} filas={coinciden} enFila />
        </div>
        <p class="resumen">
          <span><b>{abiertos.length}</b> {abiertos.length === 1 ? 'pedido abierto' : 'pedidos abiertos'}</span>
          <span><b>{euros(abiertos.reduce((s, p) => s + p.importe, 0))}</b> pendientes de recibir</span>
          <span class:alerta={tarde > 0}><b>{tarde}</b> con retraso</span>
          <span><b>{lista.filter((p) => p.estado === 'borrador').length}</b> sin enviar</span>
        </p>

        {#snippet cuando(p: (typeof lista)[number])}
          {#if p.estado === 'borrador'}sin enviar
          {:else if p.estado === 'parcial'}falta {(p.lineas_total ?? 0) - (p.lineas_recibidas ?? 0)}
            {(p.lineas_total ?? 0) - (p.lineas_recibidas ?? 0) === 1 ? 'línea' : 'líneas'}
          {:else if p.estado === 'recibido' && p.fecha_recepcion}{diaMes(p.fecha_recepcion)}
          {:else if p.fecha_prevista}{conRetraso(p, hoy) ? 'llegaba' : 'llega'} {diaMes(p.fecha_prevista)}
          {:else}—{/if}
        {/snippet}
        {#snippet lineas(p: (typeof lista)[number])}
          {#if p.estado === 'parcial'}{p.lineas_recibidas} de {p.lineas_total} líneas
          {:else}{p.lineas_total} {p.lineas_total === 1 ? 'línea' : 'líneas'}{/if}
        {/snippet}

        {#if vistaPedidos.valor === 'kanban'}
          <Kanban {columnas} clave={(p) => p.id} menu={menuPedido}>
            {#snippet tarjeta(p)}
              <div class="tarjeta-cabeza">
                <span class="codigo">Pedido {p.id}</span>
                <b>{euros(p.importe)}</b>
              </div>
              <a class="tarjeta-titulo" href={resolve('/almacen/pedidos/[id]', { id: String(p.id) })}>{p.proveedor}</a>
              <span class="sub">
                {p.resumen ? `${p.resumen} · ` : ''}{@render lineas(p)}
              </span>
              <span class="sub con-icono" class:tarde={conRetraso(p, hoy)}>
                <Icono nombre="calendar" tamano={14} />{@render cuando(p)}
              </span>
            {/snippet}
          </Kanban>
        {:else}
          {#each columnas as g (g.clave)}
            {#if g.elementos.length}
              <Grupo
                nombre={g.nombre}
                n={g.elementos.length}
                plegado={plegadosPedidos.plegado(g.clave)}
                alternar={() => plegadosPedidos.alternar(g.clave)}
              >
                {#snippet cabeza()}<span class="chapa {g.tono}">{g.nombre}</span>{/snippet}
                <div class="tabla-ancha">
                  <table class="fija">
                    <colgroup>
                      <col style:width="110px" /><col /><col /><col style:width="160px" /><col style:width="120px" />
                    </colgroup>
                    <thead>
                      <tr>
                        <th aria-sort={columnasPedidos.sentido('pedido')}>
                          <CabeceraColumna lista={columnasPedidos} columna="pedido" />
                        </th><th aria-sort={columnasPedidos.sentido('proveedor')}>
                          <CabeceraColumna lista={columnasPedidos} columna="proveedor" />
                        </th><th aria-sort={columnasPedidos.sentido('que')}>
                          <CabeceraColumna lista={columnasPedidos} columna="que" />
                        </th><th aria-sort={columnasPedidos.sentido('cuando')}>
                          <CabeceraColumna lista={columnasPedidos} columna="cuando" />
                        </th><th class="num" aria-sort={columnasPedidos.sentido('importe')}>
                          <CabeceraColumna lista={columnasPedidos} columna="importe" />
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {#each columnasPedidos.ordenar(g.elementos) as p (p.id)}
                        <tr use:menuContextual={() => menuPedido(p)}>
                          <td><a href={resolve('/almacen/pedidos/[id]', { id: String(p.id) })}>Pedido {p.id}</a></td>
                          <td class="nombre">
                            {p.proveedor}{#if p.referencia}<span class="codigo">{p.referencia}</span>{/if}
                          </td>
                          <td class="muted nombre">
                            {p.resumen ? `${p.resumen} · ` : ''}{@render lineas(p)}
                          </td>
                          <td class:tarde={conRetraso(p, hoy)}>{@render cuando(p)}</td>
                          <td class="num">{euros(p.importe)}</td>
                        </tr>
                      {:else}
                        <tr><td colspan="5" class="muted">Ninguno.</td></tr>
                      {/each}
                    </tbody>
                  </table>
                </div>
              </Grupo>
            {/if}
          {/each}
        {/if}
      {/snippet}
    </Cargando>
  {:else if pestana.valor === 'movimientos'}
    <Cargando promesa={movimientos}>
      {#snippet children(lista)}
        {@const desde = periodo === 'todo' ? '' : sumarDias(hoy, -Number(periodo) + 1)}
        {@const q = buscar.trim().toLowerCase()}
        {@const coinciden = lista.filter(
          (m) =>
            (!tipoMov || m.tipo === tipoMov) &&
            (!desde || m.creado.slice(0, 10) >= sumarDias(desde, -1)) &&
            `${m.repuesto_codigo} ${m.repuesto} ${m.orden_id ? `ot ${m.orden_id}` : ''} ${m.usuario ?? ''}`
              .toLowerCase()
              .includes(q),
        )}
        {@const dias = porDia(columnasMov.filtrar(coinciden), hoy).filter((d) => !desde || d.dia >= desde)}
        {@const importe = (tipo: string) =>
          dias
            .flatMap((d) => d.elementos)
            .filter((m) => m.tipo === tipo)
            .reduce((s, m) => s + m.cantidad * m.precio, 0)}
        {@const n = dias.reduce((s, d) => s + d.elementos.length, 0)}

        <div class="herramientas segunda">
          <select aria-label="Tipo de movimiento" bind:value={tipoMov}>
            <option value="">Entradas, salidas y ajustes</option>
            {#each Object.entries(TIPOS_MOV) as [v, t] (v)}<option value={v}>{t.nombre}</option>{/each}
          </select>
          <select aria-label="Periodo" bind:value={periodo}>
            <option value="7">Últimos 7 días</option>
            <option value="30">Últimos 30 días</option>
            <option value="todo">Todos</option>
          </select>
          <FiltrosColumnas lista={columnasMov} filas={coinciden} enFila />
        </div>
        <p class="resumen">
          <span><b>{n}</b> {n === 1 ? 'movimiento' : 'movimientos'}</span>
          <span><b>{euros(importe('entrada'))}</b> en entradas</span>
          <span><b>{euros(-importe('salida') || 0)}</b> en salidas</span>
          <span><b>{euros(importe('ajuste'))}</b> en ajustes de inventario</span>
        </p>

        {#each dias as d (d.dia)}
          <Grupo
            nombre={d.nombre}
            n={d.elementos.length}
            plegado={plegadosMov.plegado(d.dia)}
            alternar={() => plegadosMov.alternar(d.dia)}
          >
            <div class="tabla-ancha">
              <table class="fija">
                <colgroup>
                  <col style:width="85px" /><col style:width="40px" /><col /><col style:width="220px" /><col
                    style:width="110px"
                  /><col style:width="100px" /><col style:width="170px" />
                </colgroup>
                <thead>
                  <tr>
                    <th aria-sort={columnasMov.sentido('hora')}>
                      <CabeceraColumna lista={columnasMov} columna="hora" />
                    </th><th><span class="oculto">Tipo</span></th><th aria-sort={columnasMov.sentido('repuesto')}>
                      <CabeceraColumna lista={columnasMov} columna="repuesto" />
                    </th><th aria-sort={columnasMov.sentido('origen')}>
                      <CabeceraColumna lista={columnasMov} columna="origen" />
                    </th>
                    <th class="num" aria-sort={columnasMov.sentido('cantidad')}>
                      <CabeceraColumna lista={columnasMov} columna="cantidad" />
                    </th><th class="num" aria-sort={columnasMov.sentido('precio')}>
                      <CabeceraColumna lista={columnasMov} columna="precio" />
                    </th><th aria-sort={columnasMov.sentido('quien')}>
                      <CabeceraColumna lista={columnasMov} columna="quien" />
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {#each columnasMov.ordenar(d.elementos) as m (m.id)}
                    {@const t = TIPOS_MOV[m.tipo]}
                    <tr>
                      <td class="muted">{m.hora}</td>
                      <td class="tipo {t.tono}" title={t.nombre}><Icono nombre={t.icono} tamano={16} /></td>
                      <td class="nombre">
                        <a href={resolve('/almacen/[id]', { id: String(m.repuesto_id) })}>{m.repuesto}</a>
                        <span class="codigo">{m.repuesto_codigo}</span>
                      </td>
                      <td class="muted origen">
                        {#if m.orden_id}<a class="muted" href={resolve('/ordenes/[id]', { id: String(m.orden_id) })}>
                            Orden {m.orden_id}
                          </a>
                        {:else if m.pedido_id}<a
                            class="muted"
                            href={resolve('/almacen/pedidos/[id]', { id: String(m.pedido_id) })}
                          >
                            Pedido {m.pedido_id}
                          </a>
                        {:else if m.corrige_id}Corrección
                        {:else if m.tipo === 'ajuste'}Recuento de inventario
                        {:else if m.tipo === 'entrada'}Entrada sin pedido
                        {:else}{t.nombre}{/if}
                        <span class="almacen">· {m.almacen}</span>
                      </td>
                      <td class="num cantidad {t.tono}">{conSigno(m.cantidad)} {m.unidad}</td>
                      <td class="num muted">{euros(m.precio)}</td>
                      <td>
                        {#if m.usuario}<span class="persona" {...conFicha(m.usuario_id, m.usuario)}>
                            <Avatar nombre={m.usuario} />{corto(m.usuario)}
                          </span>
                        {:else}<span class="muted">—</span>{/if}
                      </td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
          </Grupo>
        {:else}
          <p class="muted vacio">Ningún movimiento{periodo === 'todo' ? '' : ' en estos días'}.</p>
        {/each}
        <p class="muted nota">
          Se ven los 300 últimos movimientos. Las entradas sin pedido y los recuentos se apuntan en la ficha de cada
          repuesto.
        </p>
      {/snippet}
    </Cargando>
  {/if}
{/if}

<style>
  .segunda {
    margin: 0 0 12px;
  }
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
  .nombre {
    white-space: normal;
  }
  .nombre > a {
    color: var(--text);
    font-weight: 550;
  }
  .codigo {
    color: var(--muted);
    font-size: 12.5px;
    margin-left: 6px;
    letter-spacing: 0.02em;
    white-space: nowrap;
  }
  td .etiqueta,
  .tarjeta-cabeza .etiqueta {
    display: inline-block;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    vertical-align: middle;
  }
  .tarjeta-cabeza .etiqueta {
    max-width: 60%;
  }
  .tarjeta-cabeza .codigo {
    margin-left: 0;
  }
  .nombre .chapa {
    margin-left: 6px;
  }
  .existencias {
    display: flex;
    gap: 8px;
    justify-content: space-between;
    font-size: 13px;
    color: var(--muted);
  }
  .existencias b {
    color: var(--text);
    font-weight: 600;
  }
  .existencias b.falta {
    color: var(--danger);
  }
  .reservado {
    font-size: 12px;
  }
  /* La barra se llena hasta las existencias; la raya vertical es el punto de pedido. */
  .barra {
    display: block;
    position: relative;
    height: 5px;
    margin-top: 4px;
    border-radius: 3px;
    background: var(--panel-2);
    background-image: linear-gradient(var(--ok), var(--ok));
    background-repeat: no-repeat;
    background-size: calc(var(--lleno) * 100%) 100%;
  }
  .barra.falta {
    background-image: linear-gradient(var(--danger), var(--danger));
  }
  .barra::after {
    content: '';
    position: absolute;
    top: -3px;
    bottom: -3px;
    left: calc(var(--marca) * 100%);
    width: 2px;
    background: var(--muted);
    border-radius: 1px;
  }
  .accion {
    text-align: right;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .accion a {
    font-size: 13px;
  }
  .tarjeta-cabeza {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    font-size: 12.5px;
  }
  .tarjeta-titulo {
    display: block;
    text-decoration: none;
    color: var(--text);
    font-weight: 550;
    margin: 4px 0 6px;
  }
  .sub {
    display: block;
    color: var(--muted);
    font-size: 13px;
    margin-top: 2px;
  }
  .pie {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 8px;
    font-size: 13px;
  }
  .espacio {
    flex: 1;
  }
  .con-icono {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  .tarde {
    color: var(--danger);
  }
  .tipo :global(svg) {
    vertical-align: -3px;
  }
  .entra {
    color: var(--ok);
  }
  .sale {
    color: var(--danger);
  }
  .ajuste {
    color: var(--warn);
  }
  .cantidad {
    font-weight: 600;
  }
  .origen {
    white-space: normal;
  }
  .origen a {
    font-weight: 450;
  }
  .almacen {
    font-size: 12.5px;
  }
  .persona {
    white-space: nowrap;
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  .oculto {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
  }
  @media (max-width: 720px) {
    .fija {
      table-layout: auto;
    }
  }
</style>
