<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import {
    CONDICIONES,
    type Inventario,
    type Linea,
    mensaje,
    noCuadra,
    RESOLUCIONES,
    RESULTADOS,
  } from '#lib/features/inventarios/etiquetas.ts';
  import SelectorUbicacion from '#lib/features/maestros/SelectorUbicacion.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { descargarCsv, fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Un inventario: apuntar lo que se ve, decidir lo que no cuadra y cerrarlo. */
  const sesion = leerSesion();
  const id = $derived(Number(page.params.id));
  const params = $derived({ id });
  const decide = sesion.puede('activos.editar');
  const apunta = decide || sesion.puede('ordenes.ejecutar');
  let inv = $state.raw<Inventario | null>(null);
  const leer = async () => {
    const i = await api('GET', '/api/inventarios/{id}', { params });
    // De uno cerrado se consulta el resultado; en uno abierto, lo que falta.
    if (!inv && i.estado === 'cerrado') ver = 'todas';
    inv = i;
  };
  const carga = $derived((void id, leer()));
  const form = new EstadoForm();
  let codigo = $state(page.url.searchParams.get('codigo') ?? '');
  let otroSitio = $state(0);
  let condicion = $state<Linea['condicion']>('');
  let nota = $state('');
  let ultimo = $state('');
  let ver = $state<'pendientes' | 'resolver' | 'todas'>('pendientes');
  let resolviendo = $state<Linea | null>(null);
  let que = $state<keyof typeof RESOLUCIONES>('investigar');
  let explicacion = $state('');
  let justificacion = $state('');
  let motivo = $state('');
  let campo = $state<HTMLInputElement>();

  const abierto = $derived(inv?.estado === 'abierto');
  const VISTAS = { pendientes: 'Sin mirar', resolver: 'Por resolver', todas: 'Todas' } as const;
  const visibles = $derived(
    (inv?.lineas ?? []).filter((l) =>
      ver === 'todas' ? true : ver === 'pendientes' ? l.resultado === null : noCuadra(l) && l.resolucion === null,
    ),
  );
  const accion = (f: () => Promise<unknown>) =>
    form.run(async () => {
      await f();
      await leer();
    });

  const comprobar = (cod: string, no_esta = false) =>
    accion(async () => {
      const r = await api('POST', '/api/inventarios/{id}/comprobar', {
        params,
        body: no_esta
          ? { codigo: cod, no_esta }
          : { codigo: cod, ubicacion_id: otroSitio || null, condicion, nota: nota.trim() },
      });
      ultimo = mensaje(r);
      if (no_esta) return;
      codigo = nota = condicion = '';
      campo?.focus();
    });
  function abrirResolver(l: Linea) {
    resolviendo = l;
    que = l.resultado === 'otro_sitio' && l.vista_id ? 'traslado' : 'investigar';
    explicacion = '';
  }
  const resolver = (e: SubmitEvent) => {
    e.preventDefault();
    void accion(async () => {
      await api('POST', '/api/inventarios/{id}/lineas/{linea}/resolver', {
        params: { id, linea: resolviendo!.id },
        body: { que, nota: explicacion.trim() },
      });
      resolviendo = null;
    });
  };
  const cerrar = (e: SubmitEvent) => {
    e.preventDefault();
    void accion(async () => {
      await api('POST', '/api/inventarios/{id}/cerrar', { params, body: { justificacion: justificacion.trim() } });
      avisos.ok('Inventario cerrado');
      ver = 'todas';
    });
  };
  const reabrir = (e: SubmitEvent) => {
    e.preventDefault();
    void accion(async () => {
      await api('POST', '/api/inventarios/{id}/reabrir', { params, body: { motivo: motivo.trim() } });
      motivo = '';
    });
  };
  const resultado = (l: Linea) => (l.resultado ? RESULTADOS[l.resultado].nombre : 'Sin mirar');
  const descargar = (i: Inventario) =>
    descargarCsv(
      `inventario-${i.id}.csv`,
      [
        ...['Código', 'Máquina', 'Prevista', 'Debería estar en', 'Resultado', 'Vista en', 'Cómo está', 'Nota'],
        ...['Quién la miró', 'Cuándo', 'Qué se decidió', 'Explicación', 'Quién lo decidió'],
      ],
      i.lineas.map((l) => [
        ...[l.codigo, l.nombre, l.prevista ? 'Sí' : 'No', l.esperada, resultado(l), l.vista, CONDICIONES[l.condicion]],
        ...[l.nota, l.comprobada_por, l.comprobada ? fechaHora(l.comprobada) : null],
        ...[l.resolucion ? RESOLUCIONES[l.resolucion] : null, l.resolucion_nota, l.resuelta_por],
      ]),
    );
</script>

<p><a href={resolve('/inventarios')}>← Inventarios</a></p>
<Cargando promesa={carga}>
  {#if inv}
    {@const r = inv.recuento}
    <h1>{inv.nombre}</h1>
    <p class="muted">
      {inv.alcance} · empezado el {fechaHora(inv.creado)}{inv.creado_por ? ` por ${inv.creado_por}` : ''}
      {#if inv.cerrado}<br />Cerrado el {fechaHora(inv.cerrado)}{inv.cerrado_por ? ` por ${inv.cerrado_por}` : ''}{/if}
    </p>
    {#if inv.estado === 'cerrado' && inv.justificacion}<p>Se cerró sin mirarlas todas: {inv.justificacion}</p>{/if}
    <p class="resumen">
      <span><b>{r.localizadas}</b> en su sitio</span>
      <span><b>{r.otro_sitio}</b> en otro sitio</span>
      <span><b>{r.no_localizadas}</b> no están</span>
      <span><b>{r.no_previstas}</b> que no se esperaban</span>
      <span><b>{r.pendientes}</b> sin mirar</span>
      <span class:alerta={r.por_resolver > 0}><b>{r.por_resolver}</b> por resolver</span>
    </p>

    {#if abierto && apunta}
      <form
        class="apuntar"
        onsubmit={(e) => {
          e.preventDefault();
          void comprobar(codigo.trim());
        }}
      >
        <label>
          Código o etiqueta de la máquina que ves
          <input required maxlength="300" autocomplete="off" bind:value={codigo} bind:this={campo} />
        </label>
        <SelectorUbicacion bind:valor={otroSitio} etiqueta="Dónde está" vacio="En su sitio" fijo />
        <label>
          Cómo está
          <select bind:value={condicion}>
            {#each Object.entries(CONDICIONES) as [v, n] (v)}<option value={v}>{n}</option>{/each}
          </select>
        </label>
        <label>Nota <input maxlength="300" bind:value={nota} /></label>
        <button class="btn primario" disabled={form.ocupado}>Apuntar</button>
      </form>
      {#if ultimo}<p class="panel" role="status">{ultimo}</p>{/if}
    {/if}
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}

    <div class="fila">
      <select aria-label="Qué se ve" bind:value={ver}>
        {#each Object.entries(VISTAS) as [v, n] (v)}<option value={v}>{n}</option>{/each}
      </select>
      <button class="btn" type="button" onclick={() => descargar(inv!)}>Descargar</button>
    </div>
    {#if visibles.length}
      <div class="tabla-ancha">
        <table>
          <thead>
            <tr><th>Máquina</th><th>Debería estar en</th><th>Resultado</th><th>Decisión</th><th></th></tr>
          </thead>
          <tbody>
            {#each visibles as l (l.id)}
              <tr>
                <td>
                  <a href={resolve('/activos/[id]', { id: String(l.activo_id) })}>{l.codigo}</a> · {l.nombre}
                  {#if l.de_baja}<span class="chapa gris">De baja</span>{/if}
                </td>
                <td>{l.esperada || '—'}</td>
                <td>
                  <span class="chapa {l.resultado ? RESULTADOS[l.resultado].tono : 'gris'}">{resultado(l)}</span>
                  {#if !l.prevista}<span class="chapa aviso">No se esperaba</span>{/if}
                  {#if l.resultado === 'otro_sitio'}<br />{l.vista || 'Sin ubicación'}{/if}
                  {#if l.condicion}<br />{CONDICIONES[l.condicion]}{/if}
                  {#if l.nota}<br /><span class="muted">{l.nota}</span>{/if}
                </td>
                <td>
                  {#if l.resolucion}
                    {RESOLUCIONES[l.resolucion]}
                    {#if l.resolucion_nota}<br /><span class="muted">{l.resolucion_nota}</span>{/if}
                  {:else}—{/if}
                </td>
                <td>
                  {#if abierto && l.resultado === null && apunta}
                    <button
                      class="btn sutil"
                      type="button"
                      disabled={form.ocupado}
                      onclick={() => comprobar(l.codigo, true)}
                    >
                      No está
                    </button>
                  {:else if abierto && decide && noCuadra(l) && l.resolucion !== 'traslado'}
                    <button class="btn" type="button" onclick={() => abrirResolver(l)}>Decidir</button>
                  {/if}
                </td>
              </tr>
              {#if resolviendo?.id === l.id}
                <tr>
                  <td colspan="5">
                    <form class="fila" onsubmit={resolver}>
                      <label>
                        Qué se hace
                        <select bind:value={que}>
                          {#if l.resultado === 'otro_sitio' && l.vista_id && !l.de_baja}
                            <option value="traslado">Trasladarla a {l.vista}</option>
                          {/if}
                          <option value="investigar">Investigarlo</option>
                          <option value="baja">Proponer la baja</option>
                          <option value="correcta">Nada: está bien así</option>
                        </select>
                      </label>
                      <label>
                        {que === 'traslado' ? 'Nota' : 'Por qué'}
                        <input required={que !== 'traslado'} maxlength="300" bind:value={explicacion} />
                      </label>
                      <button class="btn primario" disabled={form.ocupado}>Guardar</button>
                      <button class="btn sutil" type="button" onclick={() => (resolviendo = null)}>Cancelar</button>
                    </form>
                    {#if que === 'baja'}
                      <p class="muted">No se da de baja sola: hay que hacerlo después en la ficha de la máquina.</p>
                    {/if}
                  </td>
                </tr>
              {/if}
            {/each}
          </tbody>
        </table>
      </div>
    {:else}<p class="muted">Ninguna.</p>{/if}

    {#if decide}
      {#if abierto}
        <h2>Cerrar el inventario</h2>
        {#if r.por_resolver}
          <p class="muted">Antes hay que decidir qué se hace con las que no cuadran.</p>
        {:else}
          <form class="fila" onsubmit={cerrar}>
            {#if r.pendientes}
              <label>
                Quedan {r.pendientes} sin mirar. Por qué se cierra así
                <input required maxlength="500" bind:value={justificacion} />
              </label>
            {/if}
            <button class="btn" disabled={form.ocupado}>Cerrar</button>
          </form>
        {/if}
      {:else}
        <form class="fila" onsubmit={reabrir}>
          <label>Volver a abrirlo. Por qué <input required maxlength="300" bind:value={motivo} /></label>
          <button class="btn" disabled={form.ocupado}>Abrir otra vez</button>
        </form>
      {/if}
    {/if}
  {/if}
</Cargando>

<style>
  td {
    white-space: normal;
  }
  .apuntar {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 2fr) minmax(0, 1fr) minmax(0, 2fr) auto;
    align-items: end;
    gap: 8px 12px;
    margin: 16px 0;
  }
  label,
  .apuntar :global(.campo) {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 4px;
    font-size: 13px;
    color: var(--muted);
    min-width: 0;
  }
  .apuntar :is(input, select) {
    width: 100%;
    min-width: 0;
  }
  .fila {
    align-items: end;
    flex-wrap: wrap;
  }
  @media (max-width: 900px) {
    .apuntar {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
