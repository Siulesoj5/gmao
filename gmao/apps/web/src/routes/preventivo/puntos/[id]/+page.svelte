<script lang="ts">
  import Icono from '#lib/features/marco/Icono.svelte';
  import Correcciones from '#lib/features/ordenes/Correcciones.svelte';
  import SelectorInstrumento from '#lib/features/instrumentos/SelectorInstrumento.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import FormPunto from '#lib/features/preventivo/FormPunto.svelte';
  import GraficaPunto from '#lib/features/preventivo/GraficaPunto.svelte';
  import { NIVELES } from '#lib/features/preventivo/etiquetas.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { conFicha } from '#lib/features/usuarios/ficha-breve.svelte.ts';

  /**
   * Un punto de medida del preventivo basado en la condición: la gráfica de sus medidas con los umbrales y la
   * tendencia, apuntar una medida nueva (si pasa la alarma o la tendencia llegará pronto, se crea la orden) y la
   * lista de medidas.
   */
  const sesion = leerSesion();
  const gestiona = sesion.puede('preventivo.gestionar');
  const mide = sesion.puede('preventivo.medir');
  const id = $derived(Number(page.params.id));
  let version = $state(0);
  const punto = $derived.by(() => {
    void version;
    return api('GET', '/api/puntos/{id}', { params: { id } });
  });
  let editando = $state(false);

  const hoy = fechaLocal();
  let valor = $state<number | null>(null);
  let dia = $state(hoy);
  let comentario = $state('');
  let instrumento_id = $state(0);
  const form = new EstadoForm();

  function medir(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const r = await api('POST', '/api/puntos/{id}/lecturas', {
        params: { id },
        body: { valor: valor ?? 0, fecha: dia, comentario, instrumento_id: instrumento_id || null },
      });
      avisos.ok(
        r.orden_id
          ? `Medida guardada (${NIVELES[r.nivel].nombre.toLowerCase()}): se ha creado la orden ${r.orden_id}`
          : `Medida guardada (${NIVELES[r.nivel].nombre.toLowerCase()})`,
      );
      valor = null;
      comentario = '';
      version++;
    });
  }

  // Una medida mal apuntada se corrige diciendo por qué, y queda lo que ponía.
  const arreglo = new EstadoForm();
  let corrige = $state<{ id: number; valor: number; fecha: string; motivo: string } | null>(null);
  function corregir(quitar: boolean) {
    const x = corrige!;
    void arreglo.run(async () => {
      if (!x.motivo.trim()) throw new Error('Di por qué se corrige');
      const r = await api('PUT', '/api/puntos/{id}/lecturas/{lectura}', {
        params: { id, lectura: x.id },
        body: quitar
          ? { quitar, motivo: x.motivo.trim() }
          : { valor: x.valor, fecha: x.fecha, motivo: x.motivo.trim() },
      });
      const hecho = quitar ? 'Medida quitada' : 'Medida corregida';
      avisos.ok(r.orden_id ? `${hecho}. Este punto tiene abierta la orden ${r.orden_id}: mírala` : hecho);
      corrige = null;
      version++;
    });
  }
</script>

<p><a href="{resolve('/preventivo')}?vista=condicion">← Planes por condición</a></p>
<Cargando promesa={punto}>
  {#snippet children(p)}
    {#if editando}
      <FormPunto
        punto={p}
        alGuardar={() => {
          editando = false;
          version++;
        }}
        alCancelar={() => (editando = false)}
      />
    {:else}
      <h1>{p.nombre}</h1>
      <div class="fila">
        <span class="muted">
          <a href={resolve('/activos/[id]', { id: String(p.activo_id) })}>{p.activo_codigo}</a> · {p.activo_nombre}
          {#if p.elemento}
            · {p.elemento}{/if}
        </span>
        <span class="chapa {NIVELES[p.nivel].tono}">{NIVELES[p.nivel].nombre}</span>
        {#if !p.activo}<span class="chapa">Fuera de uso</span>{/if}
        {#if p.orden_abierta}
          <a href={resolve('/ordenes/[id]', { id: String(p.orden_abierta) })}>Orden abierta {p.orden_abierta}</a>
        {/if}
      </div>

      <div class="cifras">
        <div>
          <span class="grande" class:vacia={p.ultimo_valor === null}>
            {p.ultimo_valor === null ? 'Sin medidas' : numero(p.ultimo_valor)}
          </span>
          {p.unidad} última medida
        </div>
        <div>
          <span class="grande" class:vacia={p.pendiente_dia === null}>
            {p.pendiente_dia === null ? 'Sin datos' : numero(p.pendiente_dia * 30, 3)}
          </span>
          {p.unidad} al mes de tendencia
        </div>
        <div class:alerta={p.fecha_alarma_prevista !== null}>
          <span class="grande">{fecha(p.fecha_alarma_prevista)}</span> alarma prevista
        </div>
        <div class:alerta={p.toca_medir}>
          <span class="grande">{p.toca_medir ? 'Hoy' : fecha(p.proxima_medida)}</span> próxima medida
        </div>
      </div>

      {#if p.por_confirmar}
        <p class="alerta" role="status">
          Está en alarma, pero la orden se crea con {p.muestras} medidas seguidas: falta{p.por_confirmar === 1
            ? ' una'
            : `n ${p.por_confirmar}`}.
        </p>
      {/if}
      {#if p.sin_medir_desde}
        <p class="alerta" role="status">
          No llega ninguna medida desde el {fecha(p.sin_medir_desde)}: lo que dice este punto puede no ser verdad ya.
        </p>
      {/if}

      <GraficaPunto
        lecturas={p.lecturas}
        unidad={p.unidad}
        valorAlerta={p.valor_alerta}
        valorAlarma={p.valor_alarma}
        alertaContraria={p.alerta_contraria}
        alarmaContraria={p.alarma_contraria}
        tendencia={p.tendencia}
        fechaAlarma={p.fecha_alarma_prevista}
      />

      <dl class="rejilla datos">
        <div>
          <dt>Magnitud</dt>
          <dd>{p.magnitud_nombre} ({p.unidad})</dd>
        </div>
        <div>
          <dt>Empeora cuando</dt>
          <dd>{p.sentido === 'sube' ? 'sube' : 'baja'}</dd>
        </div>
        <div>
          <dt>Alerta</dt>
          <dd>{p.valor_alerta === null ? '—' : `${numero(p.valor_alerta)} ${p.unidad}`}</dd>
        </div>
        <div>
          <dt>Alarma</dt>
          <dd>{numero(p.valor_alarma)} {p.unidad}</dd>
        </div>
        {#if p.alarma_contraria !== null}
          <div>
            <dt>Si {p.sentido === 'sube' ? 'baja' : 'sube'}</dt>
            <dd>
              {p.alerta_contraria === null ? '' : `alerta ${numero(p.alerta_contraria)}, `}alarma {numero(
                p.alarma_contraria,
              )}
              {p.unidad}
            </dd>
          </div>
        {/if}
        <div>
          <dt>Crea la orden</dt>
          <dd>{p.muestras === 1 ? 'con la primera medida en alarma' : `con ${p.muestras} seguidas en alarma`}</dd>
        </div>
        <div>
          <dt>Se mide cada</dt>
          <dd>{p.frecuencia_dias} días</dd>
        </div>
        <div>
          <dt>Antelación de la orden predictiva</dt>
          <dd>{p.antelacion_dias} días</dd>
        </div>
        <div>
          <dt>Especialidad</dt>
          <dd>{p.especialidad || 'Cualquiera'}</dd>
        </div>
      </dl>
      {#if p.limites_antes.length}
        <details>
          <summary>Límites que tuvo antes</summary>
          <ul>
            {#each p.limites_antes.toReversed() as x, i (i)}
              <li>
                Hasta el {fecha(x.hasta)}: {x.valor_alerta === null ? '' : `alerta ${numero(x.valor_alerta)}, `}alarma
                {numero(x.valor_alarma)}
                {p.unidad}{x.alarma_contraria === null
                  ? ''
                  : ` y ${numero(x.alarma_contraria)} por el otro lado`}{x.sentido === p.sentido
                  ? ''
                  : x.sentido === 'sube'
                    ? ', empeoraba al subir'
                    : ', empeoraba al bajar'}.
                <span class="muted">{x.motivo}{x.usuario ? ` (${x.usuario})` : ''}</span>
              </li>
            {/each}
          </ul>
        </details>
      {/if}
      {#if p.instrucciones}<p class="instrucciones">{p.instrucciones}</p>{/if}
      {#if gestiona && !editando}
        <p><button class="btn" type="button" onclick={() => (editando = true)}>Cambiar el punto</button></p>
      {/if}
      <p class="muted nota">
        La tendencia es la recta de mínimos cuadrados de las medidas desde la última intervención (hasta 20), con tres
        como mínimo. Se prolonga hasta el umbral de alarma para estimar cuándo se llegará (ISO 13381-1:2015).
      </p>

      {#if mide && p.activo}
        <h2>Apuntar una medida</h2>
        <form class="formulario" onsubmit={medir}>
          <div class="rejilla">
            <label class="campo">
              <span><Icono nombre="ruler" tamano={16} />Valor ({p.unidad})</span>
              <input placeholder="Obligatorio" type="number" step="any" required bind:value={valor} />
            </label>
            <label class="campo">
              <span><Icono nombre="calendar" tamano={16} />Fecha</span><CampoFecha
                required
                max={hoy}
                bind:value={dia}
              />
            </label>
            <label class="campo">
              <span><Icono nombre="message-square" tamano={16} />Comentario</span><input
                placeholder="Añadir"
                maxlength="300"
                bind:value={comentario}
              />
            </label>
            <SelectorInstrumento magnitud={p.magnitud} bind:valor={instrumento_id} />
          </div>
          {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
          <div><button class="btn primario" disabled={form.ocupado}>Guardar la medida</button></div>
        </form>
      {/if}

      <h2>Medidas</h2>
      {#if corrige}
        <form
          class="corregir"
          onsubmit={(e) => {
            e.preventDefault();
            corregir(false);
          }}
        >
          <strong>Corregir una medida</strong>
          <div class="fila">
            <label>Día <CampoFecha max={hoy} required bind:value={corrige.fecha} /></label>
            <label>Valor ({p.unidad}) <input type="number" step="any" required bind:value={corrige.valor} /></label>
          </div>
          <label>Por qué se corrige <input required maxlength="300" bind:value={corrige.motivo} /></label>
          <div class="fila">
            <button class="btn primario" disabled={arreglo.ocupado}>Guardar</button>
            <button class="btn" type="button" disabled={arreglo.ocupado} onclick={() => corregir(true)}>
              Quitarla
            </button>
            <button class="btn sutil" type="button" onclick={() => (corrige = null)}>Cancelar</button>
          </div>
        </form>
      {/if}
      {#if arreglo.error}<p class="error" role="alert">{arreglo.error}</p>{/if}
      <table>
        <thead>
          <tr><th>Fecha</th><th class="num">Valor</th><th>Nivel</th><th>Quién</th><th>Comentario</th><th></th></tr>
        </thead>
        <tbody>
          {#each [...p.lecturas].sort((x, y) => y.fecha.localeCompare(x.fecha) || y.id - x.id) as l (l.id)}
            <tr>
              <td>
                {fecha(l.fecha)}
                {#if l.en_duda}<span class="chapa alerta">En duda</span>{/if}
              </td>
              <td class="num">{numero(l.valor)} {p.unidad}</td>
              <td><span class="chapa {NIVELES[l.nivel].tono}">{NIVELES[l.nivel].nombre}</span></td>
              <td><span {...conFicha(l.usuario_id, l.usuario)}>{l.usuario ?? '—'}</span></td>
              <td>
                {l.comentario}
                {#if l.instrumento}<span class="muted">Con {l.instrumento}</span>{/if}
              </td>
              <td>
                {#if gestiona}
                  <button
                    class="btn sutil"
                    type="button"
                    disabled={arreglo.ocupado}
                    onclick={() => (corrige = { id: l.id, valor: l.valor, fecha: l.fecha, motivo: '' })}
                  >
                    Corregir
                  </button>
                {/if}
              </td>
            </tr>
          {:else}
            <tr><td colspan="6" class="muted">Todavía no hay medidas.</td></tr>
          {/each}
        </tbody>
      </table>
      <Correcciones lista={p.correcciones} />
    {/if}
  {/snippet}
</Cargando>

<style>
  .corregir {
    display: grid;
    gap: 10px;
    max-width: 560px;
    margin: 0 0 14px;
  }
  .corregir label {
    display: grid;
    gap: 4px;
  }
  .nota {
    font-size: 13px;
  }
  .instrucciones {
    white-space: pre-line;
  }
</style>
