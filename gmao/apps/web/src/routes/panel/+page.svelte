<script lang="ts">
  import { menuContextual } from '#lib/ui/clic-derecho.ts';
  import type { EntradaMenu } from '#lib/ui/menu.svelte.ts';
  import { menuFicha } from '#lib/ui/menu-ficha.ts';
  import { resolve } from '$app/paths';
  import { api, mensajeDeError } from '#lib/api/client.ts';
  import PestanasPanel from '#lib/features/inicio/PestanasPanel.svelte';
  import { fechaLarga, haceCuanto } from '#lib/features/inicio/resumen.ts';
  import { diasAtraso, tramosAbiertas, urgentesYAtrasadas } from '#lib/features/inicio/taller.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { ESTADOS } from '#lib/features/ordenes/etiquetas.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fecha, fechaLocal, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { conFicha } from '#lib/features/usuarios/ficha-breve.svelte.ts';

  /**
   * Panel de control del taller, en dos columnas: lo que pide atención hoy en la organización en la que se trabaja. A
   * la izquierda, las órdenes abiertas por estado, las urgentes y atrasadas y los gastos por aprobar; a la derecha, el
   * almacén, lo que caduca, el coste del mes y lo demás. Cada bloque sale solo si su módulo está activado y la persona
   * puede verlo.
   */
  const sesion = leerSesion();
  let version = $state(0);
  const panel = $derived.by(() => {
    void version;
    return api('GET', '/api/panel');
  });
  const ordenes = sesion.puede('ordenes.ver_todas')
    ? api('GET', '/api/ordenes', { query: { estado: 'abiertas' } }).catch(() => [])
    : Promise.resolve([]);
  const datos = $derived(Promise.all([panel, ordenes]));
  const hoy = fechaLocal();
  const TIPO_CADUCIDAD = {
    habilitacion: 'habilitación',
    homologacion: 'homologación',
    calibracion: 'calibración',
    instrumento: 'calibración',
  };
  const TONO_ESTADO: Record<string, string> = {
    aviso: 'aviso',
    pendiente: 'gris',
    asignada: '',
    en_curso: 'violeta',
    en_espera: 'alerta',
  };
  const apruebaGastos = sesion.puede('compras.aprobar');

  async function aprobar(id: number) {
    try {
      const r = await api('POST', '/api/ordenes/{id}/aprobar-gasto', { params: { id } });
      avisos.ok(r.aprobado ? 'Gasto aprobado' : `Aprobado por ti: falta${r.faltan === 1 ? '' : 'n'} ${r.faltan} más`);
      version++;
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }
  /** El gasto que se está rechazando (se pide el motivo en la misma fila) y ese motivo. */
  let rechazando = $state<number | null>(null);
  let motivo = $state('');
  async function rechazar(e: SubmitEvent, id: number) {
    e.preventDefault();
    try {
      await api('POST', '/api/ordenes/{id}/rechazar-gasto', { params: { id }, body: { motivo } });
      avisos.ok('Gasto rechazado: queda en el historial de la orden');
      rechazando = null;
      motivo = '';
      version++;
    } catch (err) {
      avisos.error(mensajeDeError(err));
    }
  }
  const fichaOrden = (id: number) => resolve('/ordenes/[id]', { id: String(id) });
  /** El clic derecho de un gasto por aprobar: abrir su orden, aprobarlo o rechazarlo (pide el motivo en la fila). */
  const menuGasto = (g: { orden_id: number; titulo: string }): EntradaMenu[] =>
    menuFicha(
      `Orden ${g.orden_id}`,
      fichaOrden(g.orden_id),
      apruebaGastos
        ? [
            { texto: 'Aprobar el gasto', icono: 'check', hacer: () => aprobar(g.orden_id) },
            {
              texto: 'Rechazar el gasto…',
              icono: 'x',
              peligro: true,
              hacer: () => {
                rechazando = g.orden_id;
                motivo = '';
              },
            },
          ]
        : [],
    );
  const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
</script>

<Cargando promesa={datos}>
  {#snippet children(d)}
    {@const p = d[0]}
    {@const lista = d[1]}
    {@const importe = (n: number) =>
      `${n.toLocaleString('es-ES', { maximumFractionDigits: 0, useGrouping: 'always' })} ${p.moneda.simbolo}`}
    {@const tramos = tramosAbiertas(lista)}
    {@const atencion = urgentesYAtrasadas(lista, hoy)}
    <PestanasPanel actual="taller" />

    <h1 class="titulo-pagina">Taller · {p.organizacion}</h1>
    <p class="muted entradilla">
      {fechaLarga()} · {plural(p.maquinas_paradas, 'máquina parada', 'máquinas paradas')}
      {#if p.gastos_por_aprobar.length}
        y {plural(p.gastos_por_aprobar.length, 'gasto por aprobar', 'gastos por aprobar')}{/if}
    </p>

    <div class="columnas">
      <div class="izquierda">
        <div class="cabeza">
          <h2><Icono nombre="ordenes" tamano={17} />Órdenes abiertas <span class="n">{p.ordenes.abiertas}</span></h2>
          <a class="enlace" href={resolve('/ordenes')}>Ver órdenes</a>
        </div>
        {#if lista.length}
          <div class="barra" role="img" aria-label="Órdenes abiertas por estado">
            {#each tramos.filter((t) => t.n) as t (t.estado)}
              <span style:width="{t.ancho}%" style:background={t.color} title="{t.nombre}: {t.n}"></span>
            {/each}
          </div>
          <ul class="leyenda">
            {#each tramos as t (t.estado)}
              <li><span class="punto" style:background={t.color}></span>{t.nombre} <b>{t.n}</b></li>
            {/each}
          </ul>
        {/if}
        <p class="cuentas">
          <span class:rojo={p.ordenes.urgentes > 0}><b>{p.ordenes.urgentes}</b> urgentes</span>
          <span class:rojo={p.ordenes.atrasadas > 0}><b>{p.ordenes.atrasadas}</b> atrasadas</span>
          <span><b>{p.ordenes.preventivas_atrasadas}</b> preventivas atrasadas</span>
          <span><b>{numero(p.ordenes.horas_pendientes, 1)} h</b> de trabajo pendiente</span>
        </p>
        <p class="muted pequeno">
          {p.ordenes.por_tipo.correctiva} correctivas, {p.ordenes.por_tipo.preventiva} preventivas y
          {p.ordenes.por_tipo.mejora} de mejora · {p.ordenes.por_ejecucion.interna} internas,
          {p.ordenes.por_ejecucion.externa} externas y {p.ordenes.por_ejecucion.mixta} mixtas
        </p>

        {#if atencion.length}
          <h2 class="seccion">
            <Icono nombre="circle-alert" tamano={17} />Urgentes y atrasadas <span class="n">{atencion.length}</span>
          </h2>
          <ul class="filas">
            {#each atencion.slice(0, 8) as o (o.id)}
              {@const atraso = diasAtraso(o.fecha_programada, hoy)}
              <li use:menuContextual={() => menuFicha(`Orden ${o.id}`, fichaOrden(o.id))}>
                <span class="codigo">{o.activo_codigo}</span>
                <a class="que" href={resolve('/ordenes/[id]', { id: String(o.id) })}>
                  {o.titulo}
                  {#if o.maquina_parada}<span class="chapa alerta">Máquina parada</span>{/if}
                </a>
                {#if atraso > 0}
                  <span class="chapa aviso">Atrasada {plural(atraso, 'día', 'días')}</span>
                {:else}
                  <span class="chapa {TONO_ESTADO[o.estado] ?? 'gris'}">
                    {o.estado === 'pendiente' ? 'Sin asignar' : ESTADOS[o.estado]}
                  </span>
                {/if}
                <span class="muted cuando">{o.tipo === 'preventiva' ? 'preventiva' : haceCuanto(o.creada)}</span>
              </li>
            {/each}
          </ul>
          {#if atencion.length > 8}
            <p class="mas"><a href={resolve('/ordenes')}>Ver las {atencion.length}</a></p>
          {/if}
        {/if}

        {#if p.gastos_por_aprobar.length}
          <h2 class="seccion">
            <Icono nombre="costes" tamano={17} />Gastos de proveedores por aprobar
            <span class="n">{p.gastos_por_aprobar.length}</span>
          </h2>
          <ul class="filas">
            {#each p.gastos_por_aprobar as g (g.orden_id)}
              <li class="gasto" use:menuContextual={() => menuGasto(g)}>
                <span class="codigo">{g.activo_codigo}</span>
                <a class="que" href={resolve('/ordenes/[id]', { id: String(g.orden_id) })}>{g.titulo}</a>
                <b class="importe">{importe(g.importe)}</b>
                <span class="botones">
                  {#if apruebaGastos}
                    <button class="btn primario" type="button" onclick={() => aprobar(g.orden_id)}>Aprobar</button>
                    <button
                      class="btn"
                      type="button"
                      aria-expanded={rechazando === g.orden_id}
                      onclick={() => {
                        rechazando = rechazando === g.orden_id ? null : g.orden_id;
                        motivo = '';
                      }}
                    >
                      Rechazar
                    </button>
                  {:else}
                    <a class="btn" href={resolve('/ordenes/[id]', { id: String(g.orden_id) })}>Ver</a>
                  {/if}
                </span>
                {#if rechazando === g.orden_id}
                  <form class="rechazo" onsubmit={(e) => rechazar(e, g.orden_id)}>
                    <input
                      aria-label="Motivo del rechazo"
                      placeholder="Por qué se rechaza (queda en el historial de la orden)"
                      required
                      minlength="3"
                      maxlength="300"
                      bind:value={motivo}
                    />
                    <button class="btn peligro" disabled={motivo.trim().length < 3}>Rechazar el gasto</button>
                    <button class="btn sutil" type="button" onclick={() => (rechazando = null)}>Cancelar</button>
                  </form>
                {/if}
              </li>
            {/each}
          </ul>
        {/if}
      </div>

      <aside class="derecha">
        {#if p.stock}
          <section>
            <div class="cabeza">
              <h2><Icono nombre="repuestos" tamano={17} />Almacén</h2>
              <a class="enlace muted" href={resolve('/almacen')}>ver almacén</a>
            </div>
            <p class="cuentas">
              <span class:rojo={p.stock.critico > 0}><b>{p.stock.critico}</b> crítico</span>
              <span class:ambar={p.stock.seguridad > 0}><b>{p.stock.seguridad}</b> seguridad</span>
              <span><b>{p.stock.a_pedir}</b> a pedir</span>
            </p>
            {#if p.stock.articulos.length}
              <ul class="lineas">
                {#each p.stock.articulos as a (a.id)}
                  <li>
                    <a href={resolve('/almacen/[id]', { id: String(a.id) })}>
                      <span class="codigo">{a.codigo}</span>
                      {a.descripcion}
                    </a>
                    <span class:rojo={a.nivel === 'critico'} class:ambar={a.nivel !== 'critico'}>
                      quedan {numero(a.disponible)}
                    </span>
                  </li>
                {/each}
              </ul>
            {/if}
          </section>
        {/if}

        {#if p.caducidades.length}
          <section>
            <div class="cabeza">
              <h2><Icono nombre="calendar-check" tamano={17} />Lo que caduca</h2>
              <span class="muted pequeno">30 días</span>
            </div>
            <ul class="lineas">
              {#each p.caducidades as c, i (i)}
                <li>
                  <span {...c.tipo === 'habilitacion' ? conFicha(c.id, c.nombre.split(': ')[0]) : {}}>
                    {c.nombre} · {TIPO_CADUCIDAD[c.tipo]}
                  </span>
                  <span class:rojo={c.estado === 'caducada'} class:ambar={c.estado !== 'caducada'}>
                    {c.estado === 'caducada' ? 'caducada' : fecha(c.fecha)}
                  </span>
                </li>
              {/each}
            </ul>
          </section>
        {/if}

        {#if p.coste_mes}
          <section>
            <div class="cabeza">
              <h2><Icono nombre="costes" tamano={17} />Coste del mes</h2>
              <a class="enlace muted" href={resolve('/costes')}>ver costes</a>
            </div>
            <p class="grande">{importe(p.coste_mes.total)}</p>
            <p class="muted pequeno">de proveedores, {importe(p.coste_mes.externo)}</p>
          </section>
        {/if}

        {#if p.sugerencias_nuevas !== null || p.soporte_pendiente}
          <section>
            <div class="cabeza"><h2><Icono nombre="inbox" tamano={17} />Además</h2></div>
            <ul class="lineas">
              {#if p.sugerencias_nuevas !== null}
                <li>
                  <a href={resolve('/sugerencias')}>Sugerencias nuevas en el buzón</a><b>{p.sugerencias_nuevas}</b>
                </li>
              {/if}
              {#if p.soporte_pendiente}
                <li>
                  <a href={resolve('/administracion')}>Accesos del soporte por autorizar</a><b>{p.soporte_pendiente}</b>
                </li>
              {/if}
            </ul>
          </section>
        {/if}
      </aside>
    </div>
  {/snippet}
</Cargando>

<style>
  .titulo-pagina {
    margin: 0;
  }
  .entradilla {
    margin: 4px 0 22px;
  }
  .entradilla::first-letter {
    text-transform: uppercase;
  }
  .columnas {
    display: grid;
    grid-template-columns: minmax(0, 1.9fr) minmax(280px, 1fr);
    gap: 32px 48px;
    align-items: start;
  }
  .cabeza {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 12px;
    margin: 0 0 10px;
  }
  h2 {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 16px;
    margin: 0;
  }
  h2 :global(svg) {
    color: var(--muted);
  }
  h2 .n {
    color: var(--muted);
    font-weight: 450;
    font-size: 14px;
  }
  .seccion {
    margin: 28px 0 8px;
  }
  .enlace {
    font-size: 14px;
    text-decoration: none;
  }
  .barra {
    display: flex;
    height: 10px;
    border-radius: 5px;
    overflow: hidden;
    gap: 2px;
    background: var(--panel-2);
  }
  .leyenda {
    list-style: none;
    padding: 0;
    margin: 10px 0 0;
    display: flex;
    flex-wrap: wrap;
    gap: 6px 20px;
    font-size: 14px;
  }
  .leyenda li {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .punto {
    width: 9px;
    height: 9px;
    border-radius: 2px;
  }
  .cuentas {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 22px;
    margin: 14px 0 4px;
  }
  .cuentas b {
    font-weight: 650;
  }
  .rojo {
    color: var(--danger);
  }
  .ambar {
    color: var(--warn);
  }
  .pequeno {
    font-size: 13px;
  }
  .filas,
  .lineas {
    list-style: none;
    padding: 0;
    margin: 0;
  }
  .filas li {
    display: grid;
    grid-template-columns: 90px minmax(0, 1fr) auto 120px;
    gap: 4px 14px;
    align-items: center;
    padding: 10px 0;
    border-bottom: 1px solid var(--border);
  }
  .filas li.gasto {
    grid-template-columns: 90px minmax(0, 1fr) auto auto;
  }
  .codigo {
    color: var(--muted);
    font-size: 13px;
    letter-spacing: 0.04em;
    font-variant-numeric: tabular-nums;
  }
  .que {
    color: var(--text);
    font-weight: 550;
    text-decoration: none;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 10px;
  }
  .que:hover {
    text-decoration: underline;
  }
  .cuando {
    font-size: 13px;
    text-align: right;
    white-space: nowrap;
  }
  .importe {
    font-variant-numeric: tabular-nums;
  }
  .botones {
    display: inline-flex;
    gap: 6px;
  }
  .mas {
    margin: 10px 0 0;
  }
  .rechazo {
    grid-column: 2 / -1;
    display: flex;
    gap: 8px;
    align-items: center;
  }
  .rechazo input {
    flex: 1;
  }
  .derecha {
    display: grid;
    gap: 0;
  }
  .derecha section {
    padding: 0 0 18px;
    margin: 0 0 18px;
    border-bottom: 1px solid var(--border);
  }
  .derecha section:last-child {
    border-bottom: 0;
  }
  .lineas li {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 8px 0;
    border-bottom: 1px solid var(--border);
    font-size: 14px;
  }
  .lineas li:last-child {
    border-bottom: 0;
  }
  .lineas a {
    color: var(--text);
    text-decoration: none;
  }
  .lineas a:hover {
    text-decoration: underline;
  }
  .lineas span:last-child {
    white-space: nowrap;
  }
  .grande {
    font-size: 30px;
    font-weight: 700;
    margin: 0;
    font-variant-numeric: tabular-nums;
  }
  @media (max-width: 1000px) {
    .columnas {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  @media (max-width: 600px) {
    .filas li,
    .filas li.gasto {
      grid-template-columns: minmax(0, 1fr) auto;
    }
    .codigo {
      grid-column: 1 / -1;
    }
  }
</style>
