<script lang="ts">
  import { PaginaAlta } from '#lib/ui/pagina-alta.svelte.ts';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import AltaActivo from '#lib/features/activos/AltaActivo.svelte';
  import { ESTADOS_ACTIVO } from '#lib/features/activos/etiquetas.ts';
  import MaquinasAMedias from '#lib/features/activos/MaquinasAMedias.svelte';
  import MaquinasFuera from '#lib/features/activos/MaquinasFuera.svelte';
  import TarjetaMaquina from '#lib/features/activos/TarjetaMaquina.svelte';
  import { accionesMaquina } from '#lib/features/activos/acciones-maquina.ts';
  import { menuMaquina, type MaquinaMenu } from '#lib/features/activos/menu-maquina.ts';
  import { menuContextual } from '#lib/ui/clic-derecho.ts';
  import { enArbol, porCodigo, porUbicacion } from '#lib/features/activos/vistas.ts';
  import BarrasHorizontales from '#lib/features/indicadores/BarrasHorizontales.svelte';
  import { periodos } from '#lib/features/inicio/resumen.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import CabeceraColumna from '#lib/ui/CabeceraColumna.svelte';
  import FiltrosColumnas from '#lib/ui/FiltrosColumnas.svelte';
  import { ListaColumnas } from '#lib/ui/columnas.svelte.ts';
  import Grupo from '#lib/ui/Grupo.svelte';
  import Interruptor from '#lib/ui/Interruptor.svelte';
  import { Plegados, Recordado } from '#lib/ui/recordar.svelte.ts';
  import SelectorVista from '#lib/ui/SelectorVista.svelte';

  /**
   * Máquinas: la lista agrupada por ubicación (por defecto), el árbol línea › máquina › conjunto, o las tarjetas con
   * su dibujo y, debajo, las gráficas de averías y parada del último año.
   */
  const sesion = leerSesion();
  const veIndicadores = sesion.puede('indicadores.ver');
  // La búsqueda general llega con ?nueva=1 para dar de alta.
  const alta = new PaginaAlta('maquina', page.url.searchParams.get('nueva') === '1' && sesion.puede('activos.editar'));
  /** La ficha a medias que se está terminando. */
  let aMedias = $state.raw<Respuesta<'/api/activos/borradores'>[number] | null>(null);
  /** La máquina que se copia: llega con ?nueva=1&como=<id>. */
  const como = Number(page.url.searchParams.get('como')) || null;
  let copiada = $state.raw(como ? api('GET', '/api/activos/{id}', { params: { id: como } }).catch(() => null) : null);
  const cerrarAlta = () => {
    aMedias = null;
    copiada = null;
    alta.cerrar();
  };
  let buscar = $state('');
  const VISTAS = [
    { valor: 'lista', nombre: 'Lista', icono: 'list' },
    { valor: 'arbol', nombre: 'Árbol', icono: 'list-tree' },
    { valor: 'tarjetas', nombre: 'Tarjetas', icono: 'layout-grid' },
  ] as const;
  type Vista = (typeof VISTAS)[number]['valor'];
  const vista = new Recordado<Vista>(
    'maquinas.vista',
    'lista',
    VISTAS.map((v) => v.valor),
  );
  const plegados = new Plegados('maquinas');
  let clase = $state('');
  let zona = $state('');
  let verBaja = $state(false);
  /** Las que llevo yo, por su mantenimiento o por su uso. */
  let mias = $state(false);
  const yo = sesion.yo?.id;
  const activos = api('GET', '/api/activos');
  const accMaquina = accionesMaquina();
  const permisosMaquina = {
    planifica: sesion.puede('ordenes.planificar'),
    avisa: sesion.puede('ordenes.avisar'),
    veOrdenes: sesion.puede('ordenes.ver_todas'),
  };
  const menuDe = (m: MaquinaMenu) => menuMaquina(m, permisosMaquina, accMaquina);
  const anio = periodos(365).actual;
  const pareto = (dimension: 'activo' | 'clase', medida: 'numero' | 'horas_parada') =>
    veIndicadores
      ? api('GET', '/api/indicadores/pareto', { query: { ...anio, dimension, medida } }).then((r) => r.barras)
      : Promise.resolve([]);
  // Las averías de cada máquina, por código: vienen en el Pareto y no en la lista de máquinas.
  let nAverias = $state.raw(new Map<string, number>());
  const porMaquina = pareto('activo', 'numero').then((barras) => {
    nAverias = porCodigo(barras);
    return barras;
  });
  type Maquina = Awaited<typeof activos>[number];
  const columnas = new ListaColumnas<Maquina>('maquinas', {
    maquina: { nombre: 'Máquina', valor: (a) => a.codigo, etiquetas: (a) => `${a.codigo} ${a.nombre}` },
    estado: { nombre: 'Estado', valor: (a) => ESTADOS_ACTIVO[a.estado] },
    criticidad: {
      nombre: 'Criticidad',
      valor: (a) => a.criticidad,
      sentidos: ['De la A a la C', 'De la C a la A'],
    },
    ordenes: { nombre: 'Órdenes', tipo: 'numero', valor: (a) => a.ordenes_abiertas },
    ...(veIndicadores
      ? {
          averias: {
            nombre: 'Averías 12 m',
            tipo: 'numero' as const,
            valor: (a: Maquina) => nAverias.get(a.codigo) ?? 0,
          },
        }
      : {}),
    horas: { nombre: 'Horas de uso', tipo: 'numero', unidad: 'h', valor: (a) => a.horas_uso },
  });
  const datos = Promise.all([
    activos,
    porMaquina,
    pareto('activo', 'horas_parada'),
    pareto('clase', 'numero'),
    veIndicadores
      ? api('GET', '/api/indicadores/disponibilidad', { query: anio }).then((r) =>
          Object.fromEntries(r.maquinas.map((m) => [m.activo_id, m.disponibilidad])),
        )
      : Promise.resolve({} as Record<number, number | null>),
  ]);
  const esMia = (a: Maquina) => a.responsable_id === yo || a.operativo_id === yo;
  const coincide = (a: Maquina) =>
    (!mias || esMia(a)) &&
    (verBaja || a.estado !== 'baja') &&
    (!clase || a.clase === clase) &&
    (!zona || a.ubicacion === zona || a.ubicacion.startsWith(`${zona} › `)) &&
    `${a.codigo} ${a.nombre} ${a.ubicacion}`.toLowerCase().includes(buscar.trim().toLowerCase());
</script>

{#if alta.abierta}
  {#await aMedias ? null : copiada then igualQue}
    <AltaActivo
      {aMedias}
      {igualQue}
      alGuardar={(id) => (id ? goto(resolve('/activos/[id]', { id: String(id) }), { replace: true }) : cerrarAlta())}
      alCancelar={cerrarAlta}
    />
  {/await}
{:else}
  <div class="cabecera">
    <h1>Máquinas</h1>
    <SelectorVista opciones={VISTAS} valor={vista.valor} cambiar={(v) => vista.poner(v)} />
    <div class="herramientas">
      <input type="search" placeholder="Código, nombre o ubicación" aria-label="Buscar máquina" bind:value={buscar} />
      {#if sesion.puede('activos.editar')}
        <button class="btn primario" type="button" onclick={() => alta.abrir()}>
          <Icono nombre="plus" tamano={15} />Nueva máquina
        </button>
      {/if}
    </div>
  </div>
  {#if sesion.puede('activos.editar')}
    <MaquinasAMedias
      abrir={(x) => {
        aMedias = x;
        alta.abrir();
      }}
    />
  {/if}
  <MaquinasFuera />
  <Cargando promesa={datos}>
    {#snippet children([lista, averias, paradas, porClase, disponibilidades])}
      {@const nParada = porCodigo(paradas)}
      {@const clases = [...new Set(lista.map((a) => a.clase).filter((c): c is string => !!c))].sort()}
      {@const zonas = [...new Set(lista.map((a) => a.ubicacion.split(' › ')[0]!).filter(Boolean))].sort()}
      {@const coinciden = lista.filter(coincide)}
      {@const visibles = columnas.filtrar(coinciden)}
      {@const paradas_ = lista.filter((a) => a.estado === 'parada').length}

      <div class="herramientas segunda">
        <select bind:value={clase} aria-label="Clase de equipo">
          <option value="">Todas las clases</option>
          {#each clases as c (c)}<option value={c}>{c}</option>{/each}
        </select>
        <select bind:value={zona} aria-label="Zona">
          <option value="">Todas las zonas</option>
          {#each zonas as z (z)}<option value={z}>{z}</option>{/each}
        </select>
        {#if mias || lista.some(esMia)}
          <Interruptor bind:marcado={mias} texto="Las que llevo yo" borde />
        {/if}
        <Interruptor bind:marcado={verBaja} texto="Ver de baja" borde />
        <FiltrosColumnas lista={columnas} filas={coinciden} enFila />
      </div>

      <p class="resumen">
        <span><b>{lista.filter((a) => a.estado === 'servicio').length}</b> en servicio</span>
        <span class:alerta={paradas_ > 0}><b>{paradas_}</b> {paradas_ === 1 ? 'parada' : 'paradas'}</span>
        <span><b>{lista.filter((a) => a.ordenes_abiertas > 0).length}</b> con órdenes abiertas</span>
        {#if veIndicadores}
          <span><b>{averias.reduce((s, b) => s + b.valor, 0)}</b> averías en 12 meses</span>
        {/if}
      </p>

      {#snippet filaMaquina(a: (typeof lista)[number], nivel: number)}
        <tr class:inactiva={a.estado === 'baja'} use:menuContextual={() => menuDe(a)}>
          <td class="maquina" style:padding-left="{14 + nivel * 26}px">
            <span class="dibujo" class:parada={a.estado === 'parada'}><Icono nombre="activos" tamano={17} /></span>
            <span>
              <a href={resolve('/activos/[id]', { id: String(a.id) })}><b>{a.codigo}</b> {a.nombre}</a>
              <span class="sub">
                {[a.clase, vista.valor === 'lista' ? '' : a.ubicacion].filter(Boolean).join(' · ') || '—'}
              </span>
            </span>
          </td>
          <td>
            <span class="chapa {a.estado === 'parada' ? 'alerta' : a.estado === 'baja' ? 'gris' : 'bien'}">
              {ESTADOS_ACTIVO[a.estado]}
            </span>
          </td>
          <td><span class="criticidad c{a.criticidad}">{a.criticidad}</span></td>
          <td>
            {#if a.ordenes_abiertas}<span class="ots"><Icono nombre="ordenes" tamano={15} />{a.ordenes_abiertas}</span>
            {:else}<span class="muted">—</span>{/if}
          </td>
          {#if veIndicadores}<td class="num">{nAverias.get(a.codigo) ?? 0}</td>{/if}
          <td class="num">{Math.round(a.horas_uso).toLocaleString('es-ES')} h</td>
        </tr>
      {/snippet}
      {#snippet tabla(filas: { a: (typeof lista)[number]; nivel: number }[])}
        <div class="tabla-ancha">
          <table class="fija">
            <colgroup>
              <col /><col style:width="140px" /><col style:width="120px" /><col style:width="110px" />
              {#if veIndicadores}<col style:width="135px" />{/if}<col style:width="145px" />
            </colgroup>
            <thead>
              <tr>
                <th aria-sort={columnas.sentido('maquina')}>
                  <CabeceraColumna lista={columnas} columna="maquina" />
                </th><th aria-sort={columnas.sentido('estado')}>
                  <CabeceraColumna lista={columnas} columna="estado" />
                </th><th aria-sort={columnas.sentido('criticidad')}>
                  <CabeceraColumna lista={columnas} columna="criticidad" />
                </th><th aria-sort={columnas.sentido('ordenes')}>
                  <CabeceraColumna lista={columnas} columna="ordenes" />
                </th>
                {#if veIndicadores}<th class="num" aria-sort={columnas.sentido('averias')}>
                    <CabeceraColumna lista={columnas} columna="averias" />
                  </th>{/if}<th class="num" aria-sort={columnas.sentido('horas')}>
                  <CabeceraColumna lista={columnas} columna="horas" />
                </th>
              </tr>
            </thead>
            <tbody>
              {#each filas as f (f.a.id)}{@render filaMaquina(f.a, f.nivel)}{/each}
            </tbody>
          </table>
        </div>
      {/snippet}

      {#if visibles.length === 0}
        <p class="muted vacio">
          No hay máquinas{buscar || clase || zona || mias || columnas.filtradas.length ? ' que coincidan' : ' todavía'}.
        </p>
      {:else if vista.valor === 'lista'}
        {#each porUbicacion(visibles) as g (g.ubicacion)}
          <Grupo
            nombre={g.nombre}
            n={g.maquinas.length}
            plegado={plegados.plegado(g.ubicacion)}
            alternar={() => plegados.alternar(g.ubicacion)}
          >
            {#snippet cabeza()}<Icono nombre="map-pin" tamano={16} /><span class="grupo-nombre">
                {g.nombre}
              </span>{/snippet}
            {@render tabla(columnas.ordenar(g.maquinas).map((a) => ({ a, nivel: 0 })))}
          </Grupo>
        {/each}
      {:else if vista.valor === 'arbol'}
        {@render tabla(enArbol(visibles, columnas.comparar).map((a) => ({ a, nivel: a.nivel })))}
      {:else}
        <div class="maquinas">
          {#each columnas.ordenar(visibles) as a (a.id)}
            <TarjetaMaquina
              activo={a}
              averias={nAverias.get(a.codigo) ?? 0}
              parada={nParada.get(a.codigo) ?? 0}
              disponibilidad={disponibilidades[a.id] ?? null}
              menu={() => menuDe(a)}
            />
          {/each}
        </div>
        {#if veIndicadores}
          <h2>Gráficas del último año</h2>
          <div class="graficas">
            <BarrasHorizontales
              barras={averias.slice(0, 8)}
              unidad={['avería', 'averías']}
              titulo="Averías por máquina"
            />
            <BarrasHorizontales barras={paradas.slice(0, 8)} unidad="h" titulo="Horas de parada por máquina" />
            <BarrasHorizontales
              barras={porClase}
              unidad={['avería', 'averías']}
              titulo="Averías por clase de equipo"
              nombre={(c) => c}
              apilada
            />
          </div>
        {/if}
      {/if}
    {/snippet}
  </Cargando>
{/if}

<style>
  .segunda {
    margin: 4px 0 12px;
  }
  .vacio {
    text-align: center;
    padding: 32px 0;
  }
  .fija {
    table-layout: fixed;
  }
  .grupo-nombre {
    font-weight: 600;
    font-size: 14.5px;
  }
  .maquina {
    display: flex;
    align-items: center;
    gap: 12px;
    white-space: normal;
  }
  .maquina a {
    color: var(--text);
    font-weight: 450;
  }
  .maquina a b {
    font-weight: 600;
    margin-right: 4px;
  }
  .dibujo {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    border-radius: 7px;
    background: var(--panel-2);
    color: var(--muted);
    flex: none;
  }
  .dibujo.parada {
    background: var(--danger-soft);
    color: var(--danger);
  }
  .criticidad {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    border-radius: 5px;
    font-size: 12.5px;
    font-weight: 650;
    border: 1px solid currentColor;
  }
  .cA {
    color: var(--danger);
    background: var(--danger-soft);
  }
  .cB {
    color: var(--warn);
    background: var(--warn-soft);
  }
  .cC {
    color: var(--muted);
    background: var(--panel-2);
  }
  .ots {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--link);
    font-weight: 550;
  }
  .maquinas {
    display: grid;
    gap: 16px 24px;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  }
  @media (max-width: 600px) {
    .maquinas {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px 12px;
    }
    .fija {
      table-layout: auto;
    }
  }
  .nota {
    font-size: 13px;
    margin-top: 16px;
  }
  .graficas {
    display: grid;
    gap: 32px 48px;
    grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  }
</style>
