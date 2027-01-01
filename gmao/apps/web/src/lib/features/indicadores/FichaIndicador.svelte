<script lang="ts">
  import { untrack } from 'svelte';
  import { api } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { cifra, type Indicador, objetivoEnPalabras } from './catalogo.ts';

  /** Lo que hay detrás de un indicador: cómo se calcula, de qué cifras sale, qué órdenes cuenta y su objetivo. */
  let {
    x,
    query,
    puede,
    alCambiar,
  }: {
    x: Indicador;
    query: { desde: string; hasta: string; activo_id?: number | undefined; ubicacion_id?: number | undefined };
    puede: boolean;
    alCambiar: () => void;
  } = $props();
  const CON_LISTA = [
    ...['mtbf', 'mttr', 'parada_mediana', 'tasa_fallos', 'disponibilidad'],
    ...['pendientes', 'carga_pendiente', 'plazo_averias', 'cumplimiento'],
  ];
  const lista = $derived(leerLista());
  const veOrdenes = leerSesion().puede('ordenes.ver_todas');
  let viendo = $state(false);
  let cambiando = $state(false);
  const parte = $derived(!!query.activo_id || !!query.ubicacion_id);
  let meta = $state(untrack(() => x.objetivo?.meta ?? null));
  let limite = $state(untrack(() => x.objetivo?.limite ?? null));
  let hasta = $state(untrack(() => x.objetivo?.hasta ?? null));
  // Lo que no mejora ni al subir ni al bajar solo puede estar entre dos valores.
  let entre = $state(untrack(() => x.sentido === 'sin' || x.objetivo?.hasta != null));
  let meses = $state(untrack(() => x.objetivo?.meses ?? 1));
  let mirando = $state(false);
  let nota = $state('');
  let desde = $state(`${fechaLocal().slice(0, 7)}-01`);
  let motivo = $state('');
  const form = new EstadoForm();

  function leerLista() {
    return viendo ? api('GET', '/api/indicadores/{codigo}/detalle', { params: { codigo: x.codigo }, query }) : null;
  }
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('PUT', '/api/indicadores/objetivos', {
        body: {
          ...{
            indicador: x.codigo,
            meta,
            limite: meta === null ? null : limite,
            hasta: meta === null || !entre ? null : hasta,
            desde,
            motivo: motivo.trim(),
            meses,
          },
          ...{ activo_id: query.activo_id ?? null, ubicacion_id: query.ubicacion_id ?? null },
        },
      });
      avisos.ok(meta === null ? 'Objetivo quitado' : 'Objetivo guardado');
      alCambiar();
    });
  }
  function mirar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('PUT', '/api/indicadores/alertas/{id}', { params: { id: x.alerta!.id }, body: { nota: nota.trim() } });
      avisos.ok('Apuntado');
      alCambiar();
    });
  }
</script>

<div class="ficha">
  {#if x.nota}<p>{x.nota}.</p>{/if}
  {#if x.alerta}
    <p>
      Lejos de su objetivo desde {x.alerta.desde_mes.slice(5)}/{x.alerta.desde_mes.slice(0, 4)}{x.alerta.meses > 1
        ? `, ${x.alerta.meses} meses`
        : ''}.
      {#if x.alerta.reconocida}
        Lo mira {x.alerta.usuario ?? 'alguien que ya no está'} desde el {fecha(x.alerta.reconocida)}: {x.alerta.nota}
      {:else}Nadie ha dicho que lo esté mirando.{/if}
    </p>
    {#if mirando}
      <form onsubmit={mirar}>
        <label>Qué vas a hacer <input required maxlength="300" bind:value={nota} /></label>
        {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
        <div class="fila">
          <button class="btn primario" disabled={form.ocupado}>Guardar</button>
          <button class="btn sutil" type="button" onclick={() => (mirando = false)}>Cancelar</button>
        </div>
      </form>
    {/if}
  {/if}
  <dl>
    <dt>Cómo se calcula</dt>
    <dd>{x.formula}</dd>
    <dt>Qué no cuenta</dt>
    <dd>{x.fuera}</dd>
    {#if x.cuenta === 'corte'}
      <dt>Cuándo</dt>
      <dd>Lo que había el último día del periodo</dd>
    {/if}
    {#each x.componentes as c (c.nombre)}
      <dt>{c.nombre}</dt>
      <dd>{numero(c.valor, 2)}</dd>
    {/each}
    {#if x.norma}
      <dt>Norma</dt>
      <dd>{x.norma}</dd>
    {/if}
    {#if x.con_objetivo}
      <dt>Objetivo</dt>
      <dd>
        {#if x.objetivo}
          {objetivoEnPalabras(x.objetivo, x)}{x.objetivo.limite === null
            ? ''
            : x.objetivo.hasta !== null
              ? `; va mal si se sale más de ${cifra(x.objetivo.limite, x)}`
              : `; va mal ${x.sentido === 'sube' ? 'por debajo de' : 'por encima de'} ${cifra(x.objetivo.limite, x)}`}
          <span class="muted">
            {x.objetivo.de ? `El de ${x.objetivo.de}. ` : ''}{x.objetivo.desde > '2000-01-01'
              ? `Desde el ${fecha(x.objetivo.desde)}: `
              : ''}{x.objetivo.motivo}
          </span>
        {:else}<span class="muted">Sin objetivo</span>{/if}
      </dd>
    {/if}
  </dl>
  <div class="fila">
    {#if CON_LISTA.includes(x.codigo) && veOrdenes}
      <button class="btn" type="button" onclick={() => (viendo = !viendo)}>
        {viendo ? 'Esconder las órdenes' : 'Ver de qué órdenes sale'}
      </button>
    {/if}
    {#if puede && x.con_objetivo && !cambiando}
      <button class="btn" type="button" onclick={() => (cambiando = true)}>
        {x.objetivo && !x.objetivo.de ? 'Cambiar el objetivo' : parte ? 'Ponerle su objetivo' : 'Poner un objetivo'}
      </button>
    {/if}
    {#if puede && x.alerta && !mirando}
      <button class="btn" type="button" onclick={() => (mirando = true)}>
        {x.alerta.reconocida ? 'Cambiar quién lo mira' : 'Lo miro yo'}
      </button>
    {/if}
  </div>

  {#if cambiando}
    <form onsubmit={guardar}>
      {#if x.sentido !== 'sin'}
        <label>
          El objetivo es
          <select bind:value={entre}>
            <option value={false}>{x.sentido === 'sube' ? 'llegar a un valor' : 'no pasar de un valor'}</option>
            <option value={true}>estar entre dos valores</option>
          </select>
        </label>
      {/if}
      <label>
        {entre ? 'Desde' : x.sentido === 'sube' ? 'Llegar a' : 'No pasar de'}{x.unidad ? ` (${x.unidad})` : ''}
        <input type="number" step="any" min="0" placeholder="Vacío: sin objetivo" bind:value={meta} />
      </label>
      {#if meta !== null && entre}
        <label>Hasta <input type="number" required step="any" min="0" bind:value={hasta} /></label>
      {/if}
      {#if meta !== null}
        <label>
          Va mal {entre ? 'si se sale más de' : x.sentido === 'sube' ? 'por debajo de' : 'por encima de'} (opcional)
          <input type="number" step="any" min="0" bind:value={limite} />
        </label>
        {#if !parte}
          <label>
            Avisar cuando lleve lejos estos meses seguidos
            <input type="number" required min="1" max="12" step="1" bind:value={meses} />
          </label>
        {/if}
      {/if}
      <label>Desde el <CampoFecha required bind:value={desde} /></label>
      <label>Por qué <input required maxlength="300" bind:value={motivo} /></label>
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      <div class="fila">
        <button class="btn primario" disabled={form.ocupado}>Guardar</button>
        <button class="btn sutil" type="button" onclick={() => (cambiando = false)}>Cancelar</button>
      </div>
    </form>
  {/if}

  {#if lista}
    <Cargando promesa={lista}>
      {#snippet children(l)}
        {#if l && l.length}
          <ul>
            {#each l as o (o.enlace)}
              <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- la ruta la da el servidor -->
              <li><a href={o.enlace}>{o.texto}</a> <span class="muted">{fecha(o.fecha)} · {o.dato}</span></li>
            {/each}
          </ul>
          {#if l.length === 200}<p class="muted">Solo salen las 200 primeras.</p>{/if}
        {:else}<p class="muted">Ninguna en este periodo.</p>{/if}
      {/snippet}
    </Cargando>
  {/if}
</div>

<style>
  .ficha {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 14px;
    padding: 4px 4px 18px;
  }
  .ficha p {
    margin: 0;
  }
  dl {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 5fr);
    gap: 8px 16px;
    max-width: 860px;
    margin: 0;
  }
  dt {
    color: var(--muted);
  }
  dd {
    margin: 0;
  }
  form {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 12px;
    max-width: 860px;
  }
  form input {
    width: 100%;
    min-width: 0;
  }
  form .fila,
  form .error {
    grid-column: 1 / -1;
  }
  label {
    display: grid;
    gap: 4px;
  }
  ul {
    margin: 0;
    padding-left: 20px;
  }
</style>
