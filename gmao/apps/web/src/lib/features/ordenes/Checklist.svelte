<script lang="ts" module>
  const ETIQUETA = { ok: 'Bien', mal: 'Mal', na: 'No aplica' } as const;
</script>

<script lang="ts">
  import { api, type Respuesta } from '#lib/api/client.ts';
  import SelectorInstrumento from '#lib/features/instrumentos/SelectorInstrumento.svelte';
  import { conFicha } from '#lib/features/usuarios/ficha-breve.svelte.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  type Tarea = Respuesta<'/api/ordenes/{id}'>['tareas'][number];

  /**
   * El checklist de la gama, copiado en la orden. Las comprobaciones se marcan bien / mal / no aplica; las medidas
   * se escriben y el resultado sale solo según sus límites. Se rellena con la orden en curso.
   */
  let {
    ordenId,
    tareas,
    editable,
    alCambiar,
  }: { ordenId: number; tareas: Tarea[]; editable: boolean; alCambiar: () => void } = $props();
  const form = new EstadoForm();
  const valores = $state<Record<number, number | null>>({});
  // El aparato elegido en cada medida. Si no se toca, se propone el de la última medida en la misma unidad.
  const aparatos = $state<Record<number, number>>({});
  const conCual = (t: Tarea) =>
    aparatos[t.id] ??
    t.instrumento_id ??
    tareas.findLast((x) => x.unidad === t.unidad && x.instrumento_id)?.instrumento_id ??
    0;

  const cuanto = (t: Tarea) => (t.id in valores ? valores[t.id]! : t.valor);

  function marcar(
    t: Tarea,
    body: { resultado?: '' | 'ok' | 'mal' | 'na'; valor?: number | null; instrumento_id?: number | null },
  ) {
    const params = { id: ordenId, tarea: t.id };
    const antes = { resultado: t.resultado, valor: t.valor, instrumento_id: t.instrumento_id };
    const recargar = alCambiar;
    void form.run(async () => {
      const r = await api('PUT', '/api/ordenes/{id}/tareas/{tarea}', { params, body });
      avisos.hecho(
        r.resultado ? `Tarea marcada: ${ETIQUETA[r.resultado].toLowerCase()}` : 'Tarea sin marcar',
        async () => {
          await api('PUT', '/api/ordenes/{id}/tareas/{tarea}', { params, body: antes });
          delete valores[t.id];
        },
        recargar,
      );
      recargar();
    });
  }
  const limites = (t: Tarea) =>
    t.minimo !== null && t.maximo !== null
      ? `${numero(t.minimo)}–${numero(t.maximo)} ${t.unidad}`
      : t.minimo !== null
        ? `≥ ${numero(t.minimo)} ${t.unidad}`
        : t.maximo !== null
          ? `≤ ${numero(t.maximo)} ${t.unidad}`
          : t.unidad;
  const hechas = $derived(tareas.filter((t) => t.resultado).length);
</script>

<section>
  <h2>Checklist <span class="muted">({hechas} de {tareas.length})</span></h2>
  {#if !editable && hechas < tareas.length}
    <p class="muted">Se rellena con la orden en curso, por quien trabaja en ella.</p>
  {/if}
  <ol class="tareas">
    {#each tareas as t (t.id)}
      <li class:mal={t.resultado === 'mal'} class:bien={t.resultado === 'ok'}>
        <div class="texto">
          {t.texto}
          {#if t.tipo === 'medida'}<span class="muted"> · {limites(t)}</span>{/if}
          {#if t.resultado && t.usuario}<div class="muted pequeno">
              <span {...conFicha(t.usuario_id, t.usuario)}>{t.usuario}</span>{t.instrumento
                ? `, con ${t.instrumento}`
                : ''}
            </div>{/if}
          {#if t.en_duda}<div class="pequeno">
              <span class="chapa alerta">En duda</span> El aparato con el que se midió no medía bien.
            </div>{/if}
          {#if editable && t.tipo === 'medida' && t.exige_aparato && !t.resultado}<div class="muted pequeno">
              Hay que decir con qué aparato se mide.
            </div>{/if}
        </div>
        {#if t.tipo === 'medida'}
          <span class="fila">
            {#if editable}
              {#if t.unidad}
                <SelectorInstrumento
                  unidad={t.unidad}
                  etiqueta={`Con qué se mide «${t.texto}»`}
                  bind:valor={() => conCual(t), (v) => (aparatos[t.id] = v)}
                />
              {/if}
              <input
                type="number"
                step="any"
                aria-label={`Valor de «${t.texto}»`}
                value={valores[t.id] ?? t.valor ?? ''}
                oninput={(e) => (valores[t.id] = e.currentTarget.value === '' ? null : Number(e.currentTarget.value))}
              />
              <button
                class="btn"
                type="button"
                disabled={form.ocupado || cuanto(t) === null || (!(t.id in valores) && !(t.id in aparatos))}
                onclick={() => marcar(t, { valor: cuanto(t), instrumento_id: conCual(t) || null })}
              >
                Apuntar
              </button>
              <button
                class="btn sutil"
                type="button"
                disabled={form.ocupado}
                onclick={() => marcar(t, { resultado: 'na' })}
              >
                No aplica
              </button>
            {:else if t.valor !== null}
              <strong>{numero(t.valor, 3)} {t.unidad}</strong>
            {/if}
            {#if t.resultado}<span class="chapa {t.resultado === 'mal' ? 'alerta' : 'bien'}">
                {ETIQUETA[t.resultado]}
              </span>{/if}
          </span>
        {:else}
          <span class="fila" role="group" aria-label={t.texto}>
            {#each ['ok', 'mal', 'na'] as const as r (r)}
              <button
                class="btn"
                class:primario={t.resultado === r}
                type="button"
                aria-pressed={t.resultado === r}
                disabled={!editable || form.ocupado}
                onclick={() => marcar(t, { resultado: t.resultado === r ? '' : r })}
              >
                {ETIQUETA[r]}
              </button>
            {/each}
          </span>
        {/if}
      </li>
    {/each}
  </ol>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
</section>

<style>
  .tareas {
    display: grid;
    gap: 6px;
    padding-left: 20px;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    border-left: 3px solid transparent;
  }
  li.bien {
    border-left-color: var(--ok);
  }
  li.mal {
    border-left-color: var(--danger);
  }
  .texto {
    flex: 1 1 260px;
  }
  input[type='number'] {
    width: 110px;
  }
  .pequeno {
    font-size: 12px;
  }
</style>
