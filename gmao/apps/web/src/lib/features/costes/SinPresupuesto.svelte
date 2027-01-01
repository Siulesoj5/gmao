<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros, fecha } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Lo que se encargó sin que llegara el presupuesto, hasta que se apunta cómo se ha arreglado. */
  let { anio, gestiona }: { anio: number; gestiona: boolean } = $props();
  let version = $state(0);
  const lista = $derived((void version, api('GET', '/api/costes/excesos', { query: { anio } })));
  let abierto = $state(0);
  let solucion = $state('');
  const form = new EstadoForm();
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/costes/excesos/{id}/resolver', {
        params: { id: abierto },
        body: { solucion: solucion.trim() },
      });
      avisos.ok('Guardado');
      abierto = 0;
      version++;
    });
  }
</script>

<Cargando promesa={lista} callado>
  {#snippet children(l)}
    {#if l.length}
      <section>
        <h2 class="doc-seccion"><Icono nombre="wallet" tamano={17} />Encargado sin presupuesto</h2>
        <ul>
          {#each l as x (x.id)}
            <li>
              <a href={resolve('/ordenes/[id]', { id: String(x.orden_id) })}>{x.titulo}</a>
              <span class="muted">{x.activo_codigo}</span>
              {#if x.urgente}<span class="chapa alerta">Urgente</span>{/if}
              <span class="chapa {x.resuelto ? 'bien' : 'aviso'}">{x.resuelto ? 'Arreglado' : 'Por arreglar'}</span>
              <div>
                Costaba {euros(x.importe)} y faltaban {euros(x.falta)}.
                <span class="muted">
                  Lo aprobó {x.creado_por ?? 'alguien que ya no está'} el {fecha(x.creado)}{x.motivo
                    ? `: «${x.motivo}»`
                    : ''}
                </span>
              </div>
              {#if x.resuelto}<div>{x.solucion}</div>
              {:else if gestiona && abierto === x.id}
                <form onsubmit={guardar}>
                  <input
                    required
                    maxlength="300"
                    aria-label="Cómo se ha arreglado"
                    placeholder="Cómo se ha arreglado: más presupuesto, pasarlo de otra máquina…"
                    bind:value={solucion}
                  />
                  <button class="btn primario" disabled={form.ocupado}>Guardar</button>
                  <button class="btn sutil" type="button" onclick={() => (abierto = 0)}>Cancelar</button>
                </form>
                {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
              {:else if gestiona}
                <button class="btn" type="button" onclick={() => ((abierto = x.id), (solucion = ''))}>
                  Apuntar cómo se ha arreglado
                </button>
              {/if}
            </li>
          {/each}
        </ul>
      </section>
    {/if}
  {/snippet}
</Cargando>

<style>
  section {
    margin: 24px 0;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    padding: 12px 0;
    border-bottom: 1px solid var(--border);
  }
  li > div {
    margin: 4px 0;
  }
  form {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  form input {
    flex: 1 1 260px;
    min-width: 0;
  }
</style>
