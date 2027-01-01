<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { euros, numero } from '#lib/ui/formato.ts';
  import { conSigno } from './coste-previsto.ts';

  /** Lo que se tarda y se gasta de verdad cada vez, frente a lo que dice la gama. */
  type Fila = Respuesta<'/api/planes/desviaciones'>[number];
  const carga = api('GET', '/api/planes/desviaciones');
</script>

{#snippet frente(x: Fila['horas'], como: (n: number) => string)}
  {#if x.real === null}<span class="muted">Sin apuntar</span>
  {:else}
    {como(x.real)}
    <span class="sub">
      {x.previsto === null ? 'sin previsión' : `previsto ${como(x.previsto)}`}{x.separacion === null
        ? ''
        : `, ${conSigno(x.separacion)}`}
    </span>
  {/if}
{/snippet}

<Cargando promesa={carga}>
  {#snippet children(filas: Fila[])}
    <p class="muted">Media de cada vez en los últimos doce meses, frente a lo que dice ahora la gama del plan.</p>
    {#if filas.length}
      <div class="tabla-ancha">
        <table>
          <thead>
            <tr><th>Plan</th><th>Hecho</th><th>Se tarda</th><th>Cuesta</th><th>Repuestos distintos</th></tr>
          </thead>
          <tbody>
            {#each filas as f (f.id)}
              <tr>
                <td>
                  <a href={resolve('/preventivo/planes/[id]', { id: String(f.id) })}>{f.titulo}</a>
                  <span class="sub">{f.activo_codigo}</span>
                  {#if f.mirar}
                    <span class="chapa aviso">
                      {#if f.gama_id}<a href={resolve('/procedimientos/[id]', { id: String(f.gama_id) })}>
                          Revisa la gama
                        </a>{:else}Revisa el plan{/if}
                    </span>
                  {/if}
                </td>
                <td>{f.veces === 1 ? '1 vez' : `${f.veces} veces`}</td>
                <td>{@render frente(f.horas, (n) => `${numero(n)} h`)}</td>
                <td>{@render frente(f.coste, euros)}</td>
                <td>
                  {#each f.materiales as m (m.id)}
                    <div>
                      {m.codigo}: {numero(m.real)}
                      {m.unidad} <span class="muted">de {numero(m.previsto)}</span>
                    </div>
                  {:else}<span class="muted">Ninguno</span>{/each}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else}<p class="muted">Todavía no se ha terminado ninguna orden de un plan.</p>{/if}
  {/snippet}
</Cargando>
