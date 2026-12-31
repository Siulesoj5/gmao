<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import FormAlcance from '#lib/features/normas/FormAlcance.svelte';
  import FormNorma from '#lib/features/normas/FormNorma.svelte';
  import FormVersion from '#lib/features/normas/FormVersion.svelte';
  import { type Norma, ORIGENES, SITUACIONES } from '#lib/features/normas/vista.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Una norma: qué edición vale, la que se prepara, a qué afecta y cuándo se ha mirado. */
  const sesion = leerSesion();
  const edita = $derived(sesion.puede('documentos.editar'));
  const aprueba = $derived(sesion.puede('documentos.aprobar'));
  const params = $derived({ id: Number(page.params.id) });
  const hoy = fechaLocal();
  let norma = $state.raw<Norma | null>(null);
  let abierto = $state<'datos' | 'version' | 'alcance' | 'mirar' | 'retirar' | null>(null);
  let texto = $state('');
  const form = new EstadoForm();
  const leer = async () => {
    norma = await api('GET', '/api/normas/{id}', { params });
    [abierto, texto] = [null, ''];
  };
  const carga = $derived((void params, leer()));
  const hacer = (accion: () => Promise<unknown>, dicho: string) =>
    form.run(async () => {
      await accion();
      avisos.ok(dicho);
      await leer();
    });
  function enviar(e: SubmitEvent) {
    e.preventDefault();
    if (abierto === 'mirar')
      void hacer(
        () => api('POST', '/api/normas/{id}/comprobaciones', { params, body: { nota: texto.trim() } }),
        'Apuntado',
      );
    else
      void hacer(() => api('POST', '/api/normas/{id}/retirar', { params, body: { motivo: texto.trim() } }), 'Guardado');
  }
</script>

{#snippet datos(v: Norma['versiones'][number])}
  <dl>
    <div>
      <dt>Edición</dt>
      <dd>{v.edicion}</dd>
    </div>
    <div>
      <dt>Se aplica desde</dt>
      <dd>{fecha(v.desde)}</dd>
    </div>
    {#if v.apartados}<div>
        <dt>Apartados</dt>
        <dd>{v.apartados}</dd>
      </div>{/if}
    {#if v.cambios}<div>
        <dt>Qué cambia</dt>
        <dd>{v.cambios}</dd>
      </div>{/if}
    {#if v.impacto}<div>
        <dt>Qué hay que hacer</dt>
        <dd>{v.impacto}</dd>
      </div>{/if}
    {#if v.enlace}
      <div>
        <dt>Fuente</dt>
        <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- es una página de fuera -->
        <dd><a href={v.enlace} target="_blank" rel="noreferrer">{new URL(v.enlace).hostname}</a></dd>
      </div>
    {/if}
    <div>
      <dt>{v.aprobada ? 'Aprobada' : 'Preparada'}</dt>
      <dd>
        {v.aprobada
          ? `el ${fecha(v.aprobada.slice(0, 10))}, ${v.aprobada_por ?? 'alguien'}`
          : `por ${v.preparada_por ?? 'alguien'}`}
      </dd>
    </div>
  </dl>
{/snippet}

<p><a href={resolve('/normas')}>← Leyes y normas</a></p>
<Cargando promesa={carga}>
  {#if norma}
    {@const n = norma}
    {@const vale = n.versiones.find((v) => v.id === n.vale)}
    {@const abierta = n.versiones.find((v) => v.aprobada === null)}
    {@const siguiente = n.versiones.find((v) => v.aprobada !== null && v.desde > hoy)}
    {@const antes = n.versiones.filter((v) => v.aprobada !== null && v.id !== n.vale && v.desde <= hoy)}
    <h1>{n.codigo}</h1>
    <p>
      <span class="chapa {SITUACIONES[n.situacion].tono}">{SITUACIONES[n.situacion].nombre}</span>
      {n.titulo}
    </p>
    {#if n.retirada}<p>Deja de aplicarse el {fecha(n.retirada)}: {n.retirada_motivo}</p>{/if}
    {#if abierto === 'datos'}
      <FormNorma norma={n} alGuardar={() => void leer()} alCerrar={() => (abierto = null)} />
    {:else}
      <p class="muted">
        {[ORIGENES[n.origen], n.ambito].filter(Boolean).join('. ')}{n.responsable ? `. La lleva ${n.responsable}` : ''}.
      </p>
      {#if n.aplica}<p>{n.aplica}</p>{/if}
      {#if edita}
        <button class="btn" type="button" onclick={() => (abierto = 'datos')}>Cambiar los datos</button>
      {/if}
    {/if}

    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}

    {#if abierto === 'version'}
      <h2>{abierta ? 'Cambiar la versión' : 'Versión nueva'}</h2>
      <FormVersion norma={n} alGuardar={() => void leer()} alCerrar={() => (abierto = null)} />
    {:else}
      {#if abierta}
        <section class="panel">
          <h2>Por aprobar</h2>
          {@render datos(abierta)}
          {#if !abierta.impacto}<p class="muted">Falta escribir qué hay que hacer.</p>{/if}
          {#if aprueba && n.no_puede_aprobar}<p class="muted">{n.no_puede_aprobar}.</p>{/if}
          <div class="fila">
            {#if aprueba && !n.no_puede_aprobar && abierta.impacto}
              <button
                class="btn primario"
                type="button"
                disabled={form.ocupado}
                onclick={() =>
                  void hacer(
                    () =>
                      api('POST', '/api/normas/{id}/aprobar', {
                        params,
                        body: { version: abierta.id, desde: abierta.desde, impacto: abierta.impacto },
                      }),
                    'Aprobada',
                  )}
              >
                Aprobar
              </button>
            {/if}
            {#if edita}
              <button class="btn" type="button" onclick={() => (abierto = 'version')}>Cambiar</button>
              <button
                class="btn"
                type="button"
                disabled={form.ocupado}
                onclick={() => void hacer(() => api('DELETE', '/api/normas/{id}/version', { params }), 'Descartada')}
              >
                Descartar
              </button>
            {/if}
          </div>
        </section>
      {/if}
      {#if vale}
        <h2>La que vale</h2>
        {@render datos(vale)}
      {/if}
      {#if siguiente}
        <h2>La que empieza el {fecha(siguiente.desde)}</h2>
        {@render datos(siguiente)}
      {/if}
      {#if edita && !abierta && !n.retirada}
        <button class="btn" type="button" onclick={() => (abierto = 'version')}>Preparar una versión</button>
      {/if}
    {/if}

    <h2>A qué afecta</h2>
    {#if abierto === 'alcance'}
      <FormAlcance norma={n} alGuardar={() => void leer()} alCerrar={() => (abierto = null)} />
    {:else}
      {@const a = n.afecta}
      <dl>
        {#if a.maquinas.length}
          <div>
            <dt>Máquinas</dt>
            <dd>
              {#each a.maquinas as m (m.id)}<a href={resolve('/activos/[id]', { id: String(m.id) })}>
                  {m.nombre}
                </a>{/each}
            </dd>
          </div>
        {/if}
        {#if a.planes.length}
          <div>
            <dt>Planes de mantenimiento</dt>
            <dd>
              {#each a.planes as p (p.id)}
                <a href={resolve('/preventivo/planes/[id]', { id: String(p.id) })}>{p.nombre}</a>
              {/each}
            </dd>
          </div>
        {/if}
        {#if a.documentos.length}
          <div>
            <dt>Documentos</dt>
            <dd>
              {#each a.documentos as d (d.id)}
                <a href={resolve('/documentos/[id]', { id: String(d.id) })}>{d.nombre}</a>
              {/each}
            </dd>
          </div>
        {/if}
        {#if a.habilitaciones.length}
          <div>
            <dt>Carnés y autorizaciones</dt>
            <dd>
              {#each a.habilitaciones as h (h.codigo)}
                <span>{h.nombre}: {h.personas === 1 ? 'lo tiene 1 persona' : `lo tienen ${h.personas} personas`}</span>
              {/each}
            </dd>
          </div>
        {/if}
        {#if a.inspecciones.length}
          <div>
            <dt>Inspecciones obligatorias</dt>
            <dd>
              {#each a.inspecciones as i (i.codigo)}<span>{i.nombre}</span>{/each}
            </dd>
          </div>
        {/if}
      </dl>
      {#if ![a.maquinas, a.planes, a.documentos, a.habilitaciones, a.inspecciones].some((l) => l.length)}
        <p class="muted">Sin decir todavía.</p>
      {/if}
      {#if edita}
        <button class="btn" type="button" onclick={() => (abierto = 'alcance')}>Decir a qué afecta</button>
      {/if}
    {/if}

    <h2>Si ha cambiado</h2>
    {#if !n.retirada}
      <p class:error={n.toca <= hoy}>
        {n.toca <= hoy ? 'Toca mirarla' : 'Toca volver a mirarla'}
        {n.toca <= hoy ? 'desde' : ''} el {fecha(n.toca)}.
      </p>
    {/if}
    <ul>
      {#each n.comprobaciones as m (m.id)}
        <li>{fecha(m.fecha)}{m.quien ? `, ${m.quien}` : ''}: {m.nota}</li>
      {/each}
    </ul>
    {#if abierto === 'mirar' || abierto === 'retirar'}
      <form class="formulario" onsubmit={enviar}>
        <label class="campo">
          {abierto === 'mirar' ? 'Dónde lo has mirado y qué has visto' : 'Por qué deja de aplicarse'}
          <input
            required
            maxlength={abierto === 'mirar' ? 500 : 300}
            placeholder={abierto === 'mirar' ? 'En el BOE: sigue igual' : 'La sustituye otra'}
            bind:value={texto}
          />
        </label>
        <div class="fila">
          <button class="btn primario" disabled={form.ocupado}>Guardar</button>
          <button class="btn" type="button" onclick={() => (abierto = null)}>Cancelar</button>
        </div>
      </form>
    {:else if !n.retirada}
      <div class="fila">
        {#if edita}<button class="btn" type="button" onclick={() => (abierto = 'mirar')}>La he mirado</button>{/if}
        {#if aprueba}
          <button class="btn sutil" type="button" onclick={() => (abierto = 'retirar')}>Dejar de aplicarla</button>
        {/if}
      </div>
    {/if}

    {#if antes.length}
      <h2>Versiones de antes</h2>
      {#each antes as v (v.id)}{@render datos(v)}{/each}
    {/if}
  {/if}
</Cargando>

<style>
  dl {
    display: grid;
    gap: 8px;
    margin: 8px 0 16px;
    max-width: 820px;
  }
  dl > div {
    display: grid;
    grid-template-columns: minmax(110px, 200px) 1fr;
    gap: 12px;
  }
  dt {
    color: var(--muted);
  }
  dd {
    display: grid;
    gap: 4px;
    margin: 0;
    white-space: pre-line;
    overflow-wrap: anywhere;
  }
  .fila {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin: 10px 0;
  }
  form {
    max-width: 640px;
  }
</style>
