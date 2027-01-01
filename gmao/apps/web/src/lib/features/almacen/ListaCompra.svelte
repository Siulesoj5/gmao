<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import {
    CRITERIOS_COMPRA,
    type CriterioCompra,
    elegirOpcion,
    faltaParaMinimo,
    enEnvases,
    redondearALote,
    urgencia,
  } from '#lib/features/almacen/compra.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros, fecha, numero } from '#lib/ui/formato.ts';
  import { Recordado } from '#lib/ui/recordar.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Lista de compra: lo que hay que pedir y no está en camino, agrupado por el proveedor al que se le va a pedir.
   * Cada línea se marca o no, se le cambia el proveedor (comparando precio, plazo y entregas a tiempo de cada
   * proveedor y marca) y la cantidad, que se redondea al lote. Abajo, «Preparar los pedidos» deja un pedido en
   * borrador por proveedor (o lo añade al borrador que ya hubiera): nada se envía sin revisarlo.
   */
  let { alPreparar }: { alPreparar?: () => void } = $props();

  type Compra = Respuesta<'/api/almacen/compra'>;
  type Linea = Compra['lineas'][number];
  type Opcion = Linea['opciones'][number];

  let version = $state(0);
  const compra = $derived.by(() => {
    void version;
    return api('GET', '/api/almacen/compra');
  });

  const NOMBRES_CRITERIO: Record<CriterioCompra, string> = {
    habitual: 'El habitual',
    barato: 'El más barato',
    rapido: 'El que antes entrega',
  };
  const criterio = new Recordado<CriterioCompra>('compra.criterio', 'habitual', CRITERIOS_COMPRA);
  const orden = new Recordado<'urgencia' | 'proveedor'>('compra.orden', 'urgencia', ['urgencia', 'proveedor']);

  // Lo que se cambia a mano en cada línea, por repuesto: sin marcar, el proveedor elegido y la cantidad.
  let desmarcados = $state<number[]>([]);
  let elegida = $state<Record<number, number>>({});
  let cantidades = $state<Record<number, number>>({});
  let abierta = $state<number | null>(null);
  let recordarHabitual = $state(false);
  const form = new EstadoForm();

  const opcionDe = (l: Linea): Opcion | null =>
    l.opciones.find((o) => o.id === elegida[l.repuesto_id]) ?? elegirOpcion(l.opciones, criterio.valor, l.precio_medio);
  const precioDe = (l: Linea, o: Opcion | null) => o?.precio ?? l.precio_medio;
  const cantidadDe = (l: Linea, o: Opcion | null) =>
    cantidades[l.repuesto_id] ?? redondearALote(l.cantidad_sugerida, o?.lote ?? 1);
  const marcada = (l: Linea) => !desmarcados.includes(l.repuesto_id) && opcionDe(l) !== null;

  function alternar(ids: readonly number[], marcar: boolean) {
    desmarcados = marcar ? desmarcados.filter((x) => !ids.includes(x)) : [...new Set([...desmarcados, ...ids])];
  }

  type Grupo = {
    proveedor: Compra['proveedores'][number] | null;
    lineas: { l: Linea; o: Opcion | null; cantidad: number; importe: number }[];
  };
  function agrupar(c: Compra): Grupo[] {
    const grupos: Record<number, Grupo> = {};
    const filas = c.lineas.map((l) => {
      const o = opcionDe(l);
      const cantidad = cantidadDe(l, o);
      return { l, o, cantidad, importe: Math.round(cantidad * precioDe(l, o) * 100) / 100 };
    });
    if (orden.valor === 'urgencia') filas.sort((a, b) => urgencia(a.l).orden - urgencia(b.l).orden);
    for (const f of filas) {
      const id = f.o?.proveedor_id ?? 0;
      const g = (grupos[id] ??= { proveedor: c.proveedores.find((p) => p.id === id) ?? null, lineas: [] });
      g.lineas.push(f);
    }
    const lista = Object.values(grupos);
    // Primero el grupo con lo más urgente; los repuestos sin proveedor, al final.
    return lista.sort(
      (a, b) =>
        Number(!a.proveedor) - Number(!b.proveedor) ||
        (orden.valor === 'urgencia'
          ? urgencia(a.lineas[0]!.l).orden - urgencia(b.lineas[0]!.l).orden
          : (a.proveedor?.nombre ?? '').localeCompare(b.proveedor?.nombre ?? '')),
    );
  }

  /** Lo marcado, para el resumen de abajo y para preparar los pedidos. */
  function marcadas(grupos: readonly Grupo[]) {
    const lineas = grupos.flatMap((g) => g.lineas.filter((f) => marcada(f.l)));
    return {
      lineas,
      proveedores: new Set(lineas.map((f) => f.o!.proveedor_id)).size,
      importe: lineas.reduce((s, f) => s + f.importe, 0),
    };
  }

  function preparar(grupos: readonly Grupo[]) {
    const { lineas } = marcadas(grupos);
    void form.run(async () => {
      const r = await api('POST', '/api/almacen/compra', {
        body: {
          lineas: lineas.map((f) => ({
            repuesto_id: f.l.repuesto_id,
            proveedor_id: f.o!.proveedor_id,
            cantidad: f.cantidad,
            precio: f.o!.precio,
          })),
        },
      });
      hechos = r.pedidos;
      avisos.ok(r.pedidos.length === 1 ? 'Pedido preparado en borrador' : `${r.pedidos.length} pedidos preparados`);
      desmarcados = [];
      elegida = {};
      cantidades = {};
      version++;
      alPreparar?.();
    });
  }
  let hechos = $state<{ id: number; proveedor: string; nuevo: boolean }[]>([]);

  async function usar(l: Linea, o: Opcion) {
    elegida = { ...elegida, [l.repuesto_id]: o.id };
    cantidades = Object.fromEntries(Object.entries(cantidades).filter(([k]) => Number(k) !== l.repuesto_id));
    abierta = null;
    if (recordarHabitual && !o.habitual) {
      try {
        await api('PUT', '/api/almacen/repuestos/{id}/proveedores', {
          params: { id: l.repuesto_id },
          body: {
            proveedores: l.opciones.map((x) => ({
              proveedor_id: x.proveedor_id,
              marca: x.marca,
              referencia_fabricante: x.referencia_fabricante,
              referencia_proveedor: x.referencia_proveedor,
              precio: x.precio,
              plazo_dias: x.plazo_propio,
              lote: x.lote,
              envase: x.envase,
              habitual: x.id === o.id,
            })),
          },
        });
        avisos.ok(`${o.proveedor} es ahora el habitual de ${l.descripcion}`);
      } catch (e) {
        avisos.error(mensajeDeError(e));
      }
    }
    recordarHabitual = false;
  }

  const etiquetas = (l: Linea, o: Opcion) => {
    const t: string[] = [];
    if (o.habitual) t.push('Habitual');
    const precio = (x: Opcion) => x.precio ?? l.precio_medio;
    if (l.opciones.length > 1 && l.opciones.every((x) => precio(o) <= precio(x))) t.push('Más barato');
    if (
      l.opciones.length > 1 &&
      o.plazo_dias !== null &&
      l.opciones.every((x) => x.plazo_dias === null || o.plazo_dias! <= x.plazo_dias)
    )
      t.push('Antes');
    return t;
  };
  const marcaYRef = (o: Opcion) => [o.marca, o.referencia_fabricante].filter(Boolean).join(' · ');
</script>

<Cargando promesa={compra}>
  {#snippet children(c)}
    {@const grupos = agrupar(c)}
    {@const sel = marcadas(grupos)}
    <section class="compra" aria-labelledby="titulo-compra">
      <div class="herramientas-compra">
        <h2 id="titulo-compra" class="titulo">
          <span class="chapa alerta">Hay que pedir</span><span class="n">{c.lineas.length}</span>
        </h2>
        <span class="eleccion">
          <span class="muted" id="criterio-compra">A quién pedir</span>
          <span class="segmentos" role="group" aria-labelledby="criterio-compra">
            {#each CRITERIOS_COMPRA as k (k)}
              <button
                type="button"
                aria-pressed={criterio.valor === k}
                onclick={() => {
                  criterio.poner(k);
                  elegida = {};
                  cantidades = {};
                }}
              >
                {NOMBRES_CRITERIO[k]}
              </button>
            {/each}
          </span>
        </span>
        <span class="eleccion">
          <span class="muted" id="orden-compra">Ordenar por</span>
          <span class="segmentos" role="group" aria-labelledby="orden-compra">
            <button type="button" aria-pressed={orden.valor === 'urgencia'} onclick={() => orden.poner('urgencia')}>
              Urgencia
            </button>
            <button type="button" aria-pressed={orden.valor === 'proveedor'} onclick={() => orden.poner('proveedor')}>
              Proveedor
            </button>
          </span>
        </span>
      </div>

      {#if hechos.length}
        <p class="hechos" role="status">
          Preparado{hechos.length === 1 ? '' : 's'} en borrador:
          {#each hechos as p, i (p.id)}
            {i ? ' · ' : ''}<a href={resolve('/almacen/pedidos/[id]', { id: String(p.id) })}>
              pedido {p.id} a {p.proveedor}
            </a>{p.nuevo ? '' : ' (añadido al borrador que había)'}
          {/each}. Revísalos y envíalos desde cada pedido.
        </p>
      {/if}

      {#if !c.lineas.length}
        <p class="muted vacio">No hay nada que pedir: todo está por encima de su punto de pedido o ya en camino.</p>
      {:else}
        <div class="hoja-compra">
          <div class="tabla-ancha">
            <table class="fija">
              <colgroup>
                <col style:width="44px" /><col /><col style:width="300px" /><col style:width="120px" /><col
                  style:width="150px"
                /><col style:width="110px" />
              </colgroup>
              <thead>
                <tr>
                  <th><span class="solo-lector">Marcar</span></th>
                  <th>Repuesto</th>
                  <th>Proveedor, marca y precio</th>
                  <th>Disponible / pedir a</th>
                  <th>Cantidad</th>
                  <th class="num">Importe</th>
                </tr>
              </thead>
              {#each grupos as g (g.proveedor?.id ?? 0)}
                {@const ids = g.lineas.map((f) => f.l.repuesto_id)}
                {@const enGrupo = g.lineas.filter((f) => marcada(f.l))}
                {@const subtotal = enGrupo.reduce((s, f) => s + f.importe, 0)}
                {@const falta = faltaParaMinimo(subtotal, g.proveedor?.pedido_minimo ?? null)}
                <tbody>
                  <tr class="cabeza-grupo">
                    <td>
                      {#if g.proveedor}
                        <input
                          type="checkbox"
                          aria-label="Marcar todo lo de {g.proveedor.nombre}"
                          checked={enGrupo.length === g.lineas.length}
                          indeterminate={enGrupo.length > 0 && enGrupo.length < g.lineas.length}
                          onchange={(e) => alternar(ids, e.currentTarget.checked)}
                        />
                      {/if}
                    </td>
                    <td colspan="4">
                      {#if g.proveedor}
                        <b>{g.proveedor.nombre}</b>
                        <span class="muted">
                          {g.proveedor.plazo_entrega_dias !== null
                            ? ` · plazo ${g.proveedor.plazo_entrega_dias} d`
                            : ''}
                          {g.proveedor.a_tiempo_pct !== null
                            ? ` · ${numero(g.proveedor.a_tiempo_pct, 0)} % a tiempo`
                            : ''}
                          {g.proveedor.pedido_minimo ? ` · pedido mínimo ${euros(g.proveedor.pedido_minimo)}` : ''}
                        </span>
                        {#if g.proveedor.borrador_id}
                          <span class="nota-grupo">
                            Ya hay un borrador con ellos:
                            <a href={resolve('/almacen/pedidos/[id]', { id: String(g.proveedor.borrador_id) })}>
                              pedido {g.proveedor.borrador_id}
                            </a>. Se añade ahí.
                          </span>
                        {/if}
                        {#if falta > 0 && enGrupo.length}
                          <span class="nota-grupo aviso">
                            <Icono nombre="circle-alert" tamano={14} />Faltan {euros(falta)} para el pedido mínimo.
                          </span>
                        {/if}
                      {:else}
                        <b>Sin proveedor</b>
                        <span class="muted"> · apunta a quién se le compra en la ficha de cada repuesto</span>
                      {/if}
                    </td>
                    <td class="num"><b>{euros(subtotal)}</b></td>
                  </tr>
                  {#each g.lineas as f (f.l.repuesto_id)}
                    {@const u = urgencia(f.l)}
                    {@const o = f.o}
                    <tr class:apagada={!marcada(f.l)}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label="Pedir {f.l.descripcion}"
                          disabled={!o}
                          checked={marcada(f.l)}
                          onchange={(e) => alternar([f.l.repuesto_id], e.currentTarget.checked)}
                        />
                      </td>
                      <td class="repuesto">
                        <a href={resolve('/almacen/[id]', { id: String(f.l.repuesto_id) })}>{f.l.descripcion}</a>
                        <span class="codigo">{f.l.codigo}</span>
                        {#if f.l.critico}<span class="chapa alerta sin-punto">Crítico</span>{/if}
                        <span class="urgencia {u.tono}">{u.texto}</span>
                        {#each f.l.equivalentes as e (e.id)}
                          <span class="equivalente">
                            <Icono nombre="arrow-left-right" tamano={13} />Hay {numero(e.disponible)}
                            {e.unidad} de
                            <a href={resolve('/almacen/[id]', { id: String(e.id) })}>{e.descripcion}</a>, que sirve
                            igual{e.solo_en ? ` en ${e.solo_en}` : ''}{e.hueco ? ` (${e.hueco})` : ''}.
                            {#if e.condiciones}Condiciones: {e.condiciones}{/if}
                          </span>
                        {/each}
                      </td>
                      <td>
                        {#if o}
                          <button
                            class="elegir"
                            type="button"
                            aria-expanded={abierta === f.l.repuesto_id}
                            aria-controls="opciones-{f.l.repuesto_id}"
                            aria-label="Proveedor de {f.l.descripcion}: {o.proveedor}, {euros(
                              precioDe(f.l, o),
                            )}. Cambiar"
                            onclick={() => (abierta = abierta === f.l.repuesto_id ? null : f.l.repuesto_id)}
                          >
                            <span>
                              {marcaYRef(o) ? `${marcaYRef(o)} · ` : ''}{euros(precioDe(f.l, o))}
                              <small>
                                {f.l.opciones.length > 1
                                  ? `${f.l.opciones.length} opciones${new Set(f.l.opciones.map((x) => x.marca.toLowerCase())).size > 1 ? ' · varias marcas' : ''}`
                                  : 'solo este proveedor'}
                              </small>
                            </span>
                            <Icono nombre="chevron-down" tamano={15} />
                          </button>
                        {:else}
                          <a href={resolve('/almacen/[id]', { id: String(f.l.repuesto_id) })}>Apuntar proveedor</a>
                        {/if}
                      </td>
                      <td class="muted">
                        {numero(f.l.disponible)} / {numero(f.l.punto_efectivo)}
                        {f.l.unidad}
                      </td>
                      <td>
                        <input
                          type="number"
                          min={o?.lote ?? 1}
                          step={o?.lote ?? 1}
                          aria-label="Cantidad de {f.l.descripcion}"
                          value={f.cantidad}
                          disabled={!o}
                          onchange={(e) => {
                            const v = Number(e.currentTarget.value);
                            if (v > 0)
                              cantidades = { ...cantidades, [f.l.repuesto_id]: redondearALote(v, o?.lote ?? 1) };
                          }}
                        />
                        {#if o && o.lote !== 1}<small class="lote">
                            {enEnvases(f.cantidad, o.envase, o.lote) ?? `Va en lotes de ${numero(o.lote)}`}
                          </small>{/if}
                      </td>
                      <td class="num">{euros(f.importe)}</td>
                    </tr>
                    {#if abierta === f.l.repuesto_id}
                      <tr class="opciones" id="opciones-{f.l.repuesto_id}">
                        <td></td>
                        <td colspan="5">
                          <p class="muted">
                            Elige a quién se lo pides esta vez. Pedir {numero(f.cantidad)}
                            {f.l.unidad}.
                          </p>
                          <table class="comparar">
                            <thead>
                              <tr>
                                <th>Proveedor y marca</th><th class="num">Precio</th><th class="num">Plazo</th>
                                <th class="num">A tiempo</th><th class="num">Última compra</th><th></th>
                              </tr>
                            </thead>
                            <tbody>
                              {#each f.l.opciones as x (x.id)}
                                {@const es = x.id === o?.id}
                                <tr class:elegida={es}>
                                  <td>
                                    <b>{x.proveedor}</b>
                                    {#each etiquetas(f.l, x) as t (t)}<span class="etiqueta-op">{t}</span>{/each}
                                    <br /><span class="muted">{marcaYRef(x) || 'sin marca apuntada'}</span>
                                  </td>
                                  <td class="num">
                                    {x.precio === null ? `${euros(f.l.precio_medio)}*` : euros(x.precio)}
                                  </td>
                                  <td class="num">{x.plazo_dias === null ? '—' : `${x.plazo_dias} d`}</td>
                                  <td class="num">
                                    {x.a_tiempo_pct === null ? '—' : `${numero(x.a_tiempo_pct, 0)} %`}
                                  </td>
                                  <td class="num muted">
                                    {x.ultimo_precio === null
                                      ? '—'
                                      : `${euros(x.ultimo_precio)} · ${fecha(x.ultima_compra)}`}
                                  </td>
                                  <td class="num">
                                    {#if es}
                                      <span class="muted">Elegido</span>
                                    {:else}
                                      <button
                                        class="btn peq"
                                        type="button"
                                        aria-label="Pedírselo a {x.proveedor}{x.marca ? `, marca ${x.marca}` : ''}"
                                        onclick={() => usar(f.l, x)}
                                      >
                                        Usar este
                                      </button>
                                    {/if}
                                  </td>
                                </tr>
                              {/each}
                            </tbody>
                          </table>
                          <p class="pie-opciones">
                            <label>
                              <input type="checkbox" bind:checked={recordarHabitual} />
                              Recordar el que elija como habitual
                            </label>
                            {#if f.l.opciones.some((x) => x.precio === null)}
                              <span class="muted">* Sin precio apuntado: se pone el precio medio.</span>
                            {/if}
                            <button class="btn sutil peq" type="button" onclick={() => (abierta = null)}>Cerrar</button>
                          </p>
                        </td>
                      </tr>
                    {/if}
                  {/each}
                </tbody>
              {/each}
            </table>
          </div>
          <div class="barra-compra">
            <span>
              <b>{sel.lineas.length} {sel.lineas.length === 1 ? 'repuesto marcado' : 'repuestos marcados'}</b>
              <span class="muted">
                · {sel.proveedores}
                {sel.proveedores === 1 ? 'proveedor' : 'proveedores'} · {euros(sel.importe)}
              </span>
            </span>
            <span class="espacio"></span>
            {#if form.error}<span class="error" role="alert">{form.error}</span>{/if}
            <button
              class="btn"
              type="button"
              disabled={!sel.lineas.length}
              onclick={() =>
                alternar(
                  c.lineas.map((l) => l.repuesto_id),
                  false,
                )}
            >
              Quitar las marcas
            </button>
            <button
              class="btn primario"
              type="button"
              disabled={!sel.lineas.length || form.ocupado}
              onclick={() => preparar(grupos)}
            >
              <Icono nombre="shopping-cart" tamano={15} />
              {sel.proveedores === 1 ? 'Preparar el pedido' : `Preparar ${sel.proveedores} pedidos`}
            </button>
          </div>
        </div>
        <p class="muted nota">
          Se pide hasta el stock máximo, contando lo reservado para órdenes abiertas, y se redondea al lote del
          proveedor. Los días que quedan salen del consumo de los últimos 12 meses. Los pedidos quedan en borrador: nada
          se envía sin revisarlo.
        </p>
      {/if}
    </section>
  {/snippet}
</Cargando>

<style>
  .compra {
    margin: 0 0 20px;
  }
  .herramientas-compra {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 20px;
    margin: 0 0 12px;
  }
  .titulo {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    margin: 0;
    font-size: 15px;
    border: 0;
    padding: 0;
  }
  .titulo .n {
    color: var(--muted);
    font-size: 13px;
    font-weight: 450;
  }
  .eleccion {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 13.5px;
  }
  .hoja-compra {
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--hoja);
    /* clip y no hidden: así la barra de abajo se queda pegada al bajar por la lista. */
    overflow: clip;
  }
  .hoja-compra table {
    border: 0;
    margin: 0;
  }
  td {
    vertical-align: top;
  }
  .cabeza-grupo td {
    background: var(--panel-2);
    vertical-align: middle;
  }
  /* En bloque y no en flex: así el texto y el enlace van seguidos, sin huecos entre ellos. */
  .nota-grupo {
    display: block;
    font-size: 13px;
    color: var(--muted);
    margin-top: 2px;
  }
  .nota-grupo.aviso {
    color: var(--warn);
  }
  .repuesto {
    white-space: normal;
  }
  .repuesto > a {
    color: var(--text);
    font-weight: 550;
  }
  .codigo {
    color: var(--muted);
    font-size: 12.5px;
    margin: 0 6px;
  }
  .urgencia {
    display: block;
    width: fit-content;
    margin-top: 4px;
    font-size: 12.5px;
    font-weight: 550;
    border-radius: 999px;
    padding: 1px 9px;
    background: var(--panel-2);
    color: var(--muted);
  }
  .urgencia.alerta {
    background: var(--danger-soft);
    color: var(--danger);
  }
  .urgencia.aviso {
    background: var(--warn-soft);
    color: var(--warn);
  }
  .nota-grupo :global(svg),
  .equivalente :global(svg) {
    vertical-align: -2px;
    margin-right: 5px;
  }
  .equivalente {
    display: block;
    width: fit-content;
    margin-top: 6px;
    font-size: 13px;
    border-left: 3px solid var(--ok);
    padding: 3px 8px;
    background: var(--ok-soft);
    border-radius: 0 6px 6px 0;
  }
  .elegir {
    font: inherit;
    color: inherit;
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    text-align: left;
    background: transparent;
    border: 0;
    border-bottom: 1px solid var(--linea);
    padding: 2px 0 4px;
    cursor: pointer;
  }
  .elegir:hover {
    border-bottom-color: var(--accent);
  }
  .elegir:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
  .elegir small,
  .lote {
    display: block;
    color: var(--muted);
    font-size: 12px;
  }
  .lote {
    margin-top: 2px;
  }
  .apagada td:not(:first-child) {
    opacity: 0.85;
  }
  .opciones > td {
    background: var(--panel-2);
  }
  .opciones p {
    margin: 0 0 6px;
  }
  .comparar {
    background: var(--hoja);
    border: 1px solid var(--border);
    border-radius: 8px;
    width: 100%;
  }
  .comparar tr.elegida td {
    background: var(--accent-soft);
  }
  .etiqueta-op {
    font-size: 11.5px;
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 0 7px;
    margin-left: 6px;
    color: var(--muted);
    white-space: nowrap;
  }
  .pie-opciones {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 16px;
    margin-top: 8px !important;
    font-size: 13.5px;
  }
  .pie-opciones button {
    margin-left: auto;
  }
  .barra-compra {
    position: sticky;
    bottom: 0;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 12px;
    padding: 10px 14px;
    border-top: 1px solid var(--border);
    background: var(--accent-soft);
  }
  .espacio {
    flex: 1;
  }
  .hechos {
    border-left: 3px solid var(--ok);
    background: var(--ok-soft);
    padding: 8px 12px;
    border-radius: 0 8px 8px 0;
  }
  .vacio {
    padding: 16px 0;
  }
  .solo-lector {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  /* En el móvil la tabla se apila (app.css): la casilla va al lado de lo que marca, no en una línea sola. */
  @media (max-width: 700px) {
    .hoja-compra tr > td:first-child:not([colspan]) {
      flex: 0 0 auto;
      padding-top: 2px !important;
    }
    .hoja-compra tr > td.repuesto {
      flex: 1 1 calc(100% - 40px);
    }
    .hoja-compra td.repuesto::before {
      content: none !important;
    }
    .codigo {
      white-space: nowrap;
    }
    .cabeza-grupo {
      background: var(--panel-2);
      flex-wrap: nowrap !important;
      align-items: flex-start !important;
    }
    .cabeza-grupo td {
      background: none;
    }
    .cabeza-grupo td[colspan] {
      flex: 1 1 auto !important;
      min-width: 0;
    }
    .cabeza-grupo td.num::before {
      content: none !important;
    }
    .barra-compra {
      padding: 8px 12px;
      gap: 6px 10px;
    }
    .barra-compra .espacio {
      display: none;
    }
    .barra-compra > span:first-child {
      flex: 1 1 100%;
    }
  }
</style>
