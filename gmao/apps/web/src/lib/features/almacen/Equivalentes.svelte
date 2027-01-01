<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, type Esquema, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { alcance, type FichaEquivalente, situacion } from './equivalentes.ts';
  import SelectorRepuesto from './SelectorRepuesto.svelte';

  /**
   * Otros repuestos que sirven en lugar de este, o al revés. Quien lleva el almacén los propone con sus condiciones y
   * quien lleva las tablas comunes los da por buenos. Solo entonces se ofrecen al comprar y en las órdenes.
   */
  let { repuestoId }: { repuestoId: number } = $props();
  const params = $derived({ id: repuestoId });
  let version = $state(0);
  const datos = $derived.by(() => {
    void version;
    return api('GET', '/api/almacen/repuestos/{id}/equivalentes', { params });
  });
  type Accion = 'validar' | 'rechazar' | 'revocar';
  let decidiendo = $state.raw<{ e: FichaEquivalente; accion: Accion } | null>(null);
  let motivo = $state('');
  let editando = $state<'nuevo' | number | null>(null);
  const vacio = () => ({
    ...{ otro: 0, sentido: 'ambos' as FichaEquivalente['sentido'], condiciones: '', hasta: '' },
    activos: [] as number[],
  });
  let f = $state(vacio());
  let repuestos = $state.raw<Esquema<'Repuesto'>[]>([]);
  let maquinas = $state.raw<Respuesta<'/api/activos'>>([]);
  let maquina = $state(0);
  const form = new EstadoForm();

  function editar(e: FichaEquivalente | null) {
    [editando, decidiendo, form.error] = [e ? e.id : 'nuevo', null, ''];
    f = e
      ? {
          ...{ otro: e.id, sentido: e.sentido, condiciones: e.condiciones, hasta: e.hasta ?? '' },
          activos: e.maquinas.map((m) => m.id),
        }
      : vacio();
    if (!repuestos.length)
      void api('GET', '/api/almacen/repuestos').then(
        (l) => (repuestos = l.filter((r) => r.activo && r.id !== repuestoId)),
        () => undefined,
      );
    if (!maquinas.length)
      void api('GET', '/api/activos').then(
        (l) => (maquinas = l),
        () => undefined,
      );
  }
  const hecho = (texto: string) => {
    avisos.ok(texto);
    [editando, decidiendo, motivo] = [null, null, ''];
    version++;
  };
  function guardar(ev: SubmitEvent, directa: boolean) {
    ev.preventDefault();
    void form.run(async () => {
      await api('PUT', '/api/almacen/repuestos/{id}/equivalentes/{otro}', {
        params: { ...params, otro: f.otro },
        body: {
          ...{ sentido: f.sentido, condiciones: f.condiciones.trim(), hasta: f.hasta || null },
          activos: $state.snapshot(f.activos),
        },
      });
      hecho(directa ? 'Equivalente guardado' : 'Propuesto. Falta que lo den por bueno');
    });
  }
  function decidir(ev: SubmitEvent) {
    ev.preventDefault();
    const { e, accion } = decidiendo!;
    void form.run(async () => {
      await api('POST', '/api/almacen/repuestos/{id}/equivalentes/{otro}/estado', {
        ...{ params: { ...params, otro: e.id }, body: { accion, motivo: motivo.trim() } },
      });
      hecho({ validar: 'Dado por bueno', rechazar: 'Rechazado', revocar: 'Ya no vale' }[accion]);
    });
  }
  const pedir = (e: FichaEquivalente, accion: Accion) =>
    ([decidiendo, editando, motivo, form.error] = [{ e, accion }, null, '', '']);
</script>

<section aria-labelledby="equivalentes">
  <Cargando promesa={datos} callado>
    {#snippet children(d)}
      <h2 class="doc-seccion" id="equivalentes">
        <Icono nombre="arrow-left-right" tamano={17} />Equivalentes <span class="n">{d.equivalentes.length}</span>
        {#if d.puede_proponer && editando === null}
          <button class="btn sutil peq" type="button" onclick={() => editar(null)}>Añadir</button>
        {/if}
      </h2>
      {#each d.equivalentes as e (e.id)}
        {@const s = situacion(e)}
        {@const a = alcance(e)}
        <article>
          <p class="nombre">
            <a href={resolve('/almacen/[id]', { id: String(e.id) })}>{e.descripcion}</a>
            <span class="muted">{e.codigo}{e.fabricante ? ` · ${e.fabricante}` : ''}</span>
            <span class="chapa {s.tono}">{s.texto}</span>
          </p>
          <p>{numero(e.disponible, 2)} {e.unidad} disponibles{e.hueco ? ` · ${e.hueco}` : ''}</p>
          {#if a}<p>{a}.</p>{/if}
          {#if e.condiciones}<p><strong>Condiciones:</strong> {e.condiciones}</p>{/if}
          {#if e.motivo}<p>Por qué: {e.motivo}</p>{/if}
          {#if e.decidio && e.decidida}<p class="muted">Lo decidió {e.decidio}, {fecha(e.decidida)}</p>
          {:else if e.propuso && e.propuesta}<p class="muted">Lo propuso {e.propuso}, {fecha(e.propuesta)}</p>{/if}
          {#if decidiendo?.e.id === e.id}
            {@const { accion } = decidiendo}
            <form onsubmit={decidir}>
              {#if accion === 'revocar' && e.ordenes.length}
                <p role="status">
                  Está reservado en lugar del otro en {e.ordenes.length === 1 ? 'la orden' : 'las órdenes'}
                  {#each e.ordenes as o, i (o)}{i ? ', ' : ''}<a href={resolve('/ordenes/[id]', { id: String(o) })}>
                      {o}
                    </a>{/each}. Esas reservas no se quitan solas.
                </p>
              {/if}
              <label>
                {accion === 'validar' ? 'Comentario' : 'Por qué'}
                <input required={accion !== 'validar'} maxlength="300" bind:value={motivo} />
              </label>
              {@render pie({ validar: 'Darlo por bueno', rechazar: 'Rechazar', revocar: 'Que deje de valer' }[accion])}
            </form>
          {:else if editando === e.id}
            {@render campos(d.puede_decidir)}
          {:else}
            <div class="fila">
              {#if d.puede_decidir && e.estado === 'propuesta'}
                <button class="btn" type="button" onclick={() => pedir(e, 'validar')}>Darlo por bueno</button>
                <button class="btn sutil" type="button" onclick={() => pedir(e, 'rechazar')}>Rechazar</button>
              {:else if d.puede_decidir && e.estado === 'valida'}
                <button class="btn sutil" type="button" onclick={() => pedir(e, 'revocar')}>Que deje de valer</button>
              {/if}
              {#if d.puede_proponer}
                <button class="btn sutil" type="button" aria-label="Cambiar {e.codigo}" onclick={() => editar(e)}>
                  {e.estado === 'rechazada' || e.estado === 'revocada' ? 'Proponer otra vez' : 'Cambiar'}
                </button>
              {/if}
            </div>
          {/if}
        </article>
      {:else}
        {#if editando === null}
          <p class="muted">Ninguno. Si otra marca o referencia sirve igual, añádela y se ofrecerá cuando falte este.</p>
        {/if}
      {/each}
      {#if editando === 'nuevo'}{@render campos(d.puede_decidir)}{/if}
    {/snippet}
  </Cargando>
</section>

{#snippet pie(texto: string)}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado || (editando === 'nuevo' && !f.otro)}>{texto}</button>
    <button class="btn sutil" type="button" onclick={() => ([editando, decidiendo] = [null, null])}>Cancelar</button>
  </div>
{/snippet}

{#snippet campos(directa: boolean)}
  <form onsubmit={(ev) => guardar(ev, directa)}>
    {#if editando === 'nuevo'}
      <label>
        Repuesto
        <SelectorRepuesto bind:valor={f.otro} bind:lista={repuestos} vacio="Elige un repuesto…" />
      </label>
    {/if}
    <label>
      Cuál sirve
      <select bind:value={f.sentido}>
        <option value="ambos">Cualquiera de los dos por el otro</option>
        <option value="sirve">El otro en lugar de este</option>
        <option value="al_reves">Este en lugar del otro</option>
      </select>
    </label>
    <label>
      Con qué condiciones
      <textarea rows="2" maxlength="500" placeholder="Solo por debajo de 3000 rpm" bind:value={f.condiciones}
      ></textarea>
    </label>
    <label>Hasta cuándo vale <CampoFecha bind:value={f.hasta} /></label>
    <label>
      Solo en algunas máquinas
      <select
        bind:value={maquina}
        onchange={() => {
          if (maquina) f.activos.push(maquina);
          maquina = 0;
        }}
      >
        <option value={0}>{f.activos.length ? 'Añadir otra…' : 'En todas'}</option>
        {#each maquinas.filter((m) => !f.activos.includes(m.id)) as m (m.id)}
          <option value={m.id}>{m.codigo} · {m.nombre}</option>
        {/each}
      </select>
    </label>
    {#if f.activos.length}
      <p class="fila">
        {#each f.activos as id (id)}
          <button class="btn sutil" type="button" onclick={() => (f.activos = f.activos.filter((x) => x !== id))}>
            Quitar {maquinas.find((m) => m.id === id)?.codigo ?? id}
          </button>
        {/each}
      </p>
    {/if}
    {@render pie(directa ? 'Guardar' : 'Proponer')}
  </form>
{/snippet}

<style>
  article {
    padding: 10px 0;
    border-bottom: 1px solid var(--border);
  }
  article p {
    margin: 0 0 4px;
  }
  .nombre {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 10px;
  }
  form {
    display: grid;
    gap: 12px;
    max-width: 480px;
    margin: 12px 0;
  }
  label {
    display: grid;
    gap: 4px;
    min-width: 0;
  }
</style>
