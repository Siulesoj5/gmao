<script lang="ts">
  import ElegirLote from '#lib/features/almacen/ElegirLote.svelte';
  import Lotes from '#lib/features/almacen/Lotes.svelte';
  import LotesQueEntran from '#lib/features/almacen/LotesQueEntran.svelte';
  import { type Control, loteVacio, paraEnviar } from '#lib/features/almacen/lotes.ts';
  import { cantidadDe } from '#lib/ui/valores-campo.ts';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import { goto } from '$app/navigation';
  import Caracteristicas from '#lib/features/almacen/Caracteristicas.svelte';
  import ComoSeGuarda from '#lib/features/almacen/ComoSeGuarda.svelte';
  import Protegido from '#lib/features/almacen/Protegido.svelte';
  import Importancia from '#lib/features/almacen/Importancia.svelte';
  import NoEsSuSitio from '#lib/features/almacen/NoEsSuSitio.svelte';
  import DatosTecnicos from '#lib/features/almacen/DatosTecnicos.svelte';
  import DondeSeCompra from '#lib/features/almacen/DondeSeCompra.svelte';
  import Equivalentes from '#lib/features/almacen/Equivalentes.svelte';
  import FormRepuesto from '#lib/features/almacen/FormRepuesto.svelte';
  import OtrosCodigos from '#lib/features/almacen/OtrosCodigos.svelte';
  import Prevision from '#lib/features/almacen/Prevision.svelte';
  import GraficoExistencias from '#lib/features/almacen/GraficoExistencias.svelte';
  import NuevoPedido from '#lib/features/almacen/NuevoPedido.svelte';
  import {
    conSigno,
    diaMes,
    diasDesde,
    historiaExistencias,
    local,
    nombreCorto,
    semanasHastaAgotarse,
    TIPOS_MOV,
  } from '#lib/features/almacen/vistas.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import CampoSugerido from '#lib/ui/CampoSugerido.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros, fecha, fechaLocal, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { conFicha } from '#lib/features/usuarios/ficha-breve.svelte.ts';

  /**
   * Ficha de un repuesto, que se lee como un documento: sus cifras, cómo han ido sus existencias el último año y los
   * últimos movimientos a la izquierda; sus propiedades, dónde está y en qué máquinas va a la derecha. Desde aquí se
   * apuntan las entradas sin pedido y los recuentos, y se pide al proveedor.
   */
  const sesion = leerSesion();
  const gestiona = sesion.puede('almacen.gestionar');
  const id = $derived(Number(page.params.id));
  let version = $state(0);
  const repuesto = $derived.by(() => {
    void version;
    return api('GET', '/api/almacen/repuestos/{id}', { params: { id } });
  });
  const almacenes = gestiona ? api('GET', '/api/almacen/almacenes') : Promise.resolve([]);
  const maquinasTodas = gestiona ? api('GET', '/api/activos') : Promise.resolve([]);
  let editando = $state(false);

  // Entrada sin pedido o recuento de inventario.
  let tipo = $state<'entrada' | 'ajuste' | null>(null);
  let almacen_id = $state(0);
  let cantidad = $state<number | null>(null);
  let precio = $state<number | null>(null);
  let hueco = $state('');
  let comentario = $state('');
  let sitio_motivo = $state('');
  let entran = $state([loteVacio()]);
  let lote_id = $state<number | null>(null);
  // Los huecos ya usados, para no escribir el mismo de dos maneras.
  let huecos = $state.raw<string[]>([]);
  if (gestiona)
    void api('GET', '/api/almacen/repuestos')
      .then((l) => (huecos = [...new Set(l.map((x) => x.hueco ?? '').filter(Boolean))].sort()))
      .catch(() => undefined);
  const formMov = new EstadoForm();

  function abrir(t: 'entrada' | 'ajuste') {
    tipo = t;
    trasladando = false;
    cantidad = null;
    precio = null;
    comentario = '';
    sitio_motivo = '';
    entran = [loteVacio()];
    lote_id = null;
  }

  function registrar(e: SubmitEvent, control: Control) {
    e.preventDefault();
    if (!tipo || cantidad === null) return;
    const t = tipo;
    void formMov.run(async () => {
      await api('POST', '/api/almacen/movimientos', {
        body: {
          tipo: t,
          repuesto_id: id,
          almacen_id,
          cantidad: cantidad ?? 0,
          ...(t === 'entrada' && precio !== null ? { precio } : {}),
          ...(hueco.trim() ? { hueco: hueco.trim() } : {}),
          comentario,
          ...(t === 'entrada' ? { sitio_motivo, ...paraEnviar(control, entran) } : { lote_id }),
        },
      });
      avisos.ok(t === 'entrada' ? 'Entrada registrada' : 'Recuento guardado');
      tipo = null;
      version++;
    });
  }

  // Pasar a otro almacén.
  let trasladando = $state(false);
  let traslado = $state({ de_id: 0, a_id: 0, cantidad: null as number | null, comentario: '' });
  function trasladar(e: SubmitEvent) {
    e.preventDefault();
    void formMov.run(async () => {
      await api('POST', '/api/almacen/traslados', {
        body: {
          ...$state.snapshot(traslado),
          repuesto_id: id,
          cantidad: traslado.cantidad ?? 0,
          lote_id,
          sitio_motivo,
        },
      });
      avisos.ok('Traslado apuntado');
      trasladando = false;
      version++;
    });
  }

  // Dejar sin efecto un movimiento mal apuntado.
  let corrigiendo = $state(0);
  let motivo = $state('');
  function corregir(e: SubmitEvent) {
    e.preventDefault();
    void formMov.run(async () => {
      await api('POST', '/api/almacen/movimientos/{id}/corregir', {
        params: { id: corrigiendo },
        body: { motivo: motivo.trim() },
      });
      avisos.ok('Corregido');
      corrigiendo = 0;
      motivo = '';
      version++;
    });
  }

  // Máquinas en las que va el repuesto.
  let editandoMaquinas = $state(false);
  let maquinas = $state<{ activo_id: number; cantidad: number }[]>([]);
  let nuevaMaquina = $state(0);
  const formMaq = new EstadoForm();
  /** Las que había al empezar a cambiarlas, para poder deshacer. */
  let maquinasAntes: { activo_id: number; cantidad: number }[] = [];

  function guardarMaquinas() {
    void formMaq.run(async () => {
      const params = { id };
      const antes = maquinasAntes;
      await api('PUT', '/api/almacen/repuestos/{id}/maquinas', {
        params,
        body: { maquinas: maquinas.filter((m) => m.cantidad > 0) },
      });
      avisos.hecho(
        'Máquinas guardadas',
        () => api('PUT', '/api/almacen/repuestos/{id}/maquinas', { params, body: { maquinas: antes } }),
        () => version++,
      );
      editandoMaquinas = false;
      version++;
    });
  }

  // Pedir este repuesto: el formulario de pedido necesita la lista de repuestos para poder añadir más líneas.
  let pidiendo = $state(false);
  const todosRepuestos = $derived(pidiendo ? api('GET', '/api/almacen/repuestos') : Promise.resolve([]));
  let todosMovimientos = $state(false);
  const hoy = fechaLocal();
  const CLASES = {
    repuesto: 'Repuesto',
    consumible: 'Consumible',
    herramienta: 'Herramienta',
    instrumento: 'Instrumento',
    epi: 'EPI',
  };
</script>

<Cargando promesa={repuesto}>
  {#snippet children(r)}
    {@const desdeUnAnio = r.movimientos.length < 300}
    {@const historia = historiaExistencias(
      r.existencias,
      r.movimientos,
      hoy,
      desdeUnAnio ? 365 : diasDesde(r.movimientos.at(-1)?.creado ?? hoy, hoy),
    )}
    {@const semanas = semanasHastaAgotarse(r.existencias, r.consumo_12_meses)}
    {@const visibles = todosMovimientos ? r.movimientos : r.movimientos.slice(0, 8)}
    <nav class="migas" aria-label="Dónde estás">
      <a href={resolve('/almacen')}><Icono nombre="package" tamano={15} />Repuestos</a>
      {#if r.familia_nombre}
        <Icono nombre="chevron-right" tamano={14} />
        <span>{r.familia_nombre}</span>
      {/if}
    </nav>

    {#if editando}
      <FormRepuesto
        repuesto={r}
        alGuardar={() => {
          editando = false;
          version++;
        }}
        alCancelar={() => (editando = false)}
      />
    {:else if pidiendo}
      {#await todosRepuestos then lista}
        <NuevoPedido
          repuestos={lista}
          proveedorInicial={r.proveedor_id ?? 0}
          lineasIniciales={[{ repuesto_id: r.id, cantidad: r.cantidad_sugerida || 1, precio: null }]}
          alCrear={(pid) => goto(resolve('/almacen/pedidos/[id]', { id: String(pid) }))}
          alCancelar={() => (pidiendo = false)}
        />
      {/await}
    {:else}
      <div class="documento">
        <article>
          {#if r.juntado_en}
            <p class="aviso" role="status">
              Estaba repetido: ahora es
              <a href={resolve('/almacen/[id]', { id: String(r.juntado_en.id) })}>{r.juntado_en.codigo}</a>. Aquí solo
              queda lo que pasó antes.
            </p>
          {/if}
          <div class="doc-titulo">
            <h1>{r.descripcion}</h1>
            {#if gestiona && !r.juntado_en}
              <span class="fila">
                <button class="btn" type="button" onclick={() => abrir('entrada')}>
                  <Icono nombre="arrow-down-left" tamano={15} />Entrada
                </button>
                <button class="btn" type="button" onclick={() => abrir('ajuste')}>
                  <Icono nombre="clipboard-check" tamano={15} />Recuento
                </button>
                {#await almacenes then lista}
                  {#if r.existencias > 0 && lista.filter((a) => a.activo).length > 1}
                    <button
                      class="btn"
                      type="button"
                      onclick={() => {
                        tipo = null;
                        lote_id = null;
                        sitio_motivo = '';
                        traslado = {
                          ...{ de_id: r.por_almacen.find((a) => a.cantidad > 0)?.almacen_id ?? 0, a_id: 0 },
                          ...{ cantidad: null, comentario: '' },
                        };
                        trasladando = true;
                      }}
                    >
                      <Icono nombre="arrow-left-right" tamano={15} />Trasladar
                    </button>
                  {/if}
                {/await}
                <button class="btn" class:primario={r.a_pedir} type="button" onclick={() => (pidiendo = true)}>
                  <Icono nombre="shopping-cart" tamano={15} />Pedir{r.a_pedir ? ` ${numero(r.cantidad_sugerida)}` : ''}
                </button>
                <a
                  class="btn sutil"
                  href="{resolve('/almacen/etiquetas')}?repuesto={r.id}"
                  aria-label="Etiqueta"
                  title="Etiqueta"
                >
                  <Icono nombre="printer" tamano={15} />
                </a>
                <button
                  class="btn sutil"
                  type="button"
                  aria-label="Editar"
                  title="Editar"
                  onclick={() => (editando = true)}
                >
                  <Icono nombre="pencil" tamano={15} />
                </button>
              </span>
            {:else if sesion.puede('almacen.consumir') && !r.juntado_en}
              <a class="btn" href="{resolve('/almacen/solicitudes')}?repuesto={r.id}">
                <Icono nombre="shopping-cart" tamano={15} />Pedir que se compre
              </a>
            {/if}
          </div>
          <p class="fila chapas">
            {#if !r.activo}<span class="chapa gris">De baja</span>{/if}
            {#if r.critico}<span class="chapa alerta sin-punto">Crítico</span>{/if}
            {#if r.en_camino && r.pedido_en_camino}
              <a class="chapa" href={resolve('/almacen/pedidos/[id]', { id: String(r.pedido_en_camino) })}>
                {numero(r.en_camino)}
                {r.unidad} en camino{r.llega ? `, llega ${diaMes(r.llega)}` : ''}
              </a>
            {:else if r.a_pedir && !r.en_revision}<span class="chapa alerta">Hay que pedir</span>{/if}
            {#if r.en_revision}
              <a class="chapa aviso" href={resolve('/almacen/revisiones')}>
                {numero(r.en_revision)}
                {r.unidad} por revisar
              </a>
            {/if}
          </p>

          {#if tipo}
            <form class="formulario" onsubmit={(e) => registrar(e, r.control)}>
              <h3>{tipo === 'entrada' ? 'Entrada sin pedido' : 'Recuento de inventario'}</h3>
              <div class="rejilla">
                <label class="campo">
                  <span><Icono nombre="warehouse" tamano={16} />Almacén</span>
                  <select required bind:value={almacen_id}>
                    <option value={0} disabled>Elige un almacén</option>
                    {#await almacenes then lista}
                      {#each lista.filter((a) => a.activo) as a (a.id)}<option value={a.id}>{a.nombre}</option>{/each}
                    {/await}
                  </select>
                </label>
                <label class="campo">
                  <span>
                    <Icono nombre="boxes" tamano={16} />{tipo === 'entrada'
                      ? 'Cantidad que entra'
                      : r.control === 'no'
                        ? 'Cantidad contada'
                        : 'Cuánto hay de ese'}
                  </span>
                  <input
                    placeholder="Obligatorio"
                    type="number"
                    {...cantidadDe(r.unidad, tipo !== 'entrada')}
                    max="1000000"
                    required
                    bind:value={cantidad}
                  />
                </label>
                {#if tipo === 'ajuste' && r.control !== 'no' && almacen_id}
                  <ElegirLote repuestoId={r.id} almacenId={almacen_id} bind:lote_id />
                {/if}
                {#if tipo === 'entrada'}
                  <label class="campo">
                    <span><Icono nombre="euro" tamano={16} />Precio unitario (€)</span>
                    <input
                      type="number"
                      max="1000000"
                      min="0"
                      step="0.0001"
                      placeholder={String(r.precio)}
                      bind:value={precio}
                    />
                  </label>
                {/if}
                <label class="campo">
                  <span><Icono nombre="map-pin" tamano={16} />Hueco</span>
                  <CampoSugerido placeholder="Añadir" maxlength={40} opciones={huecos} bind:valor={hueco} /><small
                    class="muted"
                  >
                    La estantería.
                  </small>
                </label>
              </div>
              <label class="campo">
                <span><Icono nombre="message-square" tamano={16} />Comentario</span><input
                  placeholder="Añadir"
                  maxlength="200"
                  bind:value={comentario}
                />
              </label>
              {#if tipo === 'entrada'}
                <LotesQueEntran control={r.control} {cantidad} nombre={r.codigo} bind:lotes={entran} />
                <NoEsSuSitio {almacen_id} entran={[{ repuesto_id: r.id, cantidad }]} bind:motivo={sitio_motivo} />
              {/if}
              {#if formMov.error}<p class="error" role="alert">{formMov.error}</p>{/if}
              <div class="fila">
                <button class="btn primario" disabled={formMov.ocupado || !almacen_id}>Guardar</button>
                <button class="btn sutil" type="button" onclick={() => (tipo = null)}>Cancelar</button>
              </div>
            </form>
          {/if}

          {#if trasladando}
            <form class="formulario" onsubmit={trasladar}>
              <h3>Pasar a otro almacén</h3>
              <div class="rejilla">
                <label class="campo">
                  <span><Icono nombre="warehouse" tamano={16} />De</span>
                  <select required bind:value={traslado.de_id}>
                    {#each r.por_almacen.filter((a) => a.cantidad > 0) as a (a.almacen_id)}
                      <option value={a.almacen_id}>{a.almacen} ({numero(a.cantidad)} {r.unidad})</option>
                    {/each}
                  </select>
                </label>
                <label class="campo">
                  <span><Icono nombre="warehouse" tamano={16} />A</span>
                  <select required bind:value={traslado.a_id}>
                    <option value={0} disabled>Elige un almacén</option>
                    {#await almacenes then lista}
                      {#each lista.filter((a) => a.activo && a.id !== traslado.de_id) as a (a.id)}
                        <option value={a.id}>{a.nombre}</option>
                      {/each}
                    {/await}
                  </select>
                </label>
                <label class="campo">
                  <span><Icono nombre="boxes" tamano={16} />Cantidad</span>
                  <input
                    type="number"
                    placeholder="Obligatorio"
                    {...cantidadDe(r.unidad)}
                    max="1000000"
                    required
                    bind:value={traslado.cantidad}
                  />
                </label>
                {#if r.control !== 'no'}
                  <ElegirLote repuestoId={r.id} almacenId={traslado.de_id} bind:lote_id />
                {/if}
              </div>
              <label class="campo">
                <span><Icono nombre="message-square" tamano={16} />Comentario</span>
                <input placeholder="Añadir" maxlength="200" bind:value={traslado.comentario} />
              </label>
              <NoEsSuSitio
                almacen_id={traslado.a_id}
                entran={[{ repuesto_id: r.id, cantidad: traslado.cantidad }]}
                bind:motivo={sitio_motivo}
              />
              {#if formMov.error}<p class="error" role="alert">{formMov.error}</p>{/if}
              <div class="fila">
                <button class="btn primario" disabled={formMov.ocupado || !traslado.a_id}>Trasladar</button>
                <button class="btn sutil" type="button" onclick={() => (trasladando = false)}>Cancelar</button>
              </div>
            </form>
          {/if}

          <div class="cifras">
            <div>
              <span class="grande" class:falta={r.a_pedir}>{numero(r.existencias)} {r.unidad}</span>
              en almacén{r.reservado > 0 ? ` · ${numero(r.reservado)} reservado` : ''}
            </div>
            <div><span class="grande">{euros(r.valor)}</span> valor</div>
            <div><span class="grande">{numero(r.consumo_12_meses)} {r.unidad}</span> gastadas en 12 meses</div>
            <div>
              <span class="grande">{semanas === null ? '—' : `≈ ${numero(semanas, 0)}`}</span>
              {semanas === null ? 'sin consumo en el último año' : 'semanas hasta agotarse'}
            </div>
          </div>

          <h2 class="doc-seccion">
            <Icono nombre="activity" tamano={17} />Existencias {desdeUnAnio
              ? 'en el último año'
              : 'desde el movimiento más antiguo que se ve'}
          </h2>
          <GraficoExistencias puntos={historia} puntoPedido={r.punto_efectivo} unidad={r.unidad} />
          <p class="muted nota">
            Se rehacen hacia atrás desde las de hoy, deshaciendo cada movimiento (las salidas restan y los recuentos
            apuntan la diferencia con lo que había).
          </p>

          {#key version}
            <Prevision id={r.id} />
            <Lotes id={r.id} unidad={r.unidad} {gestiona} alCambiar={() => version++} />
          {/key}

          <DondeSeCompra repuestoId={r.id} unidad={r.unidad} puedeCambiar={gestiona} />
          <Equivalentes repuestoId={r.id} />
          <Importancia repuestoId={r.id} unidad={r.unidad} alCambiar={() => version++} />
          {#key version}<Protegido repuestoId={r.id} unidad={r.unidad} />{/key}

          <h2 class="doc-seccion">
            <Icono nombre="arrow-left-right" tamano={17} />Últimos movimientos
            <span class="n">{r.movimientos.length}</span>
          </h2>
          {#if r.movimientos.length}
            <table class="lineas movimientos">
              <tbody>
                {#each visibles as m (m.id)}
                  {@const t = TIPOS_MOV[m.tipo]}
                  {@const cuando = local(m.creado)}
                  <tr>
                    <td class="muted cuando">{diaMes(cuando.dia)} {cuando.hora}</td>
                    <td class="tipo {t.tono}" title={t.nombre}><Icono nombre={t.icono} tamano={16} /></td>
                    <td class="origen">
                      {#if m.orden_id}
                        <a href={resolve('/ordenes/[id]', { id: String(m.orden_id) })}>Orden {m.orden_id}</a>
                      {:else if m.pedido_id}
                        <a href={resolve('/almacen/pedidos/[id]', { id: String(m.pedido_id) })}>Pedido {m.pedido_id}</a>
                      {:else if m.corrige_id}Corrección
                      {:else if m.recuento_id}
                        <a href={resolve('/almacen/recuentos/[id]', { id: String(m.recuento_id) })}>Recuento</a>
                      {:else if m.tipo === 'ajuste'}Recuento de inventario
                      {:else if m.tipo === 'entrada'}Entrada sin pedido
                      {:else}{t.nombre}{/if}
                      {#if m.lote}<span class="muted"> · {m.lote}</span>{/if}
                      {#if m.comentario && !m.pedido_id}<span class="muted"> · {m.comentario}</span>{/if}
                    </td>
                    <td class="muted">
                      {m.almacen}
                      {#if m.corregido}<span class="chapa gris sin-punto">Corregido</span>
                      {:else if gestiona && !m.corrige_id && !m.pedido_id && ['entrada', 'ajuste'].includes(m.tipo)}
                        <button class="btn sutil peq" type="button" onclick={() => (corrigiendo = m.id)}>
                          Corregir
                        </button>
                      {/if}
                    </td>
                    <td class="num cantidad {t.tono}">{conSigno(m.cantidad)}</td>
                    <td class="muted">
                      <span {...conFicha(m.usuario_id, m.usuario)}>{m.usuario ? nombreCorto(m.usuario) : '—'}</span>
                    </td>
                  </tr>
                  {#if corrigiendo === m.id}
                    <tr>
                      <td colspan="6">
                        <form class="fila corregir" onsubmit={corregir}>
                          <label>
                            Por qué está mal
                            <input required maxlength="200" bind:value={motivo} />
                          </label>
                          <button class="btn primario" disabled={formMov.ocupado}>
                            Quitar este movimiento ({conSigno(-m.cantidad)})
                          </button>
                          <button class="btn sutil" type="button" onclick={() => (corrigiendo = 0)}>Cancelar</button>
                        </form>
                        {#if formMov.error}<p class="error" role="alert">{formMov.error}</p>{/if}
                      </td>
                    </tr>
                  {/if}
                {/each}
              </tbody>
            </table>
            {#if r.movimientos.length > visibles.length}
              <button class="btn sutil" type="button" onclick={() => (todosMovimientos = true)}>
                Ver los {r.movimientos.length}
              </button>
            {/if}
          {:else}
            <p class="muted">Ningún movimiento todavía.</p>
          {/if}
          {#if r.notas}<p class="muted">{r.notas}</p>{/if}
          {#each r.juntados as j (j.id)}
            <p class="muted">
              Aquí está también lo de <a href={resolve('/almacen/[id]', { id: String(j.id) })}>{j.codigo}</a>, que
              estaba repetido. {j.quien ?? 'Alguien'} los juntó el {fecha(j.creado)}: {j.motivo}
            </p>
          {/each}
          {#if sesion.puede('catalogos.gestionar') && gestiona && r.activo}
            <p>
              <a href="{resolve('/almacen/repetidos')}?queda={r.id}">Está repetido: juntarlo con otro</a>
            </p>
          {/if}
          {#if r.parecido_motivo}<p class="muted">Se parece a otro. En qué se diferencia: {r.parecido_motivo}</p>{/if}
        </article>

        <aside>
          <dl class="propiedades">
            <div>
              <dt><Icono nombre="hash" tamano={15} />Código</dt>
              <dd>{r.codigo}</dd>
            </div>
            <div>
              <dt><Icono nombre="boxes" tamano={15} />Familia</dt>
              <dd>{r.familia_nombre ?? '—'}</dd>
            </div>
            <div>
              <dt><Icono nombre="tag" tamano={15} />Clase</dt>
              <dd>
                {CLASES[r.clase]}{r.talla ? `, talla ${r.talla}` : ''}{r.vida_meses
                  ? `. Se cambia cada ${r.vida_meses} meses`
                  : ''}
              </dd>
            </div>
            <div>
              <dt><Icono nombre="ruler" tamano={15} />Unidad</dt>
              <dd>{r.unidad}</dd>
            </div>
            <div>
              <dt><Icono nombre="factory" tamano={15} />Fabricante</dt>
              <dd>
                {r.fabricante || '—'}{r.referencia_fabricante ? ` · ${r.referencia_fabricante}` : ''}
              </dd>
            </div>
            <div>
              <dt><Icono nombre="truck" tamano={15} />Proveedor habitual</dt>
              <dd>
                {#if r.proveedor_id && sesion.puede('proveedores.ver')}
                  <a href={resolve('/proveedores/[id]', { id: String(r.proveedor_id) })}>{r.proveedor}</a>
                {:else}{r.proveedor ?? '—'}{/if}
                {#if r.referencia_proveedor}<span class="muted"> · {r.referencia_proveedor}</span>{/if}
              </dd>
            </div>
            <div>
              <dt><Icono nombre="euro" tamano={15} />Precio medio</dt>
              <dd>{euros(r.precio)}</dd>
            </div>
            <div>
              <dt><Icono nombre="circle-alert" tamano={15} />Punto de pedido</dt>
              <dd>
                {r.punto_pedido === null ? `${numero(r.stock_minimo)} (el mínimo)` : numero(r.punto_pedido)}
                {r.unidad}{r.stock_maximo !== null ? ` · hasta ${numero(r.stock_maximo)}` : ''}
              </dd>
            </div>
            <div>
              <dt><Icono nombre="shield" tamano={15} />Stock mínimo</dt>
              <dd>
                {numero(r.stock_minimo)}{r.stock_critico > 0 ? ` · crítico ${numero(r.stock_critico)}` : ''}
              </dd>
            </div>
            <div>
              <dt><Icono nombre="lightbulb" tamano={15} />Sugerido</dt>
              <dd>
                {#if r.punto_pedido_sugerido === null && r.stock_seguridad_sugerido === null}<span class="muted">
                    Sin consumo o sin plazo del proveedor
                  </span>
                {:else}
                  {#if r.punto_pedido_sugerido !== null}pedir a {numero(r.punto_pedido_sugerido, 1)}{/if}
                  {#if r.stock_seguridad_sugerido !== null}
                    <span class="sub">seguridad {numero(r.stock_seguridad_sugerido, 1)}</span>
                  {/if}
                  {#if r.plazo_entrega_dias !== null}<span class="sub">plazo {r.plazo_entrega_dias} d</span>{/if}
                {/if}
              </dd>
            </div>
          </dl>
          <p class="muted nota">
            Punto de pedido sugerido = consumo diario de los últimos 12 meses × plazo de entrega + stock mínimo. Stock
            de seguridad sugerido = 1,645 × desviación típica del consumo diario × √plazo, para un nivel de servicio del
            95 % (Silver, Pyke y Thomas, 2017, cap. 6).
          </p>

          {#key r}<Caracteristicas id={r.id} {gestiona} />{/key}
          <DatosTecnicos id={r.id} {gestiona} />

          {#key r}<ComoSeGuarda id={r.id} unidad={r.unidad} {gestiona} />{/key}

          <OtrosCodigos repuestoId={r.id} puedeCambiar={gestiona} />
          <h2 class="doc-seccion"><Icono nombre="warehouse" tamano={17} />Dónde está</h2>
          <ul class="propiedades lista">
            {#each r.por_almacen as a (a.almacen_id)}
              <li>
                {a.almacen}{a.hueco ? ` · ${a.hueco}` : ''}
                {#if a.almacen_tipo !== 'propio'}
                  <span class="muted">({a.almacen_tipo === 'consigna' ? 'consigna' : 'de terceros'})</span>
                {/if}
                <span class="sub">{numero(a.cantidad)} {r.unidad}</span>
              </li>
            {:else}
              <li class="muted">No hay existencias en ningún almacén.</li>
            {/each}
          </ul>

          <h2 class="doc-seccion">
            <Icono nombre="activos" tamano={17} />Máquinas en las que va <span class="n">{r.maquinas.length}</span>
            {#if gestiona && !editandoMaquinas}
              <button
                class="btn sutil peq"
                type="button"
                onclick={() => {
                  maquinas = r.maquinas.map((m) => ({ activo_id: m.activo_id, cantidad: m.cantidad }));
                  maquinasAntes = r.maquinas.map((m) => ({ activo_id: m.activo_id, cantidad: m.cantidad }));
                  editandoMaquinas = true;
                }}
              >
                Cambiar
              </button>
            {/if}
          </h2>
          {#if editandoMaquinas}
            <table>
              <thead><tr><th>Máquina</th><th class="num">Cantidad montada</th><th></th></tr></thead>
              <tbody>
                {#await maquinasTodas then todas}
                  {#each maquinas as m, i (m.activo_id)}
                    {@const a = todas.find((x) => x.id === m.activo_id)}
                    <tr>
                      <td>{a ? `${a.codigo} · ${a.nombre}` : m.activo_id}</td>
                      <td class="num">
                        <input
                          type="number"
                          {...cantidadDe(r.unidad, true)}
                          max="100000"
                          aria-label="Cantidad"
                          bind:value={maquinas[i]!.cantidad}
                        />
                      </td>
                      <td>
                        <button class="btn sutil" type="button" onclick={() => maquinas.splice(i, 1)}>Quitar</button>
                      </td>
                    </tr>
                  {/each}
                  <tr>
                    <td colspan="3">
                      <span class="fila">
                        <select aria-label="Añadir máquina" bind:value={nuevaMaquina}>
                          <option value={0}>Añadir una máquina…</option>
                          {#each todas.filter((x) => !maquinas.some((m) => m.activo_id === x.id)) as a (a.id)}
                            <option value={a.id}>{a.codigo} · {a.nombre}</option>
                          {/each}
                        </select>
                        <button
                          class="btn"
                          type="button"
                          disabled={!nuevaMaquina}
                          onclick={() => {
                            maquinas.push({ activo_id: nuevaMaquina, cantidad: 1 });
                            nuevaMaquina = 0;
                          }}
                        >
                          Añadir
                        </button>
                      </span>
                    </td>
                  </tr>
                {/await}
              </tbody>
            </table>
            {#if formMaq.error}<p class="error" role="alert">{formMaq.error}</p>{/if}
            <p class="fila">
              <button class="btn primario" type="button" disabled={formMaq.ocupado} onclick={guardarMaquinas}>
                Guardar
              </button>
              <button class="btn sutil" type="button" onclick={() => (editandoMaquinas = false)}>Cancelar</button>
            </p>
          {:else}
            <ul class="propiedades lista">
              {#each r.maquinas as m (m.activo_id)}
                <li>
                  <a href={resolve('/activos/[id]', { id: String(m.activo_id) })}>{m.codigo} · {m.nombre}</a>
                  <span class="sub">{numero(m.cantidad)} {m.cantidad === 1 ? 'montado' : 'montados'}</span>
                </li>
              {:else}
                <li class="muted">No está asignado a ninguna máquina.</li>
              {/each}
            </ul>
          {/if}
        </aside>
      </div>
    {/if}
  {/snippet}
</Cargando>

<style>
  .chapas {
    gap: 6px;
    margin: 6px 0 4px;
  }
  .chapas a.chapa {
    text-decoration: none;
  }
  .cifras {
    margin-top: 12px;
  }
  .cifras .falta {
    color: var(--danger);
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
  .cuando {
    white-space: nowrap;
    width: 110px;
  }
  .origen {
    white-space: normal;
  }
  .origen a {
    color: var(--text);
  }
  .tipo {
    width: 30px;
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
  .corregir {
    align-items: end;
  }
  .corregir label {
    display: grid;
    gap: 4px;
    flex: 1 1 220px;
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
  .doc-seccion .btn {
    margin-left: auto;
  }
  td input[type='number'] {
    width: 90px;
  }
</style>
