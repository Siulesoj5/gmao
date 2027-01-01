<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fecha } from '#lib/ui/formato.ts';
  import { comparar, type Version } from './versiones-piezas.ts';

  /** Cómo ha ido siendo la lista de piezas de la máquina, y qué cambia entre dos versiones. */
  let { activo }: { activo: number } = $props();
  const carga = $derived(api('GET', '/api/activos/{id}/piezas/versiones', { params: { id: activo } }));
  const QUE = { entra: ['bien', 'Entra'], sale: ['alerta', 'Sale'], cambia: ['aviso', 'Cambia'] } as const;
  let antes = $state(0);
  let despues = $state(0);
  const cuando = (v: Version) => (v.desde ? `desde el ${fecha(v.desde)}` : 'de antes');
</script>

<Cargando promesa={carga}>
  {#snippet children(l)}
    {#if l.length < 2}
      <p class="muted">La lista no ha cambiado desde que se guardan los cambios.</p>
    {:else}
      {@const b = l.find((v) => v.numero === despues) ?? l[0]!}
      {@const a = l.find((v) => v.numero === antes && v.numero < b.numero) ?? l[l.indexOf(b) + 1] ?? b}
      {@const d = comparar(a.piezas, b.piezas)}
      <ol>
        {#each l as v (v.numero)}
          <li>
            <strong>Versión {v.numero}</strong>, {cuando(v)}: {v.motivo}
            <span class="muted">
              · {v.piezas.length === 1 ? '1 pieza' : `${v.piezas.length} piezas`}{v.usuario ? ` · ${v.usuario}` : ''}
            </span>
          </li>
        {/each}
      </ol>
      <div class="elegir">
        <label>
          Comparar la
          <select value={a.numero} onchange={(e) => (antes = Number(e.currentTarget.value))}>
            {#each l.filter((v) => v.numero < b.numero) as v (v.numero)}
              <option value={v.numero}>versión {v.numero}</option>
            {/each}
          </select>
        </label>
        <label>
          con la
          <select value={b.numero} onchange={(e) => (despues = Number(e.currentTarget.value))}>
            {#each l.slice(0, -1) as v (v.numero)}<option value={v.numero}>versión {v.numero}</option>{/each}
          </select>
        </label>
      </div>
      {#if d.length}
        <ul>
          {#each d as x (x.repuesto_id)}
            <li>
              <span class="chapa {QUE[x.que][0]}">{QUE[x.que][1]}</span>
              <a href={resolve('/almacen/[id]', { id: String(x.repuesto_id) })}>{x.descripcion}</a>
              <span class="muted">{x.codigo}</span> · {x.detalle}
            </li>
          {/each}
        </ul>
      {:else}<p class="muted">Llevan lo mismo.</p>{/if}
    {/if}
  {/snippet}
</Cargando>

<style>
  ol,
  ul {
    list-style: none;
    padding: 0;
    max-width: 820px;
  }
  li {
    padding: 7px 0;
    border-bottom: 1px solid var(--border);
  }
  .elegir {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 14px;
  }
</style>
