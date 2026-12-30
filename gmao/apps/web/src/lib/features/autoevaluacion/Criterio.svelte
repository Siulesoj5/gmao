<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { cambio, type CriterioPuntuado, type FichaAutoevaluacion, lejos, PUNTOS } from './vista.ts';

  /** Un criterio: qué se mira, la nota de uno mismo o la acordada, y en qué se basa. */
  let {
    ficha: x,
    criterio: k,
    alGuardar,
  }: { ficha: FichaAutoevaluacion; criterio: CriterioPuntuado; alGuardar: () => void } = $props();
  const consenso = $derived(x.estado === 'consenso');
  const nota = $derived(x.estado === 'abierta' ? k.mia : k.acordada);
  const puede = $derived(x.estado === 'abierta' || (consenso && x.puede_planificar));
  let abierto = $state(false);
  let puntos = $state<number[]>([]);
  let evidencias = $state('');
  let fuertes = $state('');
  let mejorar = $state('');
  const form = new EstadoForm();
  function abrir() {
    const de =
      nota ??
      (consenso
        ? { puntos: [], evidencias: junta('evidencias'), fuertes: junta('fuertes'), mejorar: junta('mejorar') }
        : null);
    puntos = k.preguntas.map((_, i) => de?.puntos[i] ?? -1);
    [evidencias, fuertes, mejorar] = [de?.evidencias ?? '', de?.fuertes ?? '', de?.mejorar ?? ''];
    [abierto, form.error] = [true, ''];
  }
  /** Para acordar se parte de lo que han escrito todos. */
  const junta = (campo: 'evidencias' | 'fuertes' | 'mejorar') =>
    k.notas
      .map((n) => n[campo])
      .filter(Boolean)
      .join('\n')
      .slice(0, 2000);
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('PUT', '/api/autoevaluaciones/{id}/notas', {
        params: { id: x.id },
        body: {
          ...{ criterio: k.codigo, consenso, puntos: $state.snapshot(puntos) },
          ...{ evidencias, fuertes, mejorar },
        },
      });
      avisos.ok('Guardado');
      abierto = false;
      alGuardar();
    });
  }
</script>

<article>
  <header>
    <span class="nota">{nota ? nota.nota.toLocaleString('es') : '—'}</span>
    <div>
      <h3>{k.codigo}. {k.nombre}</h3>
      {#if k.guia}<p class="muted">{k.guia}</p>{/if}
    </div>
    <span class="muted peso">Pesa {k.peso} de {x.maximo}</span>
  </header>
  {#if nota && k.antes !== null && x.estado !== 'abierta'}<p class="muted">Son {cambio(nota.nota, k.antes)}.</p>{/if}
  {#if x.estado === 'abierta'}
    <p class="muted">
      {k.personas === 0
        ? 'Nadie lo ha puntuado todavía'
        : `Lo ${k.personas === 1 ? 'ha puntuado 1 persona' : `han puntuado ${k.personas} personas`}`}.
    </p>
  {/if}
  {#if nota && !abierto}
    {#if nota.evidencias}<p class="texto"><b>En qué se basa:</b> {nota.evidencias}</p>{/if}
    {#if nota.fuertes}<p class="texto"><b>Lo que va bien:</b> {nota.fuertes}</p>{/if}
    {#if nota.mejorar}<p class="texto"><b>Lo que hay que mejorar:</b> {nota.mejorar}</p>{/if}
  {/if}
  {#if k.notas.length}
    {#if consenso && lejos(k.notas)}<p class="aviso">
        Hay mucha diferencia entre unos y otros: conviene hablarlo.
      </p>{/if}
    <details open={consenso && !k.acordada}>
      <summary>Lo que ha puesto cada uno</summary>
      <ul>
        {#each k.notas as n, i (i)}
          <li>
            <b>{n.usuario ?? 'Alguien que ya no está'}: {n.nota.toLocaleString('es')}</b>
            ({n.puntos.join(', ')}){n.evidencias ? `. ${n.evidencias}` : ''}
          </li>
        {/each}
      </ul>
    </details>
  {/if}
  {#if abierto}
    <form onsubmit={guardar}>
      {#each k.preguntas as p, i (i)}
        <label>
          {p}
          <select required bind:value={puntos[i]}>
            <option value={-1} disabled>Elige…</option>
            {#each PUNTOS as o (o.valor)}<option value={o.valor}>
                {o.valor}{o.texto ? `, ${o.texto}` : ''}
              </option>{/each}
          </select>
        </label>
      {/each}
      <label>
        En qué te basas
        <textarea
          required={puntos.some((p) => p > 0)}
          maxlength="2000"
          placeholder="Lo que se ha visto: papeles, datos, trabajos"
          bind:value={evidencias}></textarea>
      </label>
      <label>Lo que va bien <textarea maxlength="2000" bind:value={fuertes}></textarea></label>
      <label>Lo que hay que mejorar <textarea maxlength="2000" bind:value={mejorar}></textarea></label>
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      <div class="fila">
        <button class="btn primario" disabled={form.ocupado || puntos.includes(-1)}>Guardar</button>
        <button class="btn sutil" type="button" onclick={() => (abierto = false)}>Cancelar</button>
      </div>
    </form>
  {:else if puede}
    <button class="btn" type="button" onclick={abrir}>
      {nota ? 'Cambiar' : consenso ? 'Poner la nota de todos' : 'Puntuar'}
    </button>
  {/if}
</article>

<style>
  article {
    padding: 14px 0;
    border-bottom: 1px solid var(--border);
  }
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
    margin-bottom: 8px;
  }
  header div {
    flex: 1 1 200px;
  }
  h3,
  header p {
    margin: 0;
  }
  .nota {
    min-width: 56px;
    padding: 6px 8px;
    border-radius: 6px;
    background: var(--panel-2);
    font-size: 18px;
    font-weight: 600;
    text-align: center;
  }
  .peso {
    font-size: 13px;
  }
  p {
    margin: 0 0 8px;
  }
  .texto {
    white-space: pre-line;
  }
  details {
    margin-bottom: 12px;
  }
  form {
    display: grid;
    gap: 12px;
    max-width: 560px;
  }
  label {
    display: grid;
    gap: 4px;
  }
</style>
