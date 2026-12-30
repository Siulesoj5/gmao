<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  type Lista = Parameters<typeof api<'GET', '/api/maestros/{lista}'>>[2]['params']['lista'];

  /**
   * Los cambios de nombre propuestos de una tabla maestra que faltan por resolver. El código no cambia; el nombre
   * nuevo lo acepta o lo rechaza (con motivo) otra persona que pueda cambiar el código, y lo retira quien lo propuso.
   */
  let { lista, version, alCambiar }: { lista: Lista; version: number; alCambiar: () => void } = $props();
  const propuestas = $derived.by(() => {
    void version;
    return api('GET', '/api/maestros/{lista}/renombres', { params: { lista } }).catch(() => []);
  });
  /** El id de la propuesta que se está rechazando, con su motivo. */
  let rechazando = $state<{ id: number; motivo: string } | null>(null);

  async function resolver(id: number, decision: 'aceptar' | 'rechazar' | 'retirar', motivo = '') {
    try {
      await api('POST', '/api/maestros/{lista}/renombres/{id}/resolver', {
        params: { lista, id },
        body: { decision, ...(motivo ? { motivo } : {}) },
      });
      avisos.ok(
        { aceptar: 'Aceptado: ya tiene el nombre nuevo', rechazar: 'Rechazado', retirar: 'Retirado' }[decision],
      );
      rechazando = null;
      alCambiar();
    } catch (e) {
      avisos.error(e instanceof Error ? e.message : 'No se ha podido resolver');
    }
  }
</script>

{#await propuestas then pendientes}
  {#if pendientes.length}
    <section class="renombres" aria-label="Cambios de nombre propuestos">
      <h3>Cambios de nombre propuestos</h3>
      <ul>
        {#each pendientes as p (p.id)}
          <li>
            <div>
              <span class="codigo">{p.codigo}</span>
              «{p.nombre_antes}» → <strong>«{p.nombre_nuevo}»</strong>
              <span class="muted pequeno">
                · {p.motivo} · {p.propuesto_por ?? 'Alguien'}{p.usos
                  ? ` · se usa ${p.usos} ${p.usos === 1 ? 'vez' : 'veces'}`
                  : ''}
              </span>
            </div>
            {#if rechazando?.id === p.id}
              {@const r = rechazando}
              <form
                class="motivo"
                onsubmit={(e) => {
                  e.preventDefault();
                  void resolver(p.id, 'rechazar', r.motivo.trim());
                }}
              >
                <input bind:value={r.motivo} maxlength="300" required placeholder="Por qué no (se lo decimos)" />
                <button class="btn primario peq" disabled={!r.motivo.trim()}>Rechazar</button>
                <button class="btn sutil peq" type="button" onclick={() => (rechazando = null)}>Cancelar</button>
              </form>
            {:else}
              <div class="botones">
                {#if p.puede_aceptar}
                  <button class="btn primario peq" type="button" onclick={() => resolver(p.id, 'aceptar')}>
                    Aceptar
                  </button>
                  <button class="btn peq" type="button" onclick={() => (rechazando = { id: p.id, motivo: '' })}>
                    Rechazar
                  </button>
                {:else if p.puede_retirar}
                  <span class="muted pequeno">Lo acepta otra persona</span>
                  <button class="btn sutil peq" type="button" onclick={() => resolver(p.id, 'retirar')}>Retirar</button>
                {/if}
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    </section>
  {/if}
{/await}

<style>
  .renombres {
    padding: 8px 12px;
    margin-bottom: 10px;
    border: 1px solid var(--border);
    border-radius: 8px;
  }
  h3 {
    margin: 0 0 6px;
    font-size: 14px;
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 6px 0;
  }
  li + li {
    border-top: 1px solid var(--border);
  }
  .codigo {
    font-family: var(--mono, monospace);
    font-size: 12px;
    margin-right: 6px;
  }
  .botones,
  .motivo {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .motivo input {
    min-width: 240px;
  }
</style>
