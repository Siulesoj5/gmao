<script lang="ts">
  import { api, mensajeDeError } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { ACEPTA_TODO, separar, terminacion } from './elegidos.ts';
  import { type Entidad, subirArchivo } from './subir.ts';
  import { conFicha } from '#lib/features/usuarios/ficha-breve.svelte.ts';
  import ZonaSoltar from './ZonaSoltar.svelte';

  /** Fotos y archivos de una orden, una máquina o la revisión de un documento: verlos, añadir (con la cámara del móvil o arrastrándolos) y borrar. */
  let {
    entidad,
    id,
    yo,
    puedeSubir,
    puedeBorrarTodo = false,
    puedeFirmar = false,
    principal = null,
    alElegirPrincipal,
  }: {
    entidad: Entidad;
    id: number;
    yo: number;
    puedeSubir: boolean;
    puedeBorrarTodo?: boolean;
    /** Revisar y firmar lo de calidad. Se puede aunque la ficha ya esté cerrada. */
    puedeFirmar?: boolean;
    /** La foto que representa a la máquina, y qué hacer al elegir otra (null: ninguna). */
    principal?: number | null;
    alElegirPrincipal?: (id: number | null) => Promise<void>;
  } = $props();

  /** El título de una persona es una foto o un PDF; en lo demás caben también planos, hojas de cálculo y copias. */
  const todo = $derived(entidad !== 'habilitacion');
  let lista = $state<Awaited<ReturnType<typeof cargar>>>([]);
  let ampliada = $state<number | null>(null);
  const form = new EstadoForm();

  function cargar() {
    return api('GET', '/api/adjuntos', { query: { entidad, id } });
  }
  async function recargar() {
    lista = await cargar();
  }
  $effect(() => {
    void id;
    void recargar();
  });

  function elegir(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const archivos = [...(input.files ?? [])];
    input.value = '';
    subir(archivos);
  }

  /** Sube uno a uno; si alguno falla, los demás se suben igual y se dice cuál no y por qué. */
  function subir(archivos: File[]) {
    if (!archivos.length) return;
    void form.run(async () => {
      const { validos, rechazados } = separar(archivos, true, todo);
      const fallos = rechazados.map(
        (a) => `«${a.name}»: ${todo ? 'ese tipo de archivo no se admite' : 'solo se pueden subir fotos o PDF'}`,
      );
      let subidos = 0;
      for (const a of validos) {
        try {
          const retenido = await subirArchivo(entidad, id, a);
          if (retenido) fallos.push(`«${a.name}» se ha guardado pero queda retenido: ${retenido}`);
          subidos++;
        } catch (e) {
          fallos.push(`«${a.name}»: ${mensajeDeError(e)}`);
        }
      }
      if (subidos) {
        avisos.ok(subidos === 1 ? 'Archivo añadido' : `${subidos} archivos añadidos`);
        await recargar();
      }
      form.error = fallos.join(' · ');
    });
  }

  function borrar(a: (typeof lista)[number]) {
    if (!confirm(`¿Borrar «${a.nombre}»?`)) return;
    void form.run(async () => {
      await api('DELETE', '/api/adjuntos/{id}', { params: { id: a.id } });
      await recargar();
    });
  }
  let motivos = $state<Record<number, string>>({});
  function liberar(a: (typeof lista)[number]) {
    void form.run(async () => {
      await api('POST', '/api/adjuntos/{id}/liberar', {
        params: { id: a.id },
        body: { motivo: (motivos[a.id] ?? '').trim() },
      });
      avisos.ok('Ya se puede abrir');
      await recargar();
    });
  }
  let firmando = $state<number | null>(null);
  let notaFirma = $state('');
  function firmar(a: (typeof lista)[number], resultado: 'vale' | 'no_vale') {
    void form.run(async () => {
      await api('POST', '/api/adjuntos/{id}/firmas', {
        params: { id: a.id },
        body: { resultado, nota: notaFirma.trim(), huella: a.huella! },
      });
      avisos.ok('Firmado');
      [firmando, notaFirma] = [null, ''];
      await recargar();
    });
  }
  const url = (a: { id: number }) => `/api/adjuntos/${a.id}`;
</script>

<section class="adjuntos" class:no-imprimir={lista.length === 0}>
  {#snippet contenido()}
    <div class="fila cabeza">
      <h3>
        {entidad === 'revision'
          ? 'Archivos'
          : entidad === 'calibracion'
            ? 'Certificado'
            : entidad === 'habilitacion'
              ? 'Foto o PDF'
              : 'Fotos y documentos'}
      </h3>
      {#if puedeSubir}
        <label class="btn">
          {form.ocupado ? 'Subiendo…' : todo ? 'Añadir foto o archivo' : 'Añadir foto o PDF'}
          <input
            type="file"
            accept={todo ? ACEPTA_TODO : 'image/*,application/pdf'}
            multiple
            hidden
            onchange={elegir}
            disabled={form.ocupado}
          />
        </label>
      {/if}
    </div>
    {#if puedeSubir}
      <p class="muted">
        {#if todo}Fotos, PDF, hojas de cálculo, planos y copias de autómatas, hasta 1,5 MB cada uno.{/if}
        <span class="solo-raton">También puedes arrastrarlos aquí.</span>
      </p>
    {/if}
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    {#if lista.length === 0}
      <p class="muted">
        {entidad === 'calibracion' ? 'Sin guardar todavía.' : 'Sin fotos ni documentos.'}{entidad === 'activo'
          ? ' Aquí van la placa de características y otras fotos. Los manuales y planos, mejor en «Documentos», con su revisión.'
          : ''}
      </p>
    {:else}
      <ul>
        {#each lista as a (a.id)}
          <li>
            {#if a.retenido}
              <span class="pdf retenido">Retenido</span>
            {:else if a.tipo.startsWith('image/')}
              <button
                type="button"
                class="miniatura si-imprimir"
                onclick={() => (ampliada = a.id)}
                aria-label={`Ver ${a.nombre}`}
              >
                <img src={url(a)} alt={a.nombre} loading="lazy" />
              </button>
            {:else if a.tipo === 'application/pdf'}
              <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- es un archivo de la API, no una pantalla -->
              <a class="pdf" href={url(a)} target="_blank" rel="noopener">PDF</a>
            {:else}
              <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- es un archivo de la API, no una pantalla -->
              <a class="pdf" href={url(a)} download={a.nombre} aria-label="Descargar {a.nombre}">
                {terminacion(a.nombre).toUpperCase()}<small>Descargar</small>
              </a>
            {/if}
            <span class="pie">
              <span title={a.huella ? `Huella SHA-256: ${a.huella}` : undefined}>{a.nombre}</span>
              {#if a.retenido}
                <span>No se puede abrir: {a.retenido}.</span>
                {#if puedeBorrarTodo}
                  <input
                    placeholder="Por qué es de fiar"
                    aria-label="Por qué es de fiar {a.nombre}"
                    maxlength="300"
                    bind:value={motivos[a.id]}
                  />
                  <button
                    class="btn"
                    type="button"
                    disabled={form.ocupado || !motivos[a.id]?.trim()}
                    onclick={() => liberar(a)}
                  >
                    Permitir abrirlo
                  </button>
                {/if}
              {/if}
              <span class="muted">
                <span {...conFicha(a.subido_por_id, a.subido_por)}>{a.subido_por ?? '—'}</span> · {fechaHora(a.creado)}
              </span>
              {#if a.firma}
                <span>
                  <span class="chapa {a.firma === 'vale' ? 'bien' : 'alerta'}">
                    {a.firma === 'vale' ? 'Revisado: vale' : 'Revisado: no vale'}
                  </span>
                  {a.firma_nota}
                  <span class="muted">{a.firmado_por ?? '—'} · {fechaHora(a.firmado!)}</span>
                </span>
              {/if}
              {#if puedeFirmar && !a.retenido && a.huella && a.subido_por_id !== yo}
                {#if firmando === a.id}
                  <input
                    placeholder="Nota. Si no vale, por qué"
                    aria-label="Nota sobre {a.nombre}"
                    maxlength="300"
                    bind:value={notaFirma}
                  />
                  <span class="fila">
                    <button class="btn" type="button" disabled={form.ocupado} onclick={() => firmar(a, 'vale')}>
                      Vale
                    </button>
                    <button
                      class="btn"
                      type="button"
                      disabled={form.ocupado || !notaFirma.trim()}
                      onclick={() => firmar(a, 'no_vale')}
                    >
                      No vale
                    </button>
                    <button class="btn sutil" type="button" onclick={() => (firmando = null)}>Cancelar</button>
                  </span>
                {:else}
                  <button
                    class="btn sutil"
                    type="button"
                    onclick={() => ([firmando, notaFirma, form.error] = [a.id, '', ''])}
                  >
                    {a.firma ? 'Revisarlo otra vez' : 'Revisarlo y firmar'}
                  </button>
                {/if}
              {/if}
              {#if alElegirPrincipal && puedeSubir && !a.retenido && a.tipo.startsWith('image/')}
                <button
                  class="btn sutil"
                  type="button"
                  disabled={form.ocupado}
                  onclick={() => void form.run(() => alElegirPrincipal(a.id === principal ? null : a.id))}
                >
                  {a.id === principal ? 'Dejar de usarla de principal' : 'Usarla de foto principal'}
                </button>
              {/if}
              {#if a.firma !== 'vale' && (puedeBorrarTodo || a.subido_por_id === yo)}
                <button class="btn sutil" type="button" onclick={() => borrar(a)}>Borrar</button>
              {/if}
            </span>
          </li>
        {/each}
      </ul>
    {/if}
  {/snippet}
  {#if puedeSubir}
    <ZonaSoltar activa={!form.ocupado} alSoltar={subir}>{@render contenido()}</ZonaSoltar>
  {:else}
    {@render contenido()}
  {/if}
</section>

{#if ampliada !== null}
  <div
    class="visor"
    role="dialog"
    aria-label="Foto"
    tabindex="-1"
    onkeydown={(e) => e.key === 'Escape' && (ampliada = null)}
  >
    <button class="btn" type="button" onclick={() => (ampliada = null)}>Cerrar</button>
    <img src={url({ id: ampliada })} alt="" />
  </div>
{/if}

<style>
  .adjuntos {
    margin-top: 16px;
  }
  @media print {
    .adjuntos {
      margin-top: 24px;
    }
  }
  .cabeza {
    justify-content: space-between;
  }
  h3 {
    margin: 0;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 8px 0 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
    align-items: start;
    gap: 12px;
  }
  li,
  .pie {
    grid-template-columns: minmax(0, 1fr);
  }
  .pie input {
    min-width: 0;
    width: 100%;
  }
  li {
    display: grid;
    gap: 4px;
    font-size: 13px;
  }
  .miniatura {
    padding: 0;
    border: 0;
    background: var(--panel-2);
    cursor: zoom-in;
    aspect-ratio: 4 / 3;
    border-radius: 6px;
    overflow: hidden;
  }
  .miniatura img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .pdf {
    display: grid;
    place-content: center;
    aspect-ratio: 4 / 3;
    background: var(--panel-2);
    border-radius: 6px;
    font-weight: 700;
    text-decoration: none;
  }
  .pdf small {
    font-weight: 400;
  }
  .pdf:has(small) {
    justify-items: center;
  }
  .retenido {
    color: var(--muted);
    border: 1px dashed currentColor;
  }
  .pie {
    display: grid;
    gap: 2px;
    word-break: break-word;
  }
  .visor {
    position: fixed;
    inset: 0;
    background: rgb(0 0 0 / 0.85);
    display: grid;
    grid-template-rows: auto 1fr;
    justify-items: end;
    padding: 16px;
    z-index: 50;
  }
  .visor img {
    max-width: 100%;
    max-height: 85vh;
    justify-self: center;
    align-self: center;
  }
</style>
