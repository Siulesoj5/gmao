<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import Afecta from '#lib/features/documentos/Afecta.svelte';
  import CompararRevisiones from '#lib/features/documentos/CompararRevisiones.svelte';
  import ContenidoRevision from '#lib/features/documentos/ContenidoRevision.svelte';
  import Distribucion from '#lib/features/documentos/Distribucion.svelte';
  import { EVENTOS, IDIOMAS, PROCEDENCIAS, SITUACIONES, TIPOS } from '#lib/features/documentos/etiquetas.ts';
  import FormDocumento from '#lib/features/documentos/FormDocumento.svelte';
  import RevisionAbierta from '#lib/features/documentos/RevisionAbierta.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaHora, numero } from '#lib/ui/formato.ts';
  import Interruptor from '#lib/ui/Interruptor.svelte';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Un documento: lo que vale hoy, la revisión que se prepara y las de antes. */
  const sesion = leerSesion();
  const id = $derived(Number(page.params.id));
  let vez = $state(0);
  const documento = $derived.by(() => {
    void vez;
    return api('GET', '/api/documentos/{id}', { params: { id } });
  });
  let editando = $state(false);
  let panel = $state<'' | 'nueva' | 'retirar'>('');
  let motivo = $state('');
  let copiar = $state(false);
  let riesgo = $state(false);
  const form = new EstadoForm();

  function recargar() {
    editando = false;
    panel = '';
    vez++;
  }
  function abrir(cual: 'nueva' | 'retirar') {
    [panel, motivo, copiar, riesgo] = [cual, '', false, false];
    form.error = '';
  }
  function empezar(e: SubmitEvent, version: number) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/documentos/{id}/revisiones', {
        params: { id },
        body: { cambios: motivo.trim(), copiar, version },
      });
      recargar();
    });
  }
  function retirar(e: SubmitEvent, version: number) {
    e.preventDefault();
    void form.run(async () => {
      const r = await api('POST', '/api/documentos/{id}/retirar', {
        params: { id },
        body: { motivo: motivo.trim(), riesgo, version },
      });
      avisos.ok(
        riesgo ? `Retirado. Avisadas ${r.avisados} personas con trabajos abiertos y quien planifica` : 'Retirado',
      );
      recargar();
    });
  }

  const tramo = (m: { serie_desde: string; serie_hasta: string }) =>
    m.serie_desde && m.serie_hasta
      ? `, de la serie ${m.serie_desde} a la ${m.serie_hasta}`
      : m.serie_desde
        ? `, desde la serie ${m.serie_desde}`
        : m.serie_hasta
          ? `, hasta la serie ${m.serie_hasta}`
          : '';
</script>

<nav class="migas" aria-label="Dónde estás">
  <a href={resolve('/documentos')}><Icono nombre="file-text" tamano={15} />Documentos</a>
</nav>
<Cargando promesa={documento}>
  {#snippet children(d)}
    {@const actual = d.revisiones.find((r) => r.vale)}
    {@const abierta = d.revisiones.find((r) => r.estado !== 'publicada')}
    {@const programada = d.revisiones.find((r) => r.estado === 'publicada' && !r.vale && r.vigor_hasta === null)}
    {@const antiguas = d.revisiones.filter((r) => r !== actual && r !== abierta && r !== programada)}
    {#if editando}
      <FormDocumento documento={d} alGuardar={recargar} alCancelar={() => (editando = false)} />
    {:else}
      <h1>{d.titulo}</h1>
      <p class="fila">
        <span class="codigo">{d.codigo}</span>
        <span class="chapa {SITUACIONES[d.situacion].tono}">{SITUACIONES[d.situacion].nombre}</span>
        {#if d.critico}<span class="chapa aviso">De seguridad</span>{/if}
      </p>
      {#if d.situacion === 'retirado'}
        <p class="error">No se puede usar desde el {fecha(d.retirado)}: {d.retirado_motivo}</p>
      {/if}

      {#if actual}
        <section>
          <h2>Lo que vale ahora <span class="muted sub">· revisión {actual.numero}</span></h2>
          {#if d.situacion === 'caducado'}<p class="error">Caducó el {fecha(actual.caduca)}.</p>{/if}
          <ContenidoRevision r={actual} documento={d.puede_editar ? d.id : 0} alCambiar={recargar} />
          <p class="muted">
            Vale desde el {fecha(actual.vigor_desde)} · lo aprobó {actual.aprobada_por ?? '—'}{actual.revisar
              ? ` · se revisa el ${fecha(actual.revisar)}`
              : ''}{actual.caduca && d.situacion !== 'caducado' ? ` · caduca el ${fecha(actual.caduca)}` : ''}
          </p>
        </section>
      {/if}
      {#if programada}
        <section>
          <h2>Lo próximo <span class="muted sub">· revisión {programada.numero}</span></h2>
          <p>Empieza a valer el {fecha(programada.vigor_desde)}: {programada.cambios}</p>
          <ContenidoRevision r={programada} />
        </section>
      {/if}
      {#if abierta}
        {#key d.version}
          <RevisionAbierta
            {d}
            r={abierta}
            yo={sesion.yo?.id ?? 0}
            alGuardar={recargar}
            alBorrar={() => goto(resolve('/documentos'))}
          />
        {/key}
      {/if}

      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      {#if panel === 'nueva'}
        <form class="formulario" onsubmit={(e) => empezar(e, d.version)}>
          <label class="campo">
            <span><Icono nombre="pencil" tamano={16} />Qué cambia</span><input
              required
              maxlength="500"
              bind:value={motivo}
            />
          </label>
          <div class="campo">
            <span><Icono nombre="copy" tamano={16} />Partir de la anterior</span><Interruptor
              bind:marcado={copiar}
              texto={copiar ? 'Sí, con su texto y sus archivos' : 'No, en blanco'}
              etiqueta="Partir de la anterior"
            />
          </div>
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado}>Empezar la revisión</button>
            <button class="btn sutil" type="button" onclick={() => (panel = '')}>Cancelar</button>
          </div>
        </form>
      {:else if panel === 'retirar'}
        <Afecta {id} />
        <form class="formulario" onsubmit={(e) => retirar(e, d.version)}>
          <label class="campo">
            <span><Icono nombre="pencil" tamano={16} />Por qué</span><input
              required
              maxlength="300"
              bind:value={motivo}
            />
          </label>
          <div class="campo">
            <span><Icono nombre="shield-check" tamano={16} />Es peligroso usarlo</span><Interruptor
              bind:marcado={riesgo}
              texto={riesgo ? 'Sí: avisar ya a quien tenga trabajos abiertos' : 'No'}
              etiqueta="Es peligroso usarlo"
            />
          </div>
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado}>Retirarlo</button>
            <button class="btn sutil" type="button" onclick={() => (panel = '')}>Cancelar</button>
          </div>
        </form>
      {:else}
        <p class="fila">
          {#if actual}
            <a class="btn" href={resolve('/documentos/[id]/copia/[copia]', { id: String(d.id), copia: '0' })}>
              Imprimir
            </a>
          {/if}
          {#if d.puede_editar && !abierta}
            <button class="btn" type="button" onclick={() => abrir('nueva')}>Nueva revisión</button>
          {/if}
          {#if d.puede_editar}
            <button class="btn" type="button" onclick={() => (editando = true)}>Cambiar la ficha</button>
          {/if}
          {#if sesion.puede('documentos.aprobar') && (actual || programada)}
            <button class="btn" type="button" onclick={() => abrir('retirar')}>Retirarlo</button>
          {/if}
        </p>
      {/if}

      {#key d.version}<Distribucion {id} />{/key}

      <h2>Ficha</h2>
      <dl class="rejilla">
        <div>
          <dt>Tipo</dt>
          <dd>{TIPOS[d.tipo]}</dd>
        </div>
        <div>
          <dt>Para qué vale</dt>
          <dd>
            {#if d.general}Toda la organización{/if}
            {#each d.modelos as m, i (i)}
              <div>{m.nombre}{tramo(m)}</div>
            {/each}
            {#each d.activos as a, i (a.id)}{i ? ', ' : ''}<a
                href={resolve('/activos/[id]', { id: String(a.id) })}
                title={a.nombre}
              >
                {a.codigo}
              </a>{/each}{d.activos.length && d.clases.length ? ', ' : ''}{d.clases
              .map((k) => `todas las de clase ${k.nombre}`)
              .join(', ')}
            {#if d.excluidas.length}
              <div class="muted">No vale para {d.excluidas.map((a) => a.codigo).join(', ')}</div>
            {/if}
            {#if d.sin_saber.length}
              <div>
                <span class="chapa aviso">No se sabe</span> si vale para {#each d.sin_saber as a, i (a.id)}{i
                    ? ', '
                    : ''}<a href={resolve('/activos/[id]', { id: String(a.id) })}>{a.codigo}</a>{/each}: revisa su
                número de serie.
              </div>
            {/if}
          </dd>
        </div>
        <div>
          <dt>Procedencia</dt>
          <dd>{[PROCEDENCIAS[d.procedencia], d.fabricante, d.referencia].filter(Boolean).join(' · ')}</dd>
        </div>
        <div>
          <dt>Idioma</dt>
          <dd>{IDIOMAS[d.idioma]}</dd>
        </div>
        <div>
          <dt>Responsable</dt>
          <dd>{d.responsable ?? '—'}</dd>
        </div>
        {#each d.datos as x (x.campo_id)}
          <div>
            <dt>{x.nombre}{x.retirado ? ' (ya no se pide)' : ''}</dt>
            <dd>
              {#if x.otro_id && x.otro}
                <a href={resolve('/documentos/[id]', { id: String(x.otro_id) })}>{x.otro}</a>
              {:else if x.otro_id}Un documento que no puedes ver
              {:else if x.clase === 'fecha'}{fecha(x.valor)}
              {:else if x.clase === 'si_no'}{x.valor === 'si' ? 'Sí' : 'No'}
              {:else if x.clase === 'numero'}{numero(Number(x.valor), 6)}
              {:else}{x.valor}{/if}
            </dd>
          </div>
        {/each}
        {#if d.codigos_antes}
          <div>
            <dt>Códigos que tuvo antes</dt>
            <dd>{d.codigos_antes.split(' ').join(', ')}</dd>
          </div>
        {/if}
      </dl>

      {#if d.revisiones.length > 1}
        {#key d.version}<CompararRevisiones revisiones={d.revisiones} />{/key}
      {/if}
      {#if antiguas.length}
        <h2>Revisiones de antes</h2>
        {#each antiguas as r (r.id)}
          <details>
            <summary>
              Revisión {r.numero} · del {fecha(r.vigor_desde)} al {fecha(r.vigor_hasta)} · {r.cambios}
            </summary>
            <p class="error">Ya no vale.</p>
            <ContenidoRevision {r} />
          </details>
        {/each}
      {/if}
      {#if d.eventos.length}
        <h2>Historial</h2>
        <ul class="historial">
          {#each d.eventos as e (e.id)}
            <li>
              <b>{EVENTOS[e.tipo]}</b>{e.numero ? `, revisión ${e.numero}` : ''}{e.motivo ? `: ${e.motivo}` : ''}
              <span class="muted">{fechaHora(e.creado)}{e.persona ? ` · ${e.persona}` : ''}</span>
            </li>
          {/each}
        </ul>
      {/if}
    {/if}
  {/snippet}
</Cargando>

<style>
  .sub {
    font-weight: 400;
    font-size: 15px;
  }
  dt {
    color: var(--muted);
    font-size: 13px;
  }
  dd {
    margin: 0;
  }
  form {
    max-width: 760px;
    margin: 12px 0;
  }
  details {
    margin-bottom: 10px;
  }
  .historial {
    padding-left: 18px;
  }
</style>
