<script lang="ts">
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros, fecha } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Los meses que se han dado por buenos. Lo que llega después no los cambia: cuenta en el primero sin cerrar. */
  let {
    costes: c,
    nombres,
    mesActual,
    gestiona,
    alCambiar,
  }: {
    costes: Respuesta<'/api/costes'>;
    nombres: readonly string[];
    /** El mes en curso, de 1 a 12. 13 si el año ya ha pasado. */
    mesActual: number;
    gestiona: boolean;
    alCambiar: () => void;
  } = $props();
  const cerrados = $derived(c.cierres.filter((x) => !x.reabierto));
  const abiertos = $derived(c.cierres.filter((x) => x.reabierto));
  const siguiente = $derived(cerrados.length + 1 < mesActual ? cerrados.length : null);
  const mes = $derived(siguiente === null ? '' : c.por_mes[siguiente]!.mes);
  const faltan = $derived(c.faltan_datos.filter((o) => o.mes === mes).length);
  const nombre = (m: string) => nombres[Number(m.slice(5)) - 1]!;
  let abierto = $state<'cerrar' | 'abrir' | null>(null);
  let motivo = $state('');
  const form = new EstadoForm();
  const abrir = (que: 'cerrar' | 'abrir') => ([abierto, motivo] = [que, '']);
  const cerrar = () =>
    form.run(async () => {
      await api('POST', '/api/costes/cierres', { body: { mes, motivo } });
      avisos.ok('Mes cerrado');
      abierto = null;
      alCambiar();
    });
  const reabrir = () =>
    form.run(async () => {
      await api('POST', '/api/costes/cierres/{id}/reabrir', {
        params: { id: cerrados.at(-1)!.id },
        body: { motivo },
      });
      avisos.ok('Mes abierto otra vez');
      abierto = null;
      alCambiar();
    });
</script>

{#if c.cierres.length || (gestiona && siguiente !== null)}
  <section>
    <h2 class="doc-seccion"><Icono nombre="lock" tamano={17} />Meses cerrados</h2>
    <p class="muted">
      Un mes cerrado ya no cambia. Si llega tarde una factura o se corrigen unas horas, cuenta en el primer mes sin
      cerrar.
    </p>
    {#if c.despues_de_cerrar}
      <p>Después de cerrar todo el año han cambiado <b>{euros(c.despues_de_cerrar)}</b>.</p>
    {/if}
    {#if cerrados.length}
      <table>
        <tbody>
          {#each cerrados as x (x.id)}
            <tr>
              <td class="mes">
                {nombre(x.mes)}
                <span class="muted">
                  {x.creado_por ?? ''} el {fecha(x.creado)}{x.ajuste
                    ? `, con ${euros(x.ajuste)} de meses anteriores`
                    : ''}
                  {x.motivo ? `. Faltaban datos: ${x.motivo}` : ''}
                </span>
              </td>
              <td class="num">{euros(x.total)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
    {#each abiertos as x (x.id)}
      <p class="muted">
        {x.reabierto_por ?? 'Alguien'} volvió a abrir {nombre(x.mes)} el {fecha(x.reabierto)}, que se cerró con {euros(
          x.total,
        )}: {x.reabierto_motivo}
      </p>
    {/each}
    {#if gestiona && abierto === null}
      <div class="fila">
        {#if siguiente !== null}
          <button class="btn" type="button" onclick={() => (faltan ? abrir('cerrar') : void cerrar())}>
            Cerrar {nombre(mes)}
          </button>
        {/if}
        {#if cerrados.length}
          <button class="btn sutil" type="button" onclick={() => abrir('abrir')}>
            Volver a abrir {nombre(cerrados.at(-1)!.mes)}
          </button>
        {/if}
      </div>
    {:else if gestiona}
      <form
        class="fila"
        onsubmit={(e) => {
          e.preventDefault();
          void (abierto === 'cerrar' ? cerrar() : reabrir());
        }}
      >
        <input
          required
          maxlength="300"
          aria-label="Por qué"
          placeholder={abierto === 'cerrar'
            ? `${faltan === 1 ? 'A una orden le' : `A ${faltan} órdenes les`} faltan datos. Por qué se cierra así`
            : 'Por qué se vuelve a abrir'}
          bind:value={motivo}
        />
        <button class="btn primario" disabled={form.ocupado}>
          {abierto === 'cerrar' ? `Cerrar ${nombre(mes)}` : 'Volver a abrir'}
        </button>
        <button class="btn sutil" type="button" onclick={() => (abierto = null)}>Cancelar</button>
      </form>
    {/if}
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  </section>
{/if}

<style>
  section {
    background: var(--hoja);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 16px 20px;
    margin-bottom: 16px;
  }
  .doc-seccion {
    margin-top: 0;
  }
  table {
    border: 0;
    background: transparent;
    width: 100%;
  }
  td {
    padding-left: 2px;
  }
  .mes {
    white-space: normal;
  }
  .mes::first-letter {
    text-transform: uppercase;
  }
  .num {
    white-space: nowrap;
    vertical-align: top;
  }
  .fila {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 10px;
  }
  .fila input {
    flex: 1 1 260px;
  }
</style>
