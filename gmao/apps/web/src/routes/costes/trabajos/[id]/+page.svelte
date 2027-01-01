<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import FormTrabajo from '#lib/features/costes/FormTrabajo.svelte';
  import {
    capitulos,
    CLASES_LINEA,
    diferencias,
    ESTADOS_TRABAJO,
    type Trabajo,
    type VersionTrabajo,
  } from '#lib/features/costes/trabajos.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { descargarCsv, euros, fecha, fechaHora, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** El presupuesto de un trabajo: lo que lleva, su aprobación, sus versiones y la hoja para imprimir. */
  type Accion = 'rechazar' | 'cancelar' | 'copiar';
  const sesion = leerSesion();
  const gestiona = sesion.puede('costes.gestionar');
  const aprueba = sesion.puede('compras.aprobar');
  const params = $derived({ id: Number(page.params.id) });
  let x = $state.raw<Trabajo | null>(null);
  let editando = $state(false);
  let haciendo = $state<Accion | null>(null);
  let texto = $state('');
  let elegida = $state(0);
  let hoja = $state<'todo' | 'resumen' | 'cliente'>('todo');
  const form = new EstadoForm();
  const leer = async () => {
    x = await api('GET', '/api/costes/trabajos/{id}', { params });
  };
  const carga = $derived((void params, leer()));
  const TEXTOS: Record<Accion, { pide: string; boton: string }> = {
    rechazar: { pide: 'Por qué se rechaza', boton: 'Rechazar' },
    cancelar: { pide: 'Por qué se cancela', boton: 'Cancelar el presupuesto' },
    copiar: { pide: 'Para qué trabajo es', boton: 'Hacer otro igual' },
  };
  const enviar = () =>
    form.run(async () => {
      const r = await api('POST', '/api/costes/trabajos/{id}/enviar', { params });
      avisos.ok(r.aprobado ? 'Aprobado: no llega al importe que hay que aprobar' : 'Enviado para que lo aprueben');
      await leer();
    });
  const decidir = (v: VersionTrabajo, accion: 'aprobar' | 'rechazar' | 'retirar', motivo = '') =>
    form.run(async () => {
      const body = { accion, version: v.version, motivo };
      const r = await api('POST', '/api/costes/trabajos/{id}/decidir', { params, body });
      avisos.ok(r.faltan ? 'Falta que lo apruebe otra persona' : 'Hecho');
      haciendo = null;
      await leer();
    });
  function hacer(e: SubmitEvent, v: VersionTrabajo) {
    e.preventDefault();
    const motivo = texto.trim();
    if (haciendo === 'rechazar') return void decidir(v, 'rechazar', motivo);
    void form.run(async () => {
      if (haciendo === 'copiar') {
        const { id } = await api('POST', '/api/costes/trabajos/{id}/copiar', { params, body: { nombre: motivo } });
        haciendo = null;
        return void (await goto(resolve('/costes/trabajos/[id]', { id: String(id) })));
      }
      await api('POST', '/api/costes/trabajos/{id}/cancelar', { params, body: { motivo } });
      haciendo = null;
      await leer();
    });
  }
  /** Quien lo escribió, o ya lo aprobó, no es quien tiene que decidir. */
  const mia = (v: VersionTrabajo) => [v.creado_por_id, v.primera_por_id].includes(sesion.yo?.id ?? 0);
  const abrir = (que: Accion) => {
    [haciendo, texto, form.error] = [que, '', ''];
  };
  /** Lo mismo que se ve, en una hoja de cálculo. */
  function descargar(t: Trabajo, v: VersionTrabajo) {
    const nombre = `presupuesto-${t.id}-version-${v.version}.csv`;
    const pie: [string, number][] = [
      ['Suma', v.totales.lineas],
      ['Descuento', -v.totales.descuento],
      ['Gastos indirectos', v.totales.indirectos],
      ['Imprevistos', v.totales.imprevistos],
      ['Coste', v.totales.coste],
      ['Margen', v.totales.margen],
    ];
    const precio: [string, number][] = [
      ['Precio', v.totales.precio],
      ['Impuestos', v.totales.impuesto],
      ['Total', v.totales.total],
    ];
    if (hoja === 'cliente')
      return descargarCsv(
        nombre,
        ['Capítulo', 'Qué', 'Cantidad', 'Unidad', 'Importe'],
        [
          ...v.lineas.map((l) => [l.capitulo, l.concepto, l.cantidad, l.unidad, null]),
          ...precio.map(([n, e]) => ['', n, null, '', e]),
        ],
      );
    const final = [...pie, ...precio];
    if (hoja === 'resumen')
      return descargarCsv(
        nombre,
        ['Capítulo', 'Importe'],
        [...capitulos(v.lineas).map((k) => [k.nombre || 'Sin capítulo', k.total]), ...final],
      );
    descargarCsv(
      nombre,
      ['Capítulo', 'Clase', 'Qué', 'Cantidad', 'Unidad', 'Precio', 'Importe'],
      [
        ...v.lineas.map((l) => [
          l.capitulo,
          CLASES_LINEA[l.clase],
          l.concepto,
          l.cantidad,
          l.unidad,
          l.precio,
          l.importe,
        ]),
        ...final.map(([n, e]) => ['', '', n, null, '', null, e]),
      ],
    );
  }
  const QUE = { nueva: 'Entra', quitada: 'Sale', cambiada: 'Cambia' } as const;
</script>

{#snippet lineasDe(v: VersionTrabajo)}
  <div class="tabla-ancha">
    <table>
      <thead>
        <tr>
          <th>Qué</th><th>Cantidad</th>{#if hoja !== 'cliente'}<th>Precio</th><th>Importe</th>{/if}
        </tr>
      </thead>
      <tbody>
        {#each capitulos(v.lineas) as k (k.nombre)}
          {#if k.nombre || hoja === 'resumen'}
            <tr class="capitulo">
              <td colspan={hoja === 'cliente' ? 2 : 3}><strong>{k.nombre || 'Sin capítulo'}</strong></td>
              {#if hoja !== 'cliente'}<td><strong>{euros(k.total)}</strong></td>{/if}
            </tr>
          {/if}
          {#if hoja !== 'resumen'}
            {#each k.lineas as l, i (i)}
              <tr>
                <td>
                  {l.concepto}
                  {#if hoja === 'todo'}
                    <span class="sub">
                      {CLASES_LINEA[l.clase]}{l.unidad_version ? `, versión ${l.unidad_version}` : ''}
                    </span>
                  {/if}
                </td>
                <td>{numero(l.cantidad, 4)} {l.unidad}</td>
                {#if hoja !== 'cliente'}
                  <td>
                    {#if l.precio === null}<span class="chapa aviso">Falta</span>{:else}{euros(l.precio)}{/if}
                  </td>
                  <td>{l.importe === null ? '' : euros(l.importe)}</td>
                {/if}
              </tr>
            {/each}
          {/if}
        {/each}
      </tbody>
    </table>
  </div>
  {@const t = v.totales}
  {@const base = t.lineas - t.descuento}
  <dl class="cuentas">
    {#if hoja !== 'cliente'}
      <div>
        <dt>Suma</dt>
        <dd>{euros(t.lineas)}</dd>
      </div>
      {#if v.descuento}
        <div>
          <dt>Descuento, {numero(v.descuento)} % de {euros(t.lineas)}</dt>
          <dd>−{euros(t.descuento)}</dd>
        </div>
      {/if}
      {#if v.indirectos}
        <div>
          <dt>Gastos indirectos, {numero(v.indirectos)} % de {euros(base)}</dt>
          <dd>{euros(t.indirectos)}</dd>
        </div>
      {/if}
      {#if v.imprevistos}
        <div>
          <dt>Imprevistos, {numero(v.imprevistos)} % de {euros(base)}</dt>
          <dd>{euros(t.imprevistos)}</dd>
        </div>
      {/if}
      <div class="suma">
        <dt>Coste</dt>
        <dd>{euros(t.coste)}</dd>
      </div>
      {#if v.margen}
        <div>
          <dt>Margen, {numero(v.margen)} % de {euros(t.coste)}</dt>
          <dd>{euros(t.margen)}</dd>
        </div>
      {/if}
    {/if}
    {#if v.margen || hoja === 'cliente'}<div class="suma">
        <dt>Precio</dt>
        <dd>{euros(t.precio)}</dd>
      </div>{/if}
    {#if v.impuesto}
      <div>
        <dt>Impuestos, {numero(v.impuesto)} % de {euros(t.precio)}</dt>
        <dd>{euros(t.impuesto)}</dd>
      </div>
      <div class="suma">
        <dt>Total</dt>
        <dd>{euros(t.total)}</dd>
      </div>
    {/if}
  </dl>
{/snippet}

{#if editando && x}
  <FormTrabajo
    trabajo={x}
    alGuardar={() => {
      editando = false;
      elegida = 0;
      void leer();
    }}
    alCancelar={() => (editando = false)}
  />
{:else}
  <p class="no-imprimir"><a href={resolve('/costes/trabajos')}>← Presupuestos de trabajos</a></p>
  <Cargando promesa={carga}>
    {#if x}
      {@const t = x}
      {@const v = t.versiones.find((w) => w.version === elegida) ?? t.versiones[0]!}
      {@const ultima = v === t.versiones[0]}
      {@const aprobada = t.versiones.find((w) => w.estado === 'aprobado')}
      {@const anterior = t.versiones.find((w) => w.version < v.version && w.estado !== 'rechazado')}
      <h1>{t.nombre}</h1>
      <p>
        {#if t.cancelado}<span class="chapa gris">Cancelado</span>
        {:else}<span class="chapa {ESTADOS_TRABAJO[v.estado].tono}">{ESTADOS_TRABAJO[v.estado].nombre}</span>{/if}
        {#if t.activo_id}
          <a href={resolve('/activos/[id]', { id: String(t.activo_id) })}>{t.activo_codigo}</a> · {t.activo_nombre}
        {/if}
        {#if t.orden_id}
          · <a href={resolve('/ordenes/[id]', { id: String(t.orden_id) })}>Orden {t.orden_id}</a>
        {/if}
      </p>
      {#if t.cancelado}<p class="muted">Cancelado el {fecha(t.cancelado)}: «{t.cancelado_motivo}»</p>{/if}
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}

      {#if haciendo}
        {@const h = TEXTOS[haciendo]}
        <form class="hacer" onsubmit={(e) => hacer(e, v)}>
          <label>{h.pide}<input required maxlength={haciendo === 'copiar' ? 160 : 300} bind:value={texto} /></label>
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado}>{h.boton}</button>
            <button class="btn sutil" type="button" onclick={() => (haciendo = null)}>Volver</button>
          </div>
        </form>
      {:else}
        <p class="fila no-imprimir">
          {#if !t.cancelado && ultima}
            {#if v.estado === 'revision'}
              {#if aprueba && !mia(v)}
                <button
                  class="btn primario"
                  type="button"
                  disabled={form.ocupado}
                  onclick={() => void decidir(v, 'aprobar')}
                >
                  Aprobar
                </button>
                <button class="btn" type="button" onclick={() => abrir('rechazar')}>Rechazar</button>
              {/if}
              {#if gestiona}
                <button
                  class="btn sutil"
                  type="button"
                  disabled={form.ocupado}
                  onclick={() => void decidir(v, 'retirar')}
                >
                  Retirarlo para cambiarlo
                </button>
              {/if}
            {:else if gestiona}
              {#if v.estado === 'borrador'}
                <button
                  class="btn primario"
                  type="button"
                  disabled={form.ocupado || v.totales.sin_precio > 0}
                  onclick={() => void enviar()}
                >
                  Mandar a aprobar
                </button>
              {/if}
              <button class="btn" type="button" onclick={() => (editando = true)}>Cambiar</button>
            {/if}
          {/if}
          {#if gestiona}
            <button class="btn sutil" type="button" onclick={() => abrir('copiar')}>Hacer otro igual</button>
            {#if !t.cancelado}
              <button class="btn sutil" type="button" onclick={() => abrir('cancelar')}>Cancelarlo</button>
            {/if}
          {/if}
        </p>
      {/if}

      {#if t.real && aprobada && hoja !== 'cliente'}
        <p>
          Aprobado {euros(aprobada.totales.coste)}. {t.real.terminada ? 'Ha costado' : 'De momento lleva gastados'}
          <strong>{euros(t.real.coste)}</strong>{#if t.real.coste > aprobada.totales.coste}
            <span class="chapa alerta">{euros(t.real.coste - aprobada.totales.coste)} de más</span>{/if}
        </p>
      {/if}
      {#if v.estado === 'revision' && !v.primera_por && mia(v)}
        <p class="muted">Lo tiene que aprobar otra persona.</p>
      {/if}
      {#if v.primera_por && v.estado === 'revision'}
        <p class="muted">Ya lo ha aprobado {v.primera_por}. Falta otra persona.</p>
      {/if}
      {#if v.totales.sin_precio}
        <p class="muted">
          {v.totales.sin_precio === 1 ? 'Hay una línea sin precio' : `Hay ${v.totales.sin_precio} líneas sin precio`}:
          la suma se queda corta.
        </p>
      {/if}

      <div class="fila no-imprimir">
        {#if t.versiones.length > 1}
          <select aria-label="Versión" value={v.version} onchange={(e) => (elegida = Number(e.currentTarget.value))}>
            {#each t.versiones as w (w.id)}
              <option value={w.version}>Versión {w.version}, {ESTADOS_TRABAJO[w.estado].nombre.toLowerCase()}</option>
            {/each}
          </select>
        {/if}
        <select aria-label="Qué se enseña" bind:value={hoja}>
          <option value="todo">Con todo el detalle</option>
          <option value="resumen">Solo los capítulos</option>
          <option value="cliente">Para el cliente, sin los costes</option>
        </select>
        <button class="btn sutil" type="button" onclick={() => window.print()}>
          <Icono nombre="printer" tamano={15} />Imprimir
        </button>
        <button class="btn sutil" type="button" onclick={() => descargar(t, v)}>Descargar</button>
      </div>
      {@render lineasDe(v)}
      <p class="muted">
        Versión {v.version}, del {fecha(v.creado)}{#if hoja !== 'cliente'}{v.creado_por
            ? `, de ${v.creado_por}`
            : ''}.{#if v.decidido}
            {ESTADOS_TRABAJO[v.estado === 'rechazado' ? 'rechazado' : 'aprobado'].nombre} el {fechaHora(
              v.decidido,
            )}{v.decidido_por ? ` por ${v.decidido_por}` : ''}{v.decision ? `: «${v.decision}»` : ''}.{/if}{/if}
      </p>
      {#if anterior && hoja !== 'cliente'}
        {@const d = diferencias(anterior.lineas, v.lineas)}
        <section class="no-imprimir">
          <h2>Qué cambia desde la versión {anterior.version}</h2>
          {#if v.motivo}<p>«{v.motivo}»</p>{/if}
          <p>El coste pasa de {euros(anterior.totales.coste)} a {euros(v.totales.coste)}.</p>
          {#if d.length}
            <ul>
              {#each d as c, i (i)}
                <li>
                  {QUE[c.que]}: {c.concepto}{c.que === 'cambiada'
                    ? `, de ${euros(c.antes)} a ${euros(c.despues)}`
                    : `, ${euros(c.antes ?? c.despues)}`}
                </li>
              {/each}
            </ul>
          {/if}
        </section>
      {/if}
    {/if}
  </Cargando>
{/if}

<style>
  .fila {
    flex-wrap: wrap;
  }
  .fila select {
    width: auto;
    max-width: 100%;
  }
  .tabla-ancha {
    margin: 12px 0;
  }
  .capitulo td {
    background: var(--panel-2);
  }
  .cuentas {
    display: grid;
    gap: 4px;
    max-width: 480px;
    margin: 0 0 16px auto;
  }
  .cuentas div {
    display: flex;
    justify-content: space-between;
    gap: 16px;
  }
  .cuentas dd {
    margin: 0;
    white-space: nowrap;
  }
  .suma {
    border-top: 1px solid var(--border);
    font-weight: 600;
  }
  .hacer {
    display: grid;
    gap: 12px;
    max-width: 520px;
    margin: 12px 0;
  }
  .hacer label {
    display: grid;
    gap: 4px;
  }
</style>
