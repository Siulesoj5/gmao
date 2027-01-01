<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import Adjuntos from '#lib/features/adjuntos/Adjuntos.svelte';
  import {
    comoVa,
    DECISIONES_CONTROL,
    type FichaControl,
    loMedido,
    RESULTADOS_CONTROL,
  } from '#lib/features/calidad/controles.ts';
  import PiezaControl from '#lib/features/calidad/PiezaControl.svelte';
  import SubirMedidas from '#lib/features/calidad/SubirMedidas.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaHora, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Un control: qué piezas se miran, lo que se mide en cada una y qué se decide. */
  const sesion = leerSesion();
  const params = $derived({ id: Number(page.params.id) });
  let ficha = $state.raw<FichaControl | null>(null);
  let abierta = $state<number | null>(null);
  const leer = async () => {
    const x = await api('GET', '/api/controles/{id}', { params });
    // Al acabar una pieza se abre la siguiente que falta.
    const falta = (p: number) => medidas(x, p).length < x.caracteristicas.length;
    if (abierta === null || !falta(abierta)) abierta = x.piezas.find(falta) ?? abierta ?? x.piezas[0]!;
    ficha = x;
  };
  const carga = $derived((void params, leer()));
  const form = new EstadoForm();
  let decision = $state<keyof typeof DECISIONES_CONTROL>('rechazado');
  let aceptada = $state<number | null>(null);
  let motivo = $state('');
  let abrir = $state(true);
  let anulando = $state(false);
  const hacer = (que: () => Promise<unknown>) =>
    form.run(async () => {
      await que();
      avisos.ok('Hecho');
      [motivo, anulando] = ['', false];
      await leer();
    });
  const terminar = () => hacer(() => api('POST', '/api/controles/{id}/terminar', { params }));
  const otraTanda = () => hacer(() => api('POST', '/api/controles/{id}/otra-tanda', { params }));
  function decidir(e: SubmitEvent, x: FichaControl) {
    e.preventDefault();
    void hacer(() =>
      api('POST', '/api/controles/{id}/decidir', {
        params,
        body: {
          ...{ decision, motivo: motivo.trim(), abrir_no_conformidad: x.resultado !== 'conforme' && abrir },
          ...(decision === 'parcial' ? { aceptada } : {}),
        },
      }),
    );
  }
  function anular(e: SubmitEvent) {
    e.preventDefault();
    void hacer(() => api('POST', '/api/controles/{id}/anular', { params, body: { motivo: motivo.trim() } }));
  }
  /** Una vez decidido, sus archivos son la prueba y no se cambian. */
  const abiertos = (x: FichaControl) => x.estado === 'abierto' || x.estado === 'por_decidir';
  const medidas = (x: FichaControl, pieza: number) => x.medidas.filter((m) => m.pieza === pieza);
  const estadoPieza = (x: FichaControl, pieza: number) => {
    const suyas = medidas(x, pieza);
    if (suyas.some((m) => m.resultado === 'no_conforme')) return RESULTADOS_CONTROL.no_conforme;
    if (suyas.length < x.caracteristicas.length)
      return { nombre: suyas.length ? 'A medias' : 'Sin mirar', tono: 'gris' };
    return suyas.some((m) => m.resultado === 'indeterminado')
      ? RESULTADOS_CONTROL.indeterminado
      : RESULTADOS_CONTROL.conforme;
  };
</script>

<p><a href={resolve('/controles')}>← Controles</a></p>
<Cargando promesa={carga}>
  {#if ficha}
    {@const x = ficha}
    {@const va = comoVa(x)}
    <h1>{x.plan}</h1>
    <p>
      <span class="chapa {va.tono}">{va.nombre}</span>
      {#if x.resultado && x.estado !== 'anulado'}
        <span class="chapa {RESULTADOS_CONTROL[x.resultado].tono}">
          Ha salido: {RESULTADOS_CONTROL[x.resultado].nombre.toLowerCase()}
        </span>
      {/if}
      N.º {x.referencia} ·
      {#if x.orden_id}
        <a href={resolve('/ordenes/[id]', { id: String(x.orden_id) })}>Orden {x.orden_id}</a>, {x.activo}
      {:else}
        <a href={resolve('/almacen/pedidos/[id]', { id: String(x.pedido_id) })}>Pedido {x.pedido_id}</a>, {x.repuesto}
      {/if}
    </p>
    {#if x.instrucciones}<p class="texto">{x.instrucciones}</p>{/if}
    <p class="muted">
      {x.piezas.length === Math.ceil(x.cantidad)
        ? x.piezas.length === 1
          ? 'Hay una y se mira.'
          : `Se miran las ${x.piezas.length}.`
        : `De ${numero(x.cantidad)} se miran ${x.piezas.length}, elegidas al azar${x.admite ? `. Se admiten ${x.admite} ${x.cuenta === 'fallos' ? 'fallos' : 'mal'}` : ''}. Cuéntalas en el orden en que estén y coge las que salen aquí.`}
      {#if x.etapas.length > 1}
        Es la tanda {x.etapa + 1} de {x.etapas.length}, contando todas juntas{x.etapa < x.etapas.length - 1
          ? `: con ${x.etapas[x.etapa]!.re} o más ya no vale, y entre medias se miran más`
          : ''}.
      {/if}
      {x.lote ? `Lote ${x.lote}.` : ''}
      {#if x.repite_id}
        Repite el <a href={resolve('/controles/[id]', { id: String(x.repite_id) })}>control {x.repite_id}</a>: {x.repite_motivo}
      {/if}
    </p>

    {#if x.estado === 'abierto'}
      <section class="paso">
        {#if x.resumen.resultado}
          <strong>
            {x.resumen.resultado === 'conforme'
              ? 'Está todo medido y ha salido bien.'
              : x.resumen.resultado === 'no_conforme'
                ? 'No sale bien. Al terminar, quien planifica decide qué se hace.'
                : 'Con lo medido no se sabe si vale. Al terminar, lo decide quien planifica.'}
          </strong>
        {:else if x.resumen.sigue}
          <strong>
            {x.resumen.malas === 1 ? 'Ha salido' : 'Han salido'}
            {x.resumen.malas}
            {x.cuenta !== 'fallos' ? 'mal' : x.resumen.malas === 1 ? 'fallo' : 'fallos'}: ni se acepta ni se rechaza
            todavía.
          </strong>
          {#if x.puede_medir}
            <div class="fila">
              <button class="btn primario" type="button" disabled={form.ocupado} onclick={otraTanda}>
                Mirar otras {x.etapas[x.etapa + 1]!.n}
              </button>
            </div>
          {/if}
        {:else}
          <strong>
            {x.resumen.faltan === 1 ? 'Falta 1 medida' : `Faltan ${x.resumen.faltan} medidas`}.
          </strong>
        {/if}
        <div class="fila">
          {#if x.puede_medir && x.resumen.resultado}
            <button class="btn primario" type="button" disabled={form.ocupado} onclick={terminar}>Terminar</button>
          {/if}
          {@render botonAnular(x)}
        </div>
        {@render formAnular()}
      </section>
    {:else if x.estado === 'por_decidir'}
      <section class="paso">
        {#if x.puede_decidir}
          <form onsubmit={(e) => decidir(e, x)}>
            <label>
              Qué se hace
              <select bind:value={decision}>
                {#each Object.entries(DECISIONES_CONTROL) as [k, d] (k)}
                  {#if k !== 'aceptado' || x.resultado === 'conforme'}<option value={k}>{d.nombre}</option>{/if}
                {/each}
              </select>
            </label>
            {#if decision === 'parcial'}
              <label>
                Cuántas se aceptan, de {numero(x.cantidad)}
                <input type="number" min="0" step="any" max={x.cantidad} required bind:value={aceptada} />
              </label>
            {/if}
            <label>
              {decision === 'aceptado' ? 'Comentario, si hace falta' : 'Por qué, y hasta dónde vale'}
              <textarea required={decision !== 'aceptado'} maxlength="1000" bind:value={motivo}></textarea>
            </label>
            {#if x.resultado !== 'conforme'}
              <label class="marca"><input type="checkbox" bind:checked={abrir} /> Abrir una no conformidad</label>
            {/if}
            <div class="fila">
              <button class="btn primario" disabled={form.ocupado}>Guardar</button>
            </div>
          </form>
        {:else}
          <strong>
            {x.visto_bueno && x.resultado === 'conforme'
              ? 'Falta que lo dé por bueno otra persona que planifique.'
              : 'Quien planifica tiene que decidir qué se hace.'}
          </strong>
        {/if}
        <div class="fila">{@render botonAnular(x)}</div>
        {@render formAnular()}
      </section>
    {:else}
      <section class="paso">
        <strong>
          {x.estado === 'anulado'
            ? 'Anulado'
            : `${va.nombre}${x.decision === 'parcial' ? `: ${numero(x.aceptada)} de ${numero(x.cantidad)}` : ''}`}
        </strong>
        {#if x.motivo}<p class="texto">{x.motivo}</p>{/if}
        <p class="muted">{x.decidido_por ?? ''}{x.decidido ? ` · ${fechaHora(x.decidido)}` : ''}</p>
        {#if x.no_conformidad_id}
          <a href={resolve('/no-conformidades/[id]', { id: String(x.no_conformidad_id) })}>
            No conformidad {x.no_conformidad_id}
          </a>
        {/if}
      </section>
    {/if}
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}

    {#if x.puede_medir && x.resumen.faltan}<SubirMedidas ficha={x} alCambiar={leer} />{/if}
    {#each x.piezas as p (p)}
      {@const e = estadoPieza(x, p)}
      <details
        open={abierta === p}
        ontoggle={(ev) => {
          if (ev.currentTarget.open) abierta = p;
          else if (abierta === p) abierta = null;
        }}
      >
        <summary>Pieza {p} <span class="chapa {e.tono}">{e.nombre}</span></summary>
        <PiezaControl ficha={x} pieza={p} alCambiar={leer} />
      </details>
    {/each}

    <Adjuntos
      entidad="control"
      id={x.id}
      yo={sesion.yo!.id}
      puedeSubir={abiertos(x) &&
        (sesion.puede('ordenes.ejecutar') || sesion.puede('ordenes.planificar') || sesion.puede('almacen.gestionar'))}
      puedeFirmar={sesion.puede('ordenes.planificar')}
      puedeBorrarTodo={abiertos(x) && sesion.puede('ordenes.planificar')}
    />

    {#if x.corregidas.length}
      <h2>Lo que se corrigió</h2>
      <ul>
        {#each x.corregidas as m (m.id)}
          {@const c = x.caracteristicas.find((k) => k.clave === m.clave)!}
          <li>
            Pieza {m.pieza}, {c.nombre}: ponía {loMedido(c, m)}
            <span class="muted">({m.usuario ?? ''} · {fechaHora(m.creado)})</span>
          </li>
        {/each}
      </ul>
    {/if}
    <p class="muted">Se mide con la versión {x.version} del plan de control.</p>
  {/if}
</Cargando>

{#snippet botonAnular(x: FichaControl)}
  {#if x.puede_anular && !anulando}
    <button class="btn sutil" type="button" onclick={() => (anulando = true)}>Se empezó por error</button>
  {/if}
{/snippet}
{#snippet formAnular()}
  {#if anulando}
    <form onsubmit={anular}>
      <label>Por qué se anula <input required maxlength="500" bind:value={motivo} /></label>
      <div class="fila">
        <button class="btn primario" disabled={form.ocupado}>Anular el control</button>
        <button class="btn sutil" type="button" onclick={() => (anulando = false)}>Volver</button>
      </div>
    </form>
  {/if}
{/snippet}

<style>
  .paso {
    padding: 14px 16px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--hoja);
    margin-bottom: 16px;
  }
  .paso p {
    margin: 6px 0;
  }
  .texto {
    white-space: pre-line;
  }
  form {
    display: grid;
    gap: 12px;
    max-width: 560px;
  }
  form label:not(.marca) {
    display: grid;
    gap: 4px;
  }
  .fila {
    margin-top: 10px;
  }
  details {
    border-bottom: 1px solid var(--border);
    padding: 12px 0;
  }
  summary {
    cursor: pointer;
    font-weight: 600;
    margin-bottom: 10px;
  }
</style>
