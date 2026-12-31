<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros, fecha, numero } from '#lib/ui/formato.ts';
  import { TONO_CLASE } from './analisis.ts';

  /** Una clasificación ABC como se guardó. La clase se puede corregir a mano; la calculada se sigue viendo. */
  let { id, gestiona }: { id: number; gestiona: boolean } = $props();
  let version = $state(0);
  const datos = $derived.by(() => {
    void version;
    return api('GET', '/api/almacen/analisis/{id}', { params: { id } });
  });
  const CLASES = ['A', 'B', 'C'] as const;
  let cambiando = $state(0);
  let clase = $state<'A' | 'B' | 'C'>('A');
  let motivo = $state('');
  const form = new EstadoForm();
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('PUT', '/api/almacen/analisis/{id}/articulos/{articulo}', {
        params: { id, articulo: cambiando },
        body: { clase, motivo },
      });
      cambiando = 0;
      version++;
    });
  }
</script>

<Cargando promesa={datos}>
  {#snippet children(x)}
    <p class="muted">
      Del {fecha(x.desde)} al {fecha(x.hasta)}. La clase A llega al {x.corte_a} % de lo gastado y la B al {x.corte_b} %.
      {x.creado_por ? `La guardó ${x.creado_por}` : 'Guardada'} el {fecha(x.creado)}.
    </p>
    <div class="tabla-ancha">
      <table>
        <thead>
          <tr>
            <th>Repuesto</th><th>Clase</th><th class="num">Gastado</th><th class="num">Unidades</th><th class="num">
              Del total
            </th><th class="num">Acumulado</th>{#if gestiona}<th></th>{/if}
          </tr>
        </thead>
        <tbody>
          {#each x.articulos as a (a.id)}
            <tr>
              <td class="nombre">
                <a href={resolve('/almacen/[id]', { id: String(a.id) })}>{a.descripcion}</a>
                <span class="codigo">{a.codigo}</span>
              </td>
              <td>
                <span class="chapa sin-punto {TONO_CLASE[a.clase_revisada ?? a.clase]}">
                  {a.clase_revisada ?? a.clase}
                </span>
                {#if a.clase_revisada}
                  <span class="muted">era {a.clase}. {a.motivo}{a.revisada_por ? ` (${a.revisada_por})` : ''}</span>
                {/if}
              </td>
              <td class="num">{euros(a.importe)}</td>
              <td class="num">{numero(a.unidades)} {a.unidad}</td>
              <td class="num">{numero(a.porcentaje)} %</td>
              <td class="num">{numero(a.acumulado)} %</td>
              {#if gestiona}
                <td>
                  <button
                    class="btn peq"
                    type="button"
                    aria-label="Cambiar la clase de {a.descripcion}"
                    onclick={() => {
                      cambiando = a.id;
                      clase = a.clase_revisada ?? a.clase;
                      motivo = a.motivo;
                    }}
                  >
                    Cambiar
                  </button>
                </td>
              {/if}
            </tr>
            {#if cambiando === a.id}
              <tr>
                <td colspan="7">
                  <form class="cambio" onsubmit={guardar}>
                    <select aria-label="Clase" bind:value={clase}>
                      {#each CLASES as v (v)}<option value={v}>{v}{v === a.clase ? ' (la calculada)' : ''}</option>
                      {/each}
                    </select>
                    {#if clase !== a.clase}
                      <input required maxlength="300" placeholder="Por qué" aria-label="Por qué" bind:value={motivo} />
                    {/if}
                    <button class="btn primario" disabled={form.ocupado}>Guardar</button>
                    <button class="btn sutil" type="button" onclick={() => (cambiando = 0)}>Cancelar</button>
                    {#if form.error}<span class="error" role="alert">{form.error}</span>{/if}
                  </form>
                </td>
              </tr>
            {/if}
          {/each}
        </tbody>
      </table>
    </div>
  {/snippet}
</Cargando>

<style>
  .cambio {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .cambio input {
    flex: 1 1 200px;
  }
</style>
