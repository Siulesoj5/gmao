<script lang="ts">
  import { untrack } from 'svelte';
  import { api } from '#lib/api/client.ts';
  import Adjuntos from '#lib/features/adjuntos/Adjuntos.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaLocal } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import Afecta from './Afecta.svelte';
  import ContenidoRevision from './ContenidoRevision.svelte';
  import type { Documento, Revision } from './etiquetas.ts';
  import PedirVistos from './PedirVistos.svelte';
  import Vistos from './Vistos.svelte';

  /** La revisión que se está preparando: escribirla y enviarla, o aprobarla y devolverla. */
  let {
    d,
    r,
    yo,
    alGuardar,
    alBorrar,
  }: { d: Documento; r: Revision; yo: number; alGuardar: () => void; alBorrar: () => void } = $props();

  let cambios = $state(untrack(() => r.cambios));
  let contenido = $state(untrack(() => r.contenido));
  let enlace = $state(untrack(() => r.enlace));
  let emision = $state(untrack(() => r.emision ?? ''));
  let desde = $state(fechaLocal());
  let revisar = $state('');
  let caduca = $state('');
  let devuelve = $state(false);
  let motivo = $state('');
  // Se propone a quien miró la revisión de antes.
  let revisores = $state<number[]>(
    untrack(() => d.revisiones.find((x) => x !== r)?.vistos.map((x) => x.usuario_id) ?? []).filter(
      (x) => x !== untrack(() => yo),
    ),
  );
  let enOrden = $state(false);
  const form = new EstadoForm();
  const params = $derived({ id: d.id });
  const cambiado = $derived(
    cambios !== r.cambios || contenido !== r.contenido || enlace !== r.enlace || emision !== (r.emision ?? ''),
  );
  const devuelta = $derived(d.eventos[0]?.tipo === 'devuelta' ? d.eventos[0].motivo : '');

  const guardarBorrador = () =>
    api('PUT', '/api/documentos/{id}/borrador', {
      params,
      body: { cambios: cambios.trim(), contenido, enlace: enlace.trim(), emision: emision || null, version: d.version },
    });
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    const enviar = (e.submitter as HTMLButtonElement | null)?.value === 'enviar';
    void form.run(async () => {
      const guarda = cambiado;
      if (guarda) await guardarBorrador();
      try {
        if (enviar)
          await api('POST', '/api/documentos/{id}/enviar', {
            params,
            body: { version: d.version + (guarda ? 1 : 0), revisores, en_orden: enOrden },
          });
      } catch (x) {
        // Lo escrito ya está guardado: se recarga para que no parezca que lo ha cambiado otra persona.
        if (guarda) {
          avisos.error(x instanceof Error ? x.message : 'No se ha podido enviar');
          return alGuardar();
        }
        throw x;
      }
      avisos.ok(enviar ? 'Enviado: ya les ha llegado el aviso' : 'Borrador guardado');
      alGuardar();
    });
  }
  function descartar() {
    if (!confirm(r.numero === 1 ? `¿Borrar «${d.titulo}»? Nunca se ha aprobado.` : '¿Descartar esta revisión?')) return;
    void form.run(async () => {
      const x = await api('DELETE', '/api/documentos/{id}/borrador', { params });
      avisos.ok(x.borrado ? 'Documento borrado' : 'Revisión descartada');
      if (x.borrado) alBorrar();
      else alGuardar();
    });
  }
  function aprobar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/documentos/{id}/aprobar', {
        params,
        body: { vigor_desde: desde, revisar: revisar || null, caduca: caduca || null, version: d.version },
      });
      avisos.ok('Aprobado');
      alGuardar();
    });
  }
  function devolver(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/documentos/{id}/devolver', {
        params,
        body: { motivo: motivo.trim(), version: d.version },
      });
      avisos.ok('Devuelto para corregir');
      alGuardar();
    });
  }
</script>

<section class="abierta">
  <h2>
    Revisión {r.numero}
    <span class="chapa {r.estado === 'borrador' ? 'gris' : 'aviso'}">
      {r.estado === 'borrador' ? 'Borrador' : 'Por aprobar'}
    </span>
  </h2>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  {#if r.estado === 'borrador' && d.puede_editar}
    {#if devuelta}<p class="aviso-devuelta"><b>Hay que corregir:</b> {devuelta}</p>{/if}
    <Adjuntos entidad="revision" id={r.id} {yo} puedeSubir puedeBorrarTodo />
    <form class="formulario" onsubmit={guardar}>
      <label class="campo">
        <span><Icono nombre="pencil" tamano={16} />Qué cambia</span><input
          required
          maxlength="500"
          bind:value={cambios}
        />
      </label>
      <label class="campo">
        <span><Icono nombre="file-text" tamano={16} />Texto</span><textarea
          rows="5"
          maxlength="20000"
          placeholder="Si no hay archivo, o para añadir algo"
          bind:value={contenido}></textarea>
      </label>
      <label class="campo">
        <span><Icono nombre="globe" tamano={16} />Enlace al original</span><input
          type="url"
          maxlength="500"
          placeholder="https://…"
          bind:value={enlace}
        />
      </label>
      <label class="campo">
        <span><Icono nombre="calendar" tamano={16} />Fecha del documento</span><CampoFecha bind:value={emision} />
      </label>
      <PedirVistos {yo} bind:elegidos={revisores} bind:enOrden />
      <div class="fila">
        <button class="btn primario" value="enviar" disabled={form.ocupado}>Enviar a aprobar</button>
        <button class="btn" value="guardar" disabled={form.ocupado || !cambiado}>Guardar borrador</button>
        <button class="btn sutil" type="button" disabled={form.ocupado} onclick={descartar}>
          {r.numero === 1 ? 'Borrar el documento' : 'Descartar'}
        </button>
      </div>
    </form>
  {:else}
    <p>
      <b>Qué cambia:</b>
      {r.cambios}{#if r.autor}<span class="muted">{` · ${r.autor}`}</span>{/if}
    </p>
    <ContenidoRevision {r} />
    {#if r.estado === 'en_revision'}
      <Vistos {d} {r} {alGuardar} />
      {#if d.no_puede_aprobar}
        <p class="muted">{d.no_puede_aprobar}.</p>
      {:else if !devuelve}
        <Afecta id={d.id} />
        <form class="formulario" onsubmit={aprobar}>
          <label class="campo">
            <span><Icono nombre="calendar" tamano={16} />Vale desde</span><CampoFecha bind:value={desde} />
          </label>
          <label class="campo">
            <span><Icono nombre="repeat" tamano={16} />Hay que revisarlo el</span><CampoFecha bind:value={revisar} />
            <small class="muted">Se avisa un mes antes. Mientras tanto sigue valiendo.</small>
          </label>
          <label class="campo">
            <span><Icono nombre="timer" tamano={16} />Caduca el</span><CampoFecha bind:value={caduca} />
            <small class="muted">Solo si lo pone el documento, como un certificado.</small>
          </label>
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado}>Aprobar</button>
            <button class="btn" type="button" onclick={() => (devuelve = true)}>Devolver para corregir</button>
          </div>
        </form>
      {:else}
        <form class="formulario" onsubmit={devolver}>
          <label class="campo">
            <span><Icono nombre="pencil" tamano={16} />Qué hay que corregir</span><textarea
              required
              rows="3"
              maxlength="500"
              bind:value={motivo}></textarea>
          </label>
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado}>Devolver</button>
            <button class="btn sutil" type="button" onclick={() => (devuelve = false)}>Cancelar</button>
          </div>
        </form>
      {/if}
    {/if}
  {/if}
</section>

<style>
  h2 {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }
  form {
    margin-top: 12px;
    max-width: 760px;
  }
  .aviso-devuelta {
    border-left: 3px solid var(--warn);
    padding-left: 10px;
  }
</style>
