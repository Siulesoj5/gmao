<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { ESTADOS_MAQUINA, fechaCorta } from './etiquetas.ts';

  /** Lo que contó quien avisó, lo que se le pregunta, las notas internas y los avisos repetidos que se unen. */
  type Orden = Respuesta<'/api/ordenes/{id}'>;
  type Tipo = 'mensaje' | 'pregunta' | 'nota';
  let { orden, planifica, alCambiar }: { orden: Orden; planifica: boolean; alCambiar: () => void } = $props();
  const sesion = leerSesion();
  const params = $derived({ id: orden.id });
  const datos = $derived(api('GET', '/api/ordenes/{id}/conversacion', { params }));
  // Las otras averías abiertas de la máquina, por si este aviso repite una.
  const otras = $derived(
    planifica && orden.estado === 'aviso'
      ? api('GET', '/api/ordenes/en-maquina/{activo}', { params: { activo: orden.activo_id } }).then(
          (l) => l.filter((o) => o.id !== orden.id),
          () => [],
        )
      : Promise.resolve([]),
  );
  const TIPOS: Record<Tipo, string> = {
    mensaje: 'Mensaje para quien avisó',
    pregunta: 'Pregunta a quien avisó',
    nota: 'Nota interna',
  };
  let texto = $state('');
  let elegido = $state<Tipo | null>(null);
  const form = new EstadoForm();
  const soyQuienAviso = $derived(orden.solicitante_id === sesion.yo!.id);

  function enviar(e: SubmitEvent, porDefecto: Tipo) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/ordenes/{id}/mensajes', {
        params,
        body: { tipo: elegido ?? porDefecto, texto: texto.trim() },
      });
      texto = '';
      alCambiar();
    });
  }
  const unir = (orden_id: number) =>
    form.run(async () => {
      await api('POST', '/api/ordenes/{id}/unir', { params, body: { orden_id } });
      avisos.ok(`Unido a la orden ${orden_id}`);
      alCambiar();
    });
</script>

<Cargando promesa={datos}>
  {#snippet children(d)}
    {@const visto = ESTADOS_MAQUINA.find((x) => x.valor === d.estado_observado)}
    {#if visto || d.detectada}
      <p class="muted">
        {visto ? `Quien avisó dice: «${visto.texto}».` : ''}
        {d.detectada ? `Pasa desde el ${fecha(d.detectada)}.` : ''}
      </p>
    {/if}
    {#if d.duplicada_de}
      <p class="panel" role="status">
        Este aviso repetía otro.
        {#if planifica || sesion.puede('ordenes.ver_todas')}
          Sigue en la <a href={resolve('/ordenes/[id]', { id: String(d.duplicada_de) })}>orden {d.duplicada_de}</a>.
        {:else}Se está siguiendo allí, y te avisaremos cuando se arregle.{/if}
      </p>
    {/if}
    {#if d.unidas.length}
      <p>
        También avisaron de esto en:
        {#each d.unidas as x, i (x.id)}{i ? ', ' : ''}<a href={resolve('/ordenes/[id]', { id: String(x.id) })}>
            {x.id} · {x.titulo}
          </a>{/each}
      </p>
    {/if}
    {#await otras then lista}
      {#if lista.length}
        <div class="panel">
          <p>¿Es lo mismo que otra avería abierta de esta máquina?</p>
          <ul>
            {#each lista as x (x.id)}
              <li>
                <a href={resolve('/ordenes/[id]', { id: String(x.id) })}>{x.id} · {x.titulo}</a>
                <button class="btn sutil" type="button" disabled={form.ocupado} onclick={() => unir(x.id)}>
                  Es lo mismo: unirlo
                </button>
              </li>
            {/each}
          </ul>
        </div>
      {/if}
    {/await}

    <section>
      <h2>Mensajes</h2>
      {#if d.espera_respuesta}
        <p class="chapa aviso">
          {soyQuienAviso
            ? 'Mantenimiento espera tu respuesta'
            : `Esperando respuesta desde el ${fechaCorta(d.espera_respuesta)}`}
        </p>
      {/if}
      {#each d.mensajes as m (m.id)}
        <article class={m.tipo}>
          <p class="muted">
            <strong>{m.usuario ?? 'Alguien'}</strong> · {fechaCorta(m.creado)}
            {#if m.tipo === 'nota'}<span class="chapa gris">Nota interna</span>{/if}
            {#if m.tipo === 'pregunta'}<span class="chapa aviso">Pregunta</span>{/if}
          </p>
          <p class="texto">{m.texto}</p>
        </article>
      {:else}<p class="muted">Todavía no hay ninguno.</p>{/each}
      {#if d.puede_anotar || soyQuienAviso}
        {@const opciones = [
          ...(d.puede_preguntar ? (['pregunta'] as const) : []),
          ...(orden.solicitante_id !== null ? (['mensaje'] as const) : []),
          ...(d.puede_anotar ? (['nota'] as const) : []),
        ]}
        {@const porDefecto = soyQuienAviso ? 'mensaje' : opciones[0]!}
        <form onsubmit={(e) => enviar(e, porDefecto)}>
          {#if opciones.length > 1 && !(soyQuienAviso && !d.puede_anotar)}
            <select aria-label="Tipo de mensaje" bind:value={() => elegido ?? porDefecto, (v) => (elegido = v)}>
              {#each opciones as t (t)}<option value={t}>
                  {t === 'mensaje' && soyQuienAviso ? 'Mensaje' : TIPOS[t]}
                </option>{/each}
            </select>
          {/if}
          <textarea required rows="2" maxlength="2000" aria-label="Escribe un mensaje" bind:value={texto}></textarea>
          <button class="btn" disabled={form.ocupado}>Enviar</button>
        </form>
      {/if}
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    </section>
  {/snippet}
</Cargando>

<style>
  section {
    max-width: 760px;
    margin: 24px 0;
  }
  article {
    border-left: 3px solid var(--border);
    padding: 2px 0 2px 12px;
    margin: 0 0 12px;
  }
  article.pregunta {
    border-color: var(--warn);
  }
  article p {
    margin: 0 0 2px;
  }
  .texto {
    white-space: pre-line;
    overflow-wrap: anywhere;
  }
  form {
    display: grid;
    gap: 8px;
    justify-items: start;
  }
  textarea {
    width: 100%;
  }
</style>
