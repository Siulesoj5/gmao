<script lang="ts">
  import { PaginaAlta } from '#lib/ui/pagina-alta.svelte.ts';
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { ESTADOS, pasado, tonoEstado, type Estado } from '#lib/features/ordenes/etiquetas.ts';
  import { porEstado } from '#lib/features/ordenes/lista.ts';
  import TraerAvisos from '#lib/features/ordenes/TraerAvisos.svelte';
  import NuevaOrden from '#lib/features/ordenes/NuevaOrden.svelte';
  import { MODALIDADES } from '#lib/features/preventivo/etiquetas.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Avatar from '#lib/ui/Avatar.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import CabeceraColumna from '#lib/ui/CabeceraColumna.svelte';
  import FiltrosColumnas from '#lib/ui/FiltrosColumnas.svelte';
  import { ListaColumnas } from '#lib/ui/columnas.svelte.ts';
  import { fecha, numero } from '#lib/ui/formato.ts';
  import Grupo from '#lib/ui/Grupo.svelte';
  import { Plegados } from '#lib/ui/recordar.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { conFicha } from '#lib/features/usuarios/ficha-breve.svelte.ts';

  /**
   * Avisos de avería (correctivo, UNE-EN 13306:2018, 7.6 a 7.8): las averías abiertas agrupadas por estado, como las
   * órdenes, con los avisos sin aprobar arriba para aprobarlos en la misma fila o abrirlos. Al final, plegado, las
   * averías que se repiten en el mismo elemento de la misma máquina, que piden un análisis de causa raíz. Las cifras
   * de los últimos 12 meses están en el historial.
   */
  const sesion = leerSesion();
  const planifica = sesion.puede('ordenes.planificar');
  let version = $state(0);
  const panel = $derived.by(() => {
    void version;
    return api('GET', '/api/correctivo');
  });
  const aviso = new PaginaAlta('aviso');
  let trayendo = $state(false);
  let buscar = $state('');
  let activo = $state('');
  const activos = $derived(aviso.abierta ? api('GET', '/api/activos') : Promise.resolve([]));
  const plegados = new Plegados('averias', ['repetitivas']);
  const PRIORIDAD: Record<number, string> = { 1: 'Urgente', 2: 'Alta', 3: 'Normal', 4: 'Baja' };
  const dias = (n: number) => (n < 1 ? 'hoy' : `${numero(n, 0)} d`);

  type Averia = Awaited<typeof panel>['abiertas'][number];
  const columnas = new ListaColumnas<Averia>('correctivo', {
    averia: { nombre: 'Avería', valor: (o) => o.titulo, etiquetas: (o) => `${o.activo_codigo} ${o.activo_nombre}` },
    prioridad: {
      nombre: 'Prioridad',
      valor: (o) => o.prioridad,
      etiquetas: (o) => PRIORIDAD[o.prioridad] ?? String(o.prioridad),
      porValor: true,
      sentidos: ['La más urgente primero', 'La menos urgente primero'],
    },
    modalidad: { nombre: 'Modalidad', valor: (o) => MODALIDADES[o.modalidad] ?? o.modalidad },
    abierta: { nombre: 'Abierta', tipo: 'numero', unidad: 'días', valor: (o) => Math.floor(o.dias_abierta) },
    asignado: { nombre: 'Asignada a', valor: (o) => o.asignado, etiquetas: (o) => o.asignado ?? 'Sin asignar' },
  });

  async function aprobar(id: number) {
    try {
      await api('POST', '/api/ordenes/{id}/acciones', { params: { id }, body: { accion: 'aprobar' } });
      avisos.hecho(
        'Aviso aprobado',
        () => api('POST', '/api/ordenes/{id}/deshacer', { params: { id } }),
        () => version++,
      );
      version++;
    } catch (e) {
      avisos.error(e instanceof Error ? e.message : 'No se ha podido');
    }
  }
</script>

{#if aviso.abierta}
  {#await activos then lista}
    <NuevaOrden
      {planifica}
      seccion="Avisos de avería"
      activos={lista}
      alCancelar={() => aviso.cerrar()}
      alCrear={() => {
        aviso.cerrar();
        version++;
      }}
    />
  {/await}
{:else}
  <div class="cabecera">
    <h1>Avisos de avería</h1>
    <div class="herramientas">
      <input type="search" placeholder="Buscar" aria-label="Buscar avería" bind:value={buscar} />
      {#if planifica && !trayendo}
        <button class="btn" type="button" onclick={() => (trayendo = true)}>Traer de una hoja</button>
      {/if}
      {#if planifica}<a class="btn" href={resolve('/correctivo/plazos')}>Plazos</a>{/if}
      {#if sesion.puede('ordenes.avisar')}
        <button class="btn primario" type="button" onclick={() => aviso.abrir()}>
          <Icono nombre="plus" tamano={15} />Avisar de una avería
        </button>
      {/if}
    </div>
  </div>

  {#if trayendo}
    <TraerAvisos
      alCancelar={() => (trayendo = false)}
      alGuardar={() => {
        trayendo = false;
        version++;
      }}
    />
  {/if}

  <Cargando promesa={panel}>
    {#snippet children(p)}
      {@const maquinas = [...new Set(p.abiertas.map((o) => o.activo_codigo))].sort()}
      {@const texto = buscar.trim().toLowerCase()}
      {@const coinciden = p.abiertas.filter(
        (o) => (!activo || o.activo_codigo === activo) && (!texto || o.titulo.toLowerCase().includes(texto)),
      )}
      {@const abiertas = columnas
        .filtrar(coinciden)
        .map((o) => ({ ...o, estado: o.estado as Estado, fecha_programada: null }))}
      {@const inmediatas = p.abiertas.filter((o) => o.modalidad === 'inmediato').length}
      {@const paradas = new Set(p.abiertas.filter((o) => o.activo_estado === 'parada').map((o) => o.activo_id)).size}

      <div class="herramientas segunda">
        <select bind:value={activo} aria-label="Máquina">
          <option value="">Todas las máquinas</option>
          {#each maquinas as m (m)}<option value={m}>{m}</option>{/each}
        </select>
        <FiltrosColumnas lista={columnas} filas={coinciden} enFila />
      </div>
      <p class="resumen">
        <span class:alerta={p.abiertas.length > 0}><b>{p.abiertas.length}</b> abiertas</span>
        <span class:alerta={inmediatas > 0}><b>{inmediatas}</b> de correctivo inmediato</span>
        <span><b>{p.por_estado['aviso'] ?? 0}</b> avisos sin aprobar</span>
        <span class:alerta={paradas > 0}><b>{paradas}</b> {paradas === 1 ? 'máquina parada' : 'máquinas paradas'}</span>
      </p>

      {#each porEstado(abiertas, 'urgencia') as g (g.estado)}
        {@const nombre = g.estado === 'aviso' ? 'Aviso sin aprobar' : ESTADOS[g.estado]}
        <Grupo
          {nombre}
          n={g.ordenes.length}
          plegado={plegados.plegado(g.estado)}
          alternar={() => plegados.alternar(g.estado)}
        >
          {#snippet cabeza()}<span class="chapa {g.estado === 'aviso' ? 'alerta' : tonoEstado(g.estado)}">
              {nombre}
            </span>{/snippet}
          <div class="tabla-ancha">
            <table class="fija">
              <colgroup>
                <col /><col style:width="120px" /><col style:width="125px" /><col style:width="105px" /><col
                  style:width={g.estado === 'aviso' && planifica ? '220px' : '200px'}
                />
              </colgroup>
              <thead>
                <tr>
                  <th aria-sort={columnas.sentido('averia')}>
                    <CabeceraColumna lista={columnas} columna="averia" />
                  </th><th aria-sort={columnas.sentido('prioridad')}>
                    <CabeceraColumna lista={columnas} columna="prioridad" />
                  </th><th aria-sort={columnas.sentido('modalidad')}>
                    <CabeceraColumna lista={columnas} columna="modalidad" />
                  </th><th aria-sort={columnas.sentido('abierta')}>
                    <CabeceraColumna lista={columnas} columna="abierta" />
                  </th><th aria-sort={columnas.sentido('asignado')}>
                    <CabeceraColumna lista={columnas} columna="asignado" />
                  </th>
                </tr>
              </thead>
              <tbody>
                {#each columnas.ordenar(g.ordenes) as o (o.id)}
                  <tr>
                    <td class="averia">
                      <a href={resolve('/ordenes/[id]', { id: String(o.id) })}>
                        <span class="numero">{o.id}</span>
                        {o.titulo}
                      </a>
                      {#if o.activo_estado === 'parada'}<span class="chapa alerta sin-punto parada">
                          <Icono nombre="octagon-x" tamano={13} />Máquina parada
                        </span>{/if}
                      {#if o.sigue_mal}<span class="chapa alerta sin-punto">Dicen que sigue mal</span>{/if}
                      {#if o.riesgo}<span class="chapa alerta sin-punto">Peligro</span>{/if}
                      {#if pasado(o.vence)}<span class="chapa alerta sin-punto">Fuera de plazo</span>{/if}
                      <span class="sub">
                        <a class="maquina" href={resolve('/activos/[id]', { id: String(o.activo_id) })}>
                          {o.activo_codigo}
                        </a>
                        · {o.activo_nombre}{o.criticidad === 'A' ? ' · crítica' : ''}
                      </span>
                    </td>
                    <td class="prioridad p{o.prioridad}">
                      {#if o.prioridad <= 2}<Icono
                          nombre={o.prioridad === 1 ? 'averias' : 'arrow-up'}
                          tamano={15}
                        />{/if}
                      {PRIORIDAD[o.prioridad] ?? o.prioridad}
                    </td>
                    <td class="muted">{MODALIDADES[o.modalidad] ?? o.modalidad}</td>
                    <td class:tarde={o.dias_abierta >= 7}>{dias(o.dias_abierta)}</td>
                    <td>
                      {#if g.estado === 'aviso' && planifica}
                        <span class="fila botones">
                          <button class="btn primario peq" type="button" onclick={() => aprobar(o.id)}>
                            <Icono nombre="check" tamano={14} />Aprobar
                          </button>
                          <a class="btn peq" href={resolve('/ordenes/[id]', { id: String(o.id) })}>Revisar</a>
                        </span>
                      {:else if o.asignado}
                        <span class="persona" {...conFicha(o.asignado_id, o.asignado)}>
                          <Avatar nombre={o.asignado} />{o.asignado}
                        </span>
                      {:else}<span class="muted">Sin asignar</span>{/if}
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        </Grupo>
      {:else}
        <p class="muted vacio">
          No hay averías abiertas{buscar || activo || columnas.filtradas.length ? ' que coincidan' : ''}.
        </p>
      {/each}

      {#if p.pasados.length}
        <Grupo
          nombre="Pasados a otra área, sin recoger"
          n={p.pasados.length}
          plegado={plegados.plegado('pasados')}
          alternar={() => plegados.alternar('pasados')}
        >
          {#snippet cabeza()}<Icono nombre="arrow-right" tamano={16} /><span class="grupo-nombre">
              Pasados a otra área, sin recoger
            </span>{/snippet}
          <ul>
            {#each p.pasados as x (x.id)}
              <li>
                <a href={resolve('/ordenes/[id]', { id: String(x.id) })}>{x.activo_codigo} · {x.titulo}</a>. {x.area}, {x.persona ??
                  'sin nadie'}, desde el {fecha(x.creado)}
              </li>
            {/each}
          </ul>
        </Grupo>
      {/if}

      <Grupo
        nombre="Averías que se repiten"
        n={p.repetitivas.length}
        plegado={plegados.plegado('repetitivas')}
        alternar={() => plegados.alternar('repetitivas')}
      >
        {#snippet cabeza()}<Icono nombre="refresh-cw" tamano={16} /><span class="grupo-nombre">
            Averías que se repiten
          </span>{/snippet}
        <p class="muted nota">
          Dos o más averías del mismo elemento en la misma máquina con menos de 90 días entre ellas.
        </p>
        <table>
          <thead><tr><th>Máquina</th><th>Elemento</th><th class="num">Averías</th><th>Última</th><th></th></tr></thead>
          <tbody>
            {#each p.repetitivas as r (`${r.activo_id}-${r.elemento_id}`)}
              <tr>
                <td><a href={resolve('/activos/[id]', { id: String(r.activo_id) })}>{r.activo_codigo}</a></td>
                <td>{r.elemento}</td>
                <td class="num">{r.averias}</td>
                <td>{fecha(r.ultima)}</td>
                <td>
                  <a href="{resolve('/averias')}?activo_id={r.activo_id}&elemento_id={r.elemento_id}">Ver historial</a>
                </td>
              </tr>
            {:else}
              <tr><td colspan="5" class="muted">Ninguna avería se repite.</td></tr>
            {/each}
          </tbody>
        </table>
      </Grupo>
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
  .averia {
    white-space: normal;
  }
  .averia > a {
    color: var(--text);
    font-weight: 550;
  }
  .numero {
    color: var(--muted);
    font-weight: 450;
  }
  .maquina {
    font-weight: 450;
    text-decoration: underline;
  }
  .parada {
    margin-left: 6px;
    gap: 4px;
  }
  .prioridad {
    white-space: nowrap;
  }
  .prioridad :global(svg) {
    vertical-align: -2px;
  }
  .p1 {
    color: var(--danger);
    font-weight: 550;
  }
  .p2 {
    color: var(--warn);
    font-weight: 550;
  }
  .tarde {
    color: var(--danger);
    font-weight: 600;
  }
  .persona {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  .botones {
    gap: 6px;
    flex-wrap: nowrap;
  }
  .grupo-nombre {
    font-weight: 600;
    font-size: 14.5px;
  }
  .nota {
    font-size: 13px;
    margin: 0 0 8px;
  }
  @media (max-width: 720px) {
    .fija {
      table-layout: auto;
    }
  }
</style>
