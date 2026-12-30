<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { avisosDe, detalle, type Entrega, type Ficha, MODOS, type Que, SUCESOS } from './vista.ts';

  /** Lo que tiene una persona y lo que ha tenido. `mias`: es la propia persona quien mira. */
  let {
    ficha,
    mias = false,
    persona_id = 0,
    alCambiar,
  }: { ficha: Ficha; mias?: boolean; persona_id?: number; alCambiar: () => unknown } = $props();
  const hoy = fechaLocal();
  // Lo gastado sale aquí hasta que diga que lo ha recibido.
  const ahora = $derived(ficha.entregas.filter((e) => e.quedan > 0 || e.respuesta === null));
  const antes = $derived(ficha.entregas.filter((e) => !ahora.includes(e)));
  let abierta = $state<number | null>(null);
  let que = $state<Que | 'no_conforme'>('devuelve');
  let cantidad = $state<number | null>(1);
  let nota = $state('');
  let vuelve = $state('');
  let almacen_id = $state<number | null>(null);
  let otra = $state<number | null>(null);
  const form = new EstadoForm();
  const almacenes = $derived(mias ? Promise.resolve([]) : api('GET', '/api/almacen/almacenes').catch(() => []));
  const personas = $derived(mias ? Promise.resolve([]) : api('GET', '/api/entregas').catch(() => []));
  const conMotivo = $derived(que === 'danado' || que === 'perdido' || que === 'desechado' || que === 'no_conforme');

  function abrir(e: Entrega, q: typeof que) {
    [abierta, que, cantidad, nota, vuelve, otra] = [e.id, q, e.quedan, '', '', null];
    form.error = '';
    void almacenes.then((as) => (almacen_id ??= as.find((a) => a.activo)?.id ?? null));
  }
  const responder = (e: Entrega, respuesta: 'recibido' | 'no_conforme') =>
    form.run(async () => {
      await api('POST', '/api/entregas/{id}/respuesta', {
        ...{ params: { id: e.id }, body: { respuesta, nota: respuesta === 'recibido' ? '' : nota.trim() } },
      });
      avisos.ok('Apuntado');
      abierta = null;
      await alCambiar();
    });
  const apuntar = (e: Entrega, q: Que) =>
    form.run(async () => {
      await api('POST', '/api/entregas/{id}/sucesos', {
        params: { id: e.id },
        body: {
          ...{ que: q, nota: q === 'comprueba' ? '' : nota.trim() },
          ...(q === 'comprueba' || q === 'amplia' ? {} : { cantidad: cantidad ?? e.quedan }),
          ...(q === 'devuelve' || q === 'danado' ? { almacen_id } : {}),
          ...(q === 'pasa' ? { persona_id: otra } : {}),
          ...(q === 'amplia' ? { vuelve } : {}),
        },
      });
      avisos.ok('Apuntado');
      abierta = null;
      await alCambiar();
    });
  function enviar(ev: SubmitEvent, e: Entrega) {
    ev.preventDefault();
    void (que === 'no_conforme' ? responder(e, 'no_conforme') : apuntar(e, que));
  }
</script>

{#snippet cabeza(e: Entrega)}
  <strong>{e.nombre}</strong>
  <span class="muted">{detalle(e)}</span>
{/snippet}

{#if form.error && abierta === null}<p class="error" role="alert">{form.error}</p>{/if}
{#if ahora.length}
  <ul>
    {#each ahora as e (e.id)}
      <li>
        <div>{@render cabeza(e)}</div>
        <div class="muted">
          {MODOS[e.modo].corto}, dado el {fecha(e.fecha)}{e.entregado_por ? ` por ${e.entregado_por}` : ''}{e.estado
            ? `. ${e.estado}`
            : ''}{e.modo !== 'gasto' && e.quedan < e.cantidad ? `. Le quedan ${numero(e.quedan)}` : ''}
        </div>
        <div class="fila">
          {#each avisosDe(e, hoy) as a (a.texto)}<span class="chapa {a.tono}">{a.texto}</span>{/each}
        </div>
        <div class="fila no-imprimir">
          {#if mias && e.respuesta === null}
            <button
              class="btn primario"
              type="button"
              disabled={form.ocupado}
              aria-label="He recibido bien {e.nombre}"
              onclick={() => void responder(e, 'recibido')}
            >
              Lo he recibido bien
            </button>
            <button
              class="btn"
              type="button"
              aria-label="{e.nombre} no está bien"
              onclick={() => abrir(e, 'no_conforme')}
            >
              No está bien
            </button>
          {:else if mias && e.quedan > 0}
            <button
              class="btn"
              type="button"
              disabled={form.ocupado}
              aria-label="Sigo teniendo {e.nombre}"
              onclick={() => void apuntar(e, 'comprueba')}
            >
              Lo sigo teniendo
            </button>
          {:else if !mias && e.quedan > 0}
            <button class="btn" type="button" aria-label="{e.nombre} vuelve" onclick={() => abrir(e, 'devuelve')}>
              Lo devuelve
            </button>
            <button
              class="btn sutil"
              type="button"
              aria-label="Otra cosa con {e.nombre}"
              onclick={() => abrir(e, 'pasa')}
            >
              Otra cosa…
            </button>
          {/if}
          {#if e.comprobado}<span class="muted">Comprobado el {fecha(e.comprobado)}</span>{/if}
        </div>
        {#if abierta === e.id}
          <form class="formulario no-imprimir" onsubmit={(ev) => enviar(ev, e)}>
            {#if que !== 'no_conforme'}
              <label class="campo">
                Qué ha pasado
                <select bind:value={que}>
                  {#each Object.entries(SUCESOS) as [v, s] (v)}
                    {#if v !== 'amplia' || e.modo === 'prestamo'}<option value={v}>{s.accion}</option>{/if}
                  {/each}
                </select>
              </label>
              {#if e.quedan > 1 && que !== 'amplia' && que !== 'comprueba'}
                <label class="campo">
                  Cuántos <input type="number" required min="0.001" step="any" max={e.quedan} bind:value={cantidad} />
                </label>
              {/if}
              {#if (que === 'devuelve' || que === 'danado') && e.repuesto_id !== null}
                {#await almacenes then as}
                  <label class="campo">
                    A qué almacén vuelve
                    <select required bind:value={almacen_id}>
                      {#each as.filter((a) => a.activo) as a (a.id)}<option value={a.id}>{a.nombre}</option>{/each}
                    </select>
                  </label>
                {/await}
              {/if}
              {#if que === 'pasa'}
                {#await personas then ps}
                  <label class="campo">
                    A quién
                    <select required bind:value={otra}>
                      <option value={null}>Elige…</option>
                      {#each ps.filter((p) => p.sigue && p.id !== persona_id) as p (p.id)}
                        <option value={p.id}>{p.nombre}</option>
                      {/each}
                    </select>
                  </label>
                {/await}
              {:else if que === 'amplia'}
                <label class="campo">Hasta cuándo <CampoFecha required min={hoy} bind:value={vuelve} /></label>
              {/if}
            {/if}
            {#if que !== 'comprueba'}
              <label class="campo">
                {conMotivo ? 'Qué ha pasado' : 'Nota'}
                <input
                  required={conMotivo}
                  maxlength="300"
                  placeholder={conMotivo ? '' : 'Si hace falta'}
                  bind:value={nota}
                />
              </label>
            {/if}
            {#if que === 'danado' || que === 'perdido' || que === 'desechado'}
              <p class="muted">
                {e.instrumento_id !== null
                  ? 'El aparato queda fuera de servicio.'
                  : que === 'danado' && e.lote
                    ? 'Si tiene número de serie, vuelve al almacén apartado y no se puede volver a dar.'
                    : 'No vuelve a contar en las existencias del almacén.'}
              </p>
            {/if}
            {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
            <div class="fila">
              <button class="btn primario" disabled={form.ocupado}>Apuntar</button>
              <button class="btn" type="button" onclick={() => (abierta = null)}>Cancelar</button>
            </div>
          </form>
        {/if}
      </li>
    {/each}
  </ul>
{:else}<p class="muted">{mias ? 'No tienes nada a tu nombre.' : 'No tiene nada.'}</p>{/if}

{#if antes.length}
  <details>
    <summary>Lo que tuvo antes ({antes.length})</summary>
    <ul>
      {#each antes as e (e.id)}
        <li>
          <div>{@render cabeza(e)}</div>
          <div class="muted">
            Dado el {fecha(e.fecha)}.
            {#each e.sucesos.filter((s) => s.que !== 'comprueba') as s, i (i)}
              {SUCESOS[s.que].hecho}{e.cantidad > 1 ? ` (${numero(s.cantidad)})` : ''} el {fecha(s.creado)}{s.nota
                ? `: ${s.nota}`
                : ''}.
            {:else}
              Para gastar.
            {/each}
          </div>
        </li>
      {/each}
    </ul>
  </details>
{/if}

<style>
  ul {
    list-style: none;
    padding: 0;
    max-width: 820px;
  }
  li {
    display: grid;
    gap: 6px;
    padding: 12px 0;
    border-bottom: 1px solid var(--border);
    break-inside: avoid;
  }
  .fila {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 10px;
  }
  form {
    max-width: 480px;
  }
  .chapa {
    white-space: normal;
    border-radius: 14px;
  }
  summary {
    cursor: pointer;
  }
</style>
