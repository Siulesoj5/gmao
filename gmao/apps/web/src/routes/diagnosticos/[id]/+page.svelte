<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Adjuntos from '#lib/features/adjuntos/Adjuntos.svelte';
  import { CONFIANZAS, RESULTADOS, TECNICAS } from '#lib/features/diagnosticos/vista.ts';
  import { NIVELES } from '#lib/features/preventivo/etiquetas.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaHora, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** El informe de un especialista, sus medidas y lo que se ha decidido. */
  type Ficha = Respuesta<'/api/diagnosticos/{id}'>;
  const sesion = leerSesion();
  const params = $derived({ id: Number(page.params.id) });
  let vez = $state(0);
  const ficha = $derived((void vez, api('GET', '/api/diagnosticos/{id}', { params })));
  const form = new EstadoForm();
  let que = $state<'nueva' | 'hay' | 'nada'>('nueva');
  let titulo = $state('');
  let prioridad = $state(3);
  let orden = $state(0);
  let motivo = $state('');
  let anulando = $state(false);

  const ordenes = (activo_id: number) =>
    api('GET', '/api/ordenes', { query: { activo_id } }).then((l) =>
      l.filter((o) => !['cerrada', 'cancelada'].includes(o.estado)),
    );
  const hacer = (f: () => Promise<unknown>) =>
    form.run(async () => {
      await f();
      avisos.ok('Guardado');
      [motivo, anulando] = ['', false];
      vez++;
    });
  function decidir(e: SubmitEvent) {
    e.preventDefault();
    const body =
      que === 'nada'
        ? { decision: 'nada' as const, motivo }
        : { decision: 'orden' as const, motivo, ...(que === 'hay' ? { orden_id: orden } : { titulo, prioridad }) };
    void hacer(() => api('POST', '/api/diagnosticos/{id}/decidir', { params, body }));
  }
  function anular(e: SubmitEvent) {
    e.preventDefault();
    void hacer(() => api('POST', '/api/diagnosticos/{id}/anular', { params, body: { motivo } }));
  }
  const como = (d: Ficha) =>
    [
      d.metodo,
      d.carga_pct === null ? '' : `al ${numero(d.carga_pct)} % de carga`,
      d.velocidad_rpm === null ? '' : `a ${numero(d.velocidad_rpm)} rpm`,
      d.condiciones,
      d.instrumento ? `con ${d.instrumento}` : '',
    ]
      .filter(Boolean)
      .join(', ');
</script>

<p class="migas"><a href={resolve('/diagnosticos')}>Informes de especialistas</a></p>
<Cargando promesa={ficha}>
  {#snippet children(d)}
    <div class="cabecera">
      <h1>{TECNICAS[d.tecnica]}</h1>
      <span class="chapa {RESULTADOS[d.resultado].tono}">{RESULTADOS[d.resultado].nombre}</span>
      {#if d.anulado}<span class="chapa gris">Anulado</span>{/if}
    </div>
    <p>
      <a href={resolve('/activos/[id]', { id: String(d.activo_id) })}>{d.activo}</a>, {fecha(d.fecha)}
      {#if d.especialista || d.proveedor}<span class="muted">
          · {[d.especialista, d.proveedor].filter(Boolean).join(', ')}
        </span>{/if}
    </p>
    {#if como(d)}<p class="muted">{como(d)}</p>{/if}
    {#if d.anulado}<p class="error">Anulado el {fechaHora(d.anulado)}: {d.anulado_motivo}</p>{/if}

    <h2>Qué se ha visto</h2>
    <p class="texto">{d.observacion}</p>
    {#if d.diagnostico}
      <h2>Qué se cree que pasa</h2>
      <p class="texto">{d.diagnostico}</p>
    {/if}
    {#if d.pronostico}
      <h2>Qué se espera que pase</h2>
      <p class="texto">{d.pronostico}</p>
      {#if d.horizonte_dias}<p class="muted">En unos {d.horizonte_dias} días desde la fecha del informe.</p>{/if}
    {/if}
    {#if d.confianza}<p class="muted">Confianza: {CONFIANZAS[d.confianza].toLowerCase()}.</p>{/if}
    {#if d.recomendacion}
      <h2>Qué recomienda</h2>
      <p class="texto">{d.recomendacion}</p>
    {/if}

    {#if d.medidas.length}
      <h2>Medidas</h2>
      <div class="tabla-ancha">
        <table>
          <thead>
            <tr>
              <th>Qué</th><th class="num">Valor</th><th class="num">La vez anterior</th><th class="num">Alerta</th>
              <th class="num">Alarma</th><th>Cómo está</th>
            </tr>
          </thead>
          <tbody>
            {#each d.medidas as m (m.id)}
              <tr>
                <td>
                  {#if m.punto_id}
                    <a href={resolve('/preventivo/puntos/[id]', { id: String(m.punto_id) })}>{m.nombre}</a>
                  {:else}{m.nombre}{/if}
                </td>
                <td class="num">{numero(m.valor)} {m.unidad}</td>
                <td class="num">{m.antes ? `${numero(m.antes.valor)} (${fecha(m.antes.fecha)})` : ''}</td>
                <td class="num">{numero(m.alerta)}</td>
                <td class="num">{numero(m.alarma)}</td>
                <td>
                  {#if m.nivel === 'sin_datos'}<span class="muted">Sin límites</span>
                  {:else}<span class="chapa {NIVELES[m.nivel].tono}">{NIVELES[m.nivel].nombre}</span>{/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}

    <Adjuntos
      entidad="diagnostico"
      id={d.id}
      yo={sesion.yo!.id}
      puedeSubir={sesion.puede('preventivo.medir') && !d.decidido && !d.anulado}
      puedeBorrarTodo={sesion.puede('preventivo.gestionar') && !d.decidido && !d.anulado}
    />

    {#if d.decidido}
      <h2>Qué se ha decidido</h2>
      <p>
        {#if d.orden_id}<a href={resolve('/ordenes/[id]', { id: String(d.orden_id) })}>Orden {d.orden_id}</a>.
        {:else if d.decision === 'orden'}Una orden que ya no existe.
        {:else}No se hace nada.{/if}
        {d.decision_motivo}
      </p>
      <p class="muted">{[d.decidido_por, fechaHora(d.decidido)].filter(Boolean).join(', ')}</p>
    {:else if d.puede_decidir}
      <h2>Qué se hace</h2>
      <form class="formulario" onsubmit={decidir}>
        <label class="campo">
          <span>Decisión</span>
          <select bind:value={que}>
            <option value="nueva">Abrir una orden</option>
            <option value="hay">Ya hay una orden para esto</option>
            <option value="nada">No hacer nada</option>
          </select>
        </label>
        {#if que === 'nueva'}
          <label class="campo">
            <span>Qué hay que hacer</span>
            <input required maxlength="200" bind:value={titulo} />
          </label>
          <label class="campo">
            <span>Prioridad</span>
            <select bind:value={prioridad}>
              <option value={1}>1, la más alta</option>
              <option value={2}>2</option>
              <option value={3}>3</option>
              <option value={4}>4, la más baja</option>
            </select>
          </label>
        {:else if que === 'hay'}
          <label class="campo">
            <span>Cuál</span>
            <select required bind:value={orden}>
              <option value={0} disabled>Elige una</option>
              {#await ordenes(d.activo_id) then l}
                {#each l as o (o.id)}<option value={o.id}>{o.id} · {o.titulo}</option>{/each}
              {/await}
            </select>
          </label>
        {/if}
        <label class="campo">
          <span>Por qué</span>
          <input required={que === 'nada'} maxlength="500" bind:value={motivo} />
        </label>
        {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
        <div class="fila"><button class="btn primario" disabled={form.ocupado}>Guardar</button></div>
      </form>
    {/if}
    {#if d.puede_anular}
      {#if anulando}
        <form class="formulario" onsubmit={anular}>
          <label class="campo">
            <span>Por qué se anula</span>
            <input required maxlength="500" bind:value={motivo} />
          </label>
          <div class="fila">
            <button class="btn" disabled={form.ocupado}>Anular</button>
            <button class="btn sutil" type="button" onclick={() => (anulando = false)}>Cancelar</button>
          </div>
        </form>
      {:else}
        <p>
          <button class="btn sutil" type="button" onclick={() => (anulando = true)}>Está mal apuntado: anularlo</button>
        </p>
      {/if}
    {/if}
    <p class="muted">
      {[d.usuario ? `Apuntado por ${d.usuario}` : '', fechaHora(d.creado)].filter(Boolean).join(', ')}
    </p>
  {/snippet}
</Cargando>

<style>
  .texto {
    white-space: pre-line;
  }
</style>
