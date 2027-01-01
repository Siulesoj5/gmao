<script lang="ts">
  import MarcasQueLleva from '#lib/features/proveedores/MarcasQueLleva.svelte';
  import CoberturasDe from '#lib/features/coberturas/CoberturasDe.svelte';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import { diaMes } from '#lib/features/almacen/vistas.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { ESTADOS, tonoEstado } from '#lib/features/ordenes/etiquetas.ts';
  import { ESTADOS_PEDIDO, tonoPedido, TIPOS_PROVEEDOR } from '#lib/features/proveedores/etiquetas.ts';
  import {
    ICONO_TIPO,
    maquinasAtendidas,
    muchasIncidencias,
    tonoATiempo,
  } from '#lib/features/proveedores/evaluacion.ts';
  import FormProveedor from '#lib/features/proveedores/FormProveedor.svelte';
  import Alcance from '#lib/features/proveedores/Alcance.svelte';
  import Papeles from '#lib/features/proveedores/Papeles.svelte';
  import Incumplimientos from '#lib/features/proveedores/Incumplimientos.svelte';
  import Valoraciones from '#lib/features/proveedores/Valoraciones.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { euros, fecha, fechaLocal, numero, sumarDias } from '#lib/ui/formato.ts';

  /**
   * Ficha de un proveedor, que se lee como un documento: su evaluación (entregas a tiempo, plazo real frente al
   * pactado, incidencias, lo que se le ha pagado y las reincidencias de sus trabajos), sus trabajos en las órdenes y
   * sus pedidos a la izquierda; sus datos y las máquinas que atiende a la derecha.
   */
  const sesion = leerSesion();
  const id = $derived(Number(page.params.id));
  let version = $state(0);
  const proveedor = $derived.by(() => {
    void version;
    return api('GET', '/api/proveedores/{id}', { params: { id } });
  });
  const pedidos = $derived(
    sesion.puede('almacen.ver') ? api('GET', '/api/almacen/pedidos', { query: { proveedor_id: id } }) : null,
  );
  // Sus trabajos del último año: las órdenes abiertas o terminadas desde entonces que lleva este proveedor.
  const trabajos = $derived(
    sesion.puede('ordenes.ver_todas')
      ? api('GET', '/api/ordenes', { query: { desde: sumarDias(fechaLocal(), -365) } }).then((l) =>
          l.filter((o) => o.proveedor_id === id && o.estado !== 'cancelada'),
        )
      : null,
  );
  let editando = $state(false);
  const pct = (v: number | null) => (v === null ? '—' : `${numero(v, 0)} %`);
</script>

<Cargando promesa={proveedor}>
  {#snippet children(p)}
    {@const e = p.estadisticas}
    <nav class="migas" aria-label="Dónde estás">
      <a href={resolve('/proveedores')}><Icono nombre="externos" tamano={15} />Servicios externos</a>
      <Icono nombre="chevron-right" tamano={14} />
      <span>{TIPOS_PROVEEDOR[p.tipo]}</span>
    </nav>

    {#if editando}
      <FormProveedor
        proveedor={p}
        alGuardar={() => {
          editando = false;
          version++;
        }}
        alCancelar={() => (editando = false)}
      />
    {:else}
      <div class="documento">
        <article>
          {#if p.juntado_en}
            <p class="aviso" role="status">
              Estaba repetido: ahora es
              <a href={resolve('/proveedores/[id]', { id: String(p.juntado_en.id) })}>{p.juntado_en.nombre}</a>. Aquí
              solo queda lo que pasó antes.
            </p>
          {/if}
          <div class="doc-titulo">
            <h1>{p.nombre}</h1>
            <span class="fila">
              {#if sesion.puede('ordenes.planificar') && !p.juntado_en}
                <a class="btn" href="{resolve('/ordenes')}?nueva=1">
                  <Icono nombre="briefcase" tamano={15} />Pedir un trabajo
                </a>
              {/if}
              {#if sesion.puede('catalogos.gestionar')}
                <button class="btn" type="button" onclick={() => (editando = true)}>
                  <Icono nombre="pencil" tamano={15} />Editar
                </button>
              {/if}
            </span>
          </div>
          <p class="fila chapas">
            {#if !p.activo}<span class="chapa gris">De baja</span>{/if}
            {#if !p.homologado}<span class="chapa aviso">Sin homologar</span>
            {:else if !p.homologacion_vigente}<span class="chapa alerta">Homologación caducada</span>
            {:else}<span class="chapa bien">Homologado</span>{/if}
            {#if p.homologado && p.homologado_hasta}
              <span class="muted">hasta el {fecha(p.homologado_hasta)}</span>
            {/if}
            {#if p.alcance_homologacion}<span class="muted">· {p.alcance_homologacion}</span>{/if}
          </p>

          <div class="cifras">
            <div>
              <span class="grande {tonoATiempo(e.a_tiempo_pct)}">{pct(e.a_tiempo_pct)}</span>
              entregas a tiempo
            </div>
            <div>
              <span class="grande">{e.plazo_medio_dias === null ? '—' : `${numero(e.plazo_medio_dias, 1)} d`}</span>
              plazo real{p.plazo_entrega_dias !== null ? ` · pactado ${p.plazo_entrega_dias}` : ''}
            </div>
            <div>
              <span class="grande" class:alerta={muchasIncidencias(e.incidencias_pct)}>{pct(e.incidencias_pct)}</span>
              con incidencias
            </div>
            <div>
              <span class="grande">{euros(e.importe + e.coste_intervenciones)}</span>
              pagado en pedidos y trabajos
            </div>
            {#if e.compromisos_cumplidos_pct !== null}
              <div>
                <span class="grande">{pct(e.compromisos_cumplidos_pct)}</span>
                llega y resuelve en el plazo del contrato
              </div>
            {/if}
            <div>
              <span class="grande" class:alerta={e.reincidencias_30_dias > 0}>{e.reincidencias_30_dias}</span>
              {e.reincidencias_30_dias === 1 ? 'reincidencia' : 'reincidencias'} en 30 días
            </div>
          </div>

          {#if trabajos}
            {#await trabajos then lista}
              {#if lista.length || p.tipo === 'servicio_tecnico' || p.tipo === 'subcontrata'}
                <h2 class="doc-seccion">
                  <Icono nombre="briefcase" tamano={17} />Trabajos en órdenes
                  <span class="n">
                    {lista.length} en 12 meses · {numero(
                      lista.reduce((s, o) => s + (o.horas_parada ?? 0), 0),
                      1,
                    )} h de parada
                  </span>
                </h2>
                {#if lista.length}
                  <table class="lineas">
                    <tbody>
                      {#each lista as o (o.id)}
                        <tr>
                          <td class="muted numero">{o.id}</td>
                          <td class="titulo">
                            <a href={resolve('/ordenes/[id]', { id: String(o.id) })}>{o.activo_codigo} · {o.titulo}</a>
                          </td>
                          <td><span class="chapa {tonoEstado(o.estado)}">{ESTADOS[o.estado]}</span></td>
                          <td class="num muted">{o.horas_parada ? `${numero(o.horas_parada, 1)} h` : '—'}</td>
                          <td class="num">{o.coste_externo ? euros(o.coste_externo) : '—'}</td>
                        </tr>
                      {/each}
                    </tbody>
                  </table>
                {:else}
                  <p class="muted">Ningún trabajo en el último año.</p>
                {/if}
              {/if}
            {/await}
          {/if}

          {#if pedidos}
            {#await pedidos then lista}
              {#if lista.length || (p.tipo !== 'servicio_tecnico' && p.tipo !== 'subcontrata')}
                <h2 class="doc-seccion">
                  <Icono nombre="shopping-cart" tamano={17} />Pedidos <span class="n">{lista.length}</span>
                </h2>
                {#if lista.length}
                  <table class="lineas">
                    <tbody>
                      {#each lista as x (x.id)}
                        <tr>
                          <td class="numero">
                            <a href={resolve('/almacen/pedidos/[id]', { id: String(x.id) })}>Pedido {x.id}</a>
                          </td>
                          <td class="titulo">
                            {x.resumen || x.referencia || '—'}
                            {#if x.fecha_recepcion}<span class="muted"> · llegó el {diaMes(x.fecha_recepcion)}</span>
                            {:else if x.fecha_prevista}<span class="muted">
                                · llega el {diaMes(x.fecha_prevista)}
                              </span>{/if}
                          </td>
                          <td><span class="chapa {tonoPedido(x.estado)}">{ESTADOS_PEDIDO[x.estado]}</span></td>
                          <td class="num">{euros(x.importe)}</td>
                        </tr>
                      {/each}
                    </tbody>
                  </table>
                {:else}
                  <p class="muted">Ningún pedido todavía.</p>
                {/if}
              {/if}
            {/await}
          {/if}
          <MarcasQueLleva proveedor={p.id} />
          <Alcance proveedor={p.id} />
          <Papeles proveedor={p.id} />
          <Incumplimientos proveedor={p.id} />
          <Valoraciones proveedor={p.id} />
          <CoberturasDe proveedor={p.id} />
          {#if p.notas}<p class="muted">{p.notas}</p>{/if}
          {#each p.juntados as j (j.id)}
            <p class="muted">
              Sus cifras cuentan también las de
              <a href={resolve('/proveedores/[id]', { id: String(j.id) })}>{j.nombre}</a>, que estaba repetido.
              {j.quien ?? 'Alguien'} los juntó el {fecha(j.creado)}: {j.motivo}
            </p>
          {/each}
          {#if sesion.puede('catalogos.gestionar') && p.activo}
            <p><a href="{resolve('/proveedores/repetidos')}?queda={p.id}">Está repetido: juntarlo con otro</a></p>
          {/if}
          <p class="muted nota">
            Reincidencia: el mismo elemento de la misma máquina vuelve a averiarse en los 30 días siguientes a su
            trabajo. Plazo real y entregas a tiempo salen de los pedidos recibidos. Sirven para evaluar al proveedor
            (ISO 9001:2015, apartado 8.4.1).
          </p>
        </article>

        <aside>
          <dl class="propiedades">
            <div>
              <dt><Icono nombre="hash" tamano={15} />Código</dt>
              <dd>{p.codigo}</dd>
            </div>
            <div>
              <dt><Icono nombre={ICONO_TIPO[p.tipo] ?? 'boxes'} tamano={15} />Tipo</dt>
              <dd>{TIPOS_PROVEEDOR[p.tipo]}</dd>
            </div>
            <div>
              <dt><Icono nombre="file-text" tamano={15} />NIF</dt>
              <dd>{p.nif || '—'}</dd>
            </div>
            <div>
              <dt><Icono nombre="user" tamano={15} />Contacto</dt>
              <dd>{p.contacto || '—'}</dd>
            </div>
            <div>
              <dt><Icono nombre="phone" tamano={15} />Teléfono</dt>
              <dd>{p.telefono || '—'}</dd>
            </div>
            <div>
              <dt><Icono nombre="mail" tamano={15} />Correo</dt>
              <dd>
                {#if p.email}<a href="mailto:{p.email}">{p.email}</a>{:else}—{/if}
              </dd>
            </div>
            <div>
              <dt><Icono nombre="network" tamano={15} />Web</dt>
              <dd>
                {#if p.web}
                  <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- es una dirección de fuera del programa -->
                  <a href={p.web} target="_blank" rel="noopener noreferrer">{p.web}</a>
                {:else}—{/if}
              </dd>
            </div>
            <div>
              <dt><Icono nombre="map-pin" tamano={15} />Dirección</dt>
              <dd>{p.direccion || '—'}</dd>
            </div>
            <div>
              <dt><Icono nombre="clock" tamano={15} />Plazo pactado</dt>
              <dd>{p.plazo_entrega_dias === null ? '—' : `${p.plazo_entrega_dias} días`}</dd>
            </div>
            <div>
              <dt><Icono nombre="repuestos" tamano={15} />Repuestos</dt>
              <dd>
                {p.repuestos}
                {p.repuestos === 1 ? 'artículo' : 'artículos'}{e.consumo_repuestos_12_meses
                  ? ` · ${euros(e.consumo_repuestos_12_meses)} usados en 12 meses`
                  : ''}
              </dd>
            </div>
          </dl>

          {#if trabajos}
            {#await trabajos then lista}
              {@const maquinas = maquinasAtendidas(lista)}
              {#if maquinas.length}
                <h2 class="doc-seccion">
                  <Icono nombre="activos" tamano={17} />Máquinas que atiende <span class="n">{maquinas.length}</span>
                </h2>
                <ul class="propiedades lista">
                  {#each maquinas as m (m.activo_id)}
                    <li>
                      <a href={resolve('/activos/[id]', { id: String(m.activo_id) })}>{m.codigo} · {m.nombre}</a>
                      <span class="sub">{m.trabajos} {m.trabajos === 1 ? 'trabajo' : 'trabajos'} en 12 meses</span>
                    </li>
                  {/each}
                </ul>
              {/if}
            {/await}
          {/if}
        </aside>
      </div>
    {/if}
  {/snippet}
</Cargando>

<style>
  .chapas {
    gap: 8px;
    margin: 6px 0 4px;
  }
  .cifras {
    margin-top: 12px;
  }
  .cifras .grande {
    font-size: 26px;
  }
  .cifras .alerta {
    color: var(--danger);
  }
  .cifras .aviso {
    color: var(--warn);
  }
  .nota {
    font-size: 12.5px;
  }
  .lineas {
    border: 0;
    background: transparent;
  }
  .lineas td {
    padding-left: 2px;
  }
  .numero {
    width: 90px;
    white-space: nowrap;
  }
  .titulo {
    white-space: normal;
  }
  .titulo a {
    color: var(--text);
    font-weight: 450;
  }
  .lineas .num {
    white-space: nowrap;
  }
  .lista {
    list-style: none;
    padding: 4px 18px;
  }
  .lista li {
    padding: 10px 0;
    border-bottom: 1px solid var(--border);
  }
  .lista li:last-child {
    border-bottom: 0;
  }
  .lista a {
    color: var(--text);
  }
  .sub {
    display: block;
    color: var(--muted);
    font-size: 13px;
  }
</style>
