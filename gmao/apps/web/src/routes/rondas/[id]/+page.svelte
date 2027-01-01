<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import { NIVELES } from '#lib/features/preventivo/etiquetas.ts';
  import SelectorInstrumento from '#lib/features/instrumentos/SelectorInstrumento.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, numero } from '#lib/ui/formato.ts';

  /**
   * Hacer una ronda desde el móvil: un punto detrás de otro, con la última medida y los límites a la vista. Cada
   * medida se guarda al momento; si pasa de la alarma o la tendencia llega pronto a ella, se crea la orden.
   */
  const id = $derived(Number(page.params.id));
  const ronda = $derived(api('GET', '/api/rondas/{id}', { params: { id } }));
  let paso = $state(0);
  let valor = $state<number | null>(null);
  let comentario = $state('');
  let instrumento_id = $state(0);
  const hechos = $state<Record<number, { valor: number; nivel: keyof typeof NIVELES; orden: number | null }>>({});
  const form = new EstadoForm();

  function guardar(e: SubmitEvent, puntoId: number, total: number) {
    e.preventDefault();
    void form.run(async () => {
      const r = await api('POST', '/api/puntos/{id}/lecturas', {
        params: { id: puntoId },
        body: { valor: valor ?? 0, comentario: comentario.trim(), instrumento_id: instrumento_id || null },
      });
      hechos[puntoId] = { valor: valor ?? 0, nivel: r.nivel, orden: r.orden_id };
      valor = null;
      comentario = '';
      if (paso < total - 1) paso++;
    });
  }
</script>

<p><a href={resolve('/rondas')}>← Rondas</a></p>
<Cargando promesa={ronda}>
  {#snippet children(r)}
    <h1>{r.nombre}</h1>
    {#if r.descripcion}<p class="muted">{r.descripcion}</p>{/if}
    <p>{Object.keys(hechos).length} de {r.puntos.length} medidos</p>
    <ol class="pasos">
      {#each r.puntos as p, i (p.id)}
        {@const h = hechos[p.id]}
        <li class:actual={i === paso} class:hecho={h}>
          <button class="titulo si-imprimir" type="button" onclick={() => (paso = i)}>
            <strong>{p.activo_codigo}</strong> · {p.nombre}
            {#if h}
              <span class="chapa {NIVELES[h.nivel].tono}">{numero(h.valor)} {p.unidad}</span>
            {:else if p.toca_medir}
              <span class="chapa aviso">Toca</span>
            {/if}
          </button>
          {#if i === paso}
            <div class="detalle">
              {#if p.instrucciones}<p class="instrucciones">{p.instrucciones}</p>{/if}
              <p class="muted">
                Última: {p.ultimo_valor === null
                  ? '—'
                  : `${numero(p.ultimo_valor)} ${p.unidad} (${fecha(p.ultima_fecha)})`} · alerta {p.valor_alerta ===
                null
                  ? '—'
                  : numero(p.valor_alerta)} · alarma {numero(p.valor_alarma)}{p.alarma_contraria === null
                  ? ''
                  : ` y ${numero(p.alarma_contraria)}`}
                {p.unidad}
              </p>
              {#if h?.orden}
                <p class="error">
                  Se ha creado la <a href={resolve('/ordenes/[id]', { id: String(h.orden) })}>OT {h.orden}</a>.
                </p>
              {/if}
              <form class="fila medir" onsubmit={(e) => guardar(e, p.id, r.puntos.length)}>
                <input
                  type="number"
                  step="any"
                  inputmode="decimal"
                  required
                  aria-label={`Valor en ${p.unidad}`}
                  bind:value={valor}
                />
                <span>{p.unidad}</span>
                {#key p.magnitud}<SelectorInstrumento magnitud={p.magnitud} bind:valor={instrumento_id} />{/key}
                <input class="comentario" placeholder="Comentario (opcional)" maxlength="300" bind:value={comentario} />
                <button class="btn primario" disabled={form.ocupado}>Guardar y seguir</button>
                {#if i < r.puntos.length - 1}
                  <button class="btn sutil" type="button" onclick={() => paso++}>Saltar</button>
                {/if}
              </form>
              {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
            </div>
          {/if}
        </li>
      {/each}
    </ol>
    {#if Object.keys(hechos).length === r.puntos.length}
      <p class="chapa bien">Ronda terminada.</p>
    {/if}
  {/snippet}
</Cargando>

<style>
  .pasos {
    display: grid;
    gap: 8px;
    padding-left: 22px;
  }
  .pasos li {
    border-left: 3px solid transparent;
    padding-left: 8px;
  }
  .pasos li.actual {
    border-left-color: var(--accent);
  }
  .pasos li.hecho .titulo {
    color: var(--muted);
  }
  .titulo {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    background: none;
    border: 0;
    padding: 6px 0;
    font: inherit;
    color: var(--text);
    cursor: pointer;
    text-align: left;
  }
  .detalle {
    display: grid;
    gap: 6px;
    padding-bottom: 8px;
  }
  .instrucciones {
    white-space: pre-line;
  }
  .medir {
    flex-wrap: wrap;
  }
  .medir input[type='number'] {
    width: 120px;
    font-size: 18px;
  }
  .comentario {
    flex: 1 1 200px;
  }
</style>
