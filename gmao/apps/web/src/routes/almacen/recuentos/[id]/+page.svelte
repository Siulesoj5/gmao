<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import ContadoEnHoja from '#lib/features/almacen/ContadoEnHoja.svelte';
  import { conSigno } from '#lib/features/almacen/vistas.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros, fechaHora, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { cantidadDe } from '#lib/ui/valores-campo.ts';

  /** Un recuento: se apunta lo que hay de cada repuesto y, al cerrarlo, se ajusta lo que no coincide. */
  type Recuento = Respuesta<'/api/almacen/recuentos/{id}'>;
  type Linea = Recuento['lineas'][number];
  const sesion = leerSesion();
  const id = $derived(Number(page.params.id));
  const params = $derived({ id });
  const gestiona = sesion.puede('almacen.gestionar');
  const cuenta = sesion.puede('almacen.consumir');
  let rec = $state.raw<Recuento | null>(null);
  const leer = async () => {
    const r = await api('GET', '/api/almacen/recuentos/{id}', { params });
    if (!rec && r.estado === 'cerrado') ver = 'todos';
    rec = r;
  };
  let ver = $state<'faltan' | 'distintos' | 'todos'>('faltan');
  const carga = $derived((void id, leer()));
  const form = new EstadoForm();
  let buscar = $state('');
  let escrito = $state<Record<number, number | null>>({});
  let guardando = $state(0);
  let justificacion = $state('');
  let conHoja = $state(false);
  let explicando = $state(0);
  let motivo = $state('');
  let otro = $state(0);
  const repuestos = cuenta ? api('GET', '/api/almacen/repuestos').catch(() => []) : Promise.resolve([]);

  const visibles = $derived(
    (rec?.lineas ?? []).filter(
      (l) =>
        (ver === 'todos' || (ver === 'faltan' ? l.contada === null : Boolean(l.diferencia))) &&
        `${l.codigo} ${l.descripcion} ${l.hueco}`.toLowerCase().includes(buscar.trim().toLowerCase()),
    ),
  );
  const raros = $derived(rec?.lineas.filter((l) => l.por_explicar && !l.motivo).length ?? 0);
  const faltan = $derived(rec ? rec.total - rec.contadas : 0);

  async function apuntar(e: SubmitEvent, repuesto: number) {
    e.preventDefault();
    const contada = escrito[repuesto];
    if (contada === null || contada === undefined) return;
    guardando = repuesto;
    try {
      await api('PUT', '/api/almacen/recuentos/{id}/repuestos/{repuesto}', {
        params: { id, repuesto },
        body: { contada },
      });
      escrito[repuesto] = null;
      if (repuesto === otro) otro = 0;
      await leer();
      const l = rec?.lineas.find((x) => x.repuesto_id === repuesto);
      avisos.ok(l?.diferencia ? `${l.codigo}: el programa decía ${numero(l.habia)}` : `${l?.codigo}: coincide`);
    } catch (err) {
      avisos.error(mensajeDeError(err));
    } finally {
      guardando = 0;
    }
  }
  async function explicar(e: SubmitEvent, repuesto: number) {
    e.preventDefault();
    try {
      await api('PUT', '/api/almacen/recuentos/{id}/repuestos/{repuesto}/motivo', {
        params: { id, repuesto },
        body: { motivo: motivo.trim() },
      });
      explicando = 0;
      await leer();
    } catch (err) {
      avisos.error(mensajeDeError(err));
    }
  }
  function cerrar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const r = await api('POST', '/api/almacen/recuentos/{id}/cerrar', {
        params,
        body: { justificacion: justificacion.trim() },
      });
      avisos.ok(
        r.ajustes
          ? `Cerrado. ${r.ajustes === 1 ? '1 repuesto ajustado' : `${r.ajustes} repuestos ajustados`}`
          : 'Cerrado. Todo coincidía',
      );
      ver = 'todos';
      await leer();
    });
  }
</script>

{#snippet contar(repuesto: number, unidad: string, nombre: string, texto: string)}
  <form class="contar" onsubmit={(e) => apuntar(e, repuesto)}>
    <input
      type="number"
      {...cantidadDe(unidad, true)}
      max="1000000"
      required
      aria-label="Cuánto hay de {nombre}"
      bind:value={escrito[repuesto]}
    />
    <button class="btn peq" disabled={guardando === repuesto}>{texto}</button>
  </form>
{/snippet}

{#snippet linea(l: Linea, abierto: boolean)}
  <li>
    <div class="que">
      <a href={resolve('/almacen/[id]', { id: String(l.repuesto_id) })}>{l.descripcion}</a>
      <span class="muted">{l.codigo}{l.hueco ? ` · ${l.hueco}` : ''}</span>
    </div>
    {#if l.contada !== null}
      <div>
        Hay <strong>{numero(l.contada)} {l.unidad}</strong>
        {#if l.diferencia}<span class="chapa alerta sin-punto">{conSigno(l.diferencia)}</span>
        {:else}<span class="chapa bien sin-punto">Coincide</span>{/if}
        <div class="muted">
          El programa decía {numero(l.habia)}{l.anterior !== null
            ? `. La vez anterior se contaron ${numero(l.anterior)}`
            : ''}{l.contada_por ? ` · ${l.contada_por}` : ''}{l.importe ? ` · ${euros(l.importe)}` : ''}
        </div>
        {#if l.motivo}<div>«{l.motivo}»</div>
        {:else if l.por_explicar && gestiona}
          {#if explicando === l.repuesto_id}
            <form class="contar motivo" onsubmit={(e) => explicar(e, l.repuesto_id)}>
              <input
                required
                maxlength="300"
                aria-label="Por qué no coincide {l.descripcion}"
                placeholder="Qué ha pasado"
                bind:value={motivo}
              />
              <button class="btn peq">Guardar</button>
            </form>
          {:else}
            <span class="chapa aviso">
              {l.por_explicar === 'reservas' ? 'Hay órdenes que lo tienen reservado' : 'Diferencia grande'}
            </span>
            <button class="btn peq" type="button" onclick={() => ((explicando = l.repuesto_id), (motivo = ''))}>
              Explicar
            </button>
          {/if}
        {/if}
      </div>
    {/if}
    {#if abierto && cuenta}
      {@render contar(l.repuesto_id, l.unidad, l.descripcion, l.contada === null ? 'Apuntar' : 'Contar otra vez')}
    {/if}
  </li>
{/snippet}

<p>
  {#if rec?.inventario_id}
    <a href={resolve('/almacen/inventarios/[id]', { id: String(rec.inventario_id) })}>← {rec.inventario}</a>
  {:else}<a href={resolve('/almacen/recuentos')}>← Recuentos</a>{/if}
</p>
<Cargando promesa={carga}>
  {#if rec}
    {@const abierto = rec.estado === 'abierto'}
    <h1>{rec.nombre}</h1>
    <p>
      <span class="chapa {abierto ? 'aviso' : 'bien'}">{abierto ? 'Abierto' : 'Cerrado'}</span>
      {rec.almacen}{rec.zona ? `, zona ${rec.zona}` : ''} · {rec.contadas} de {rec.total} contados · {rec.diferencias}
      {rec.diferencias === 1 ? 'no coincide' : 'no coinciden'}
    </p>
    {#if rec.cerrado}
      <p class="muted">
        Cerrado el {fechaHora(rec.cerrado)}{rec.cerrado_por ? ` por ${rec.cerrado_por}` : ''}{rec.justificacion
          ? `. «${rec.justificacion}»`
          : ''}
      </p>
    {/if}
    {#if conHoja}
      <ContadoEnHoja
        recuento={rec}
        alGuardar={() => ((conHoja = false), void leer())}
        alCancelar={() => (conHoja = false)}
      />
    {:else if abierto && cuenta}
      <p><button class="btn" type="button" onclick={() => (conHoja = true)}>Contar con una hoja de cálculo</button></p>
    {/if}
    <div class="herramientas segunda">
      <select aria-label="Qué se ve" bind:value={ver}>
        <option value="faltan">Lo que falta por contar</option>
        <option value="distintos">Lo que no coincide</option>
        <option value="todos">Todo</option>
      </select>
      <input type="search" placeholder="Buscar" aria-label="Buscar repuesto" bind:value={buscar} />
    </div>
    <ul class="lineas">
      {#each visibles as l (l.repuesto_id)}{@render linea(l, abierto)}
      {:else}<li class="muted">Nada que enseñar aquí.</li>{/each}
    </ul>
    {#if abierto && cuenta}
      {#await repuestos then todos}
        {@const elegido = todos.find((x) => x.id === otro)}
        <div class="otro">
          <label>
            Hay algo que no está en la lista
            <select bind:value={otro}>
              <option value={0}>Elige el repuesto…</option>
              {#each todos.filter((x) => !rec?.lineas.some((l) => l.repuesto_id === x.id)) as x (x.id)}
                <option value={x.id}>{x.codigo} · {x.descripcion}</option>
              {/each}
            </select>
          </label>
          {#if elegido}{@render contar(elegido.id, elegido.unidad, elegido.descripcion, 'Apuntar')}{/if}
        </div>
      {/await}
    {/if}
    {#if abierto && gestiona}
      <form class="cierre" onsubmit={cerrar}>
        <h2>Cerrar el recuento</h2>
        <p>
          {rec.diferencias
            ? `Se ajustarán las existencias de ${rec.diferencias === 1 ? '1 repuesto' : `${rec.diferencias} repuestos`}.`
            : 'No hay nada que ajustar.'}
          {#if faltan}Lo que no se ha contado se queda como está.{/if}
        </p>
        {#if raros}
          <p>
            {raros === 1 ? 'Hay 1 diferencia que explicar' : `Hay ${raros} diferencias que explicar`} antes de cerrar.
            <button class="btn peq" type="button" onclick={() => (ver = 'distintos')}>Verlas</button>
          </p>
        {/if}
        {#if faltan}
          <label>
            Por qué se cierra sin contar {faltan === 1 ? 'el que falta' : `los ${faltan} que faltan`}
            <input required maxlength="500" bind:value={justificacion} />
          </label>
        {/if}
        {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
        <div><button class="btn primario" disabled={form.ocupado}>Cerrar y ajustar</button></div>
      </form>
    {/if}
  {/if}
</Cargando>

<style>
  .lineas {
    list-style: none;
    padding: 0;
  }
  .lineas li {
    display: grid;
    grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) auto;
    gap: 8px 20px;
    align-items: center;
    padding: 12px 0;
    border-bottom: 1px solid var(--border);
  }
  .que {
    display: grid;
  }
  .contar {
    display: flex;
    gap: 8px;
    align-items: center;
    grid-column: 3;
  }
  .contar input {
    width: 90px;
  }
  .contar.motivo input {
    width: 100%;
    min-width: 0;
  }
  .otro {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: end;
    margin: 18px 0;
  }
  label {
    display: grid;
    gap: 4px;
    min-width: 0;
  }
  select {
    max-width: 100%;
  }
  .cierre {
    display: grid;
    gap: 10px;
    max-width: 620px;
    margin-top: 28px;
  }
  .cierre h2,
  .cierre p {
    margin: 0;
  }
  @media (max-width: 640px) {
    .lineas li {
      grid-template-columns: minmax(0, 1fr);
    }
    .contar {
      grid-column: 1;
    }
  }
</style>
