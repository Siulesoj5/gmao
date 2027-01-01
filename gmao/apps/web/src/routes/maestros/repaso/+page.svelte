<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import CabeceraMaestros from '#lib/features/maestros/CabeceraMaestros.svelte';
  import { CLASES, type Clase, type Grupo, porRepasar, sinUsar } from '#lib/features/maestros/repaso.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';

  /** Qué hay repetido, a medias o sin usar en los datos maestros, y dónde se arregla. */
  const sesion = leerSesion();
  const repaso = api('GET', '/api/maestros/repaso');
  const nombre = (c: Clase) => (c === 'sin_usar' ? '' : CLASES[c]);
  const ficha = (g: Pick<Grupo, 'tipo'>, id: number) =>
    g.tipo === 'repuestos'
      ? resolve('/almacen/[id]', { id: String(id) })
      : resolve('/proveedores/[id]', { id: String(id) });
</script>

{#snippet dondeVa(g: Pick<Grupo, 'tipo' | 'clave' | 'nombre'>)}
  {#if g.tipo === 'lista'}<a href="{resolve('/maestros')}?tabla={g.clave}">{g.nombre}</a>
  {:else if g.tipo === 'repuestos'}<a href={resolve('/almacen')}>{g.nombre}</a>
  {:else}<a href={resolve('/proveedores')}>{g.nombre}</a>{/if}
{/snippet}

{#snippet ejemplos(g: Grupo, l: Grupo['pegas'][number])}
  <ul>
    {#each l.ejemplos as x, i (i)}
      <li>
        {#if x.id}<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- `ficha` ya lo resuelve --><a
            href={ficha(g, x.id)}
          >
            {x.codigo} · {x.nombre}
          </a>{:else}{x.nombre} <span class="muted">{x.codigo}</span>{/if}{x.nota ? `: ${x.nota}` : ''}
      </li>
    {/each}
  </ul>
  {#if l.total > l.ejemplos.length}<p class="muted">Y {l.total - l.ejemplos.length} más.</p>{/if}
{/snippet}

<CabeceraMaestros actual="repaso" />
<Cargando promesa={repaso}>
  {#snippet children(d)}
    {@const l = porRepasar(d)}
    {#each l as g (g.clave)}
      <section>
        <h2>{@render dondeVa(g)}</h2>
        {#each g.pegas as p (p.clase)}
          <details>
            <summary>{nombre(p.clase)} <strong>{p.total}</strong></summary>
            {@render ejemplos(g, p)}
            {#if p.clase === 'repetido' && sesion.puede('catalogos.gestionar') && g.tipo !== 'lista'}
              <p>
                <a href={g.tipo === 'repuestos' ? resolve('/almacen/repetidos') : resolve('/proveedores/repetidos')}>
                  Juntarlos
                </a>
              </p>
            {/if}
          </details>
        {/each}
      </section>
    {:else}
      <p>No hay nada que arreglar en las tablas maestras.</p>
    {/each}
    {@const nunca = sinUsar(d)}
    {#if nunca.length}
      <section>
        <h2>Sin usar todavía</h2>
        <p class="muted">Muchos vienen con el programa y es normal. Los que no os sirvan se pueden dar de baja.</p>
        {#each nunca as p (p.clave)}
          <details>
            <summary>{p.nombre} <strong>{p.total}</strong> de {p.cuantos}</summary>
            {@render ejemplos(p, p)}
          </details>
        {/each}
      </section>
    {/if}
  {/snippet}
</Cargando>

<style>
  section {
    max-width: 760px;
    margin: 0 0 24px;
  }
  details {
    padding: 8px 0;
    border-bottom: 1px solid var(--border);
  }
  summary {
    cursor: pointer;
  }
  ul {
    margin: 8px 0;
    padding-left: 20px;
  }
</style>
