<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import Cargando from '#lib/ui/Cargando.svelte';

  /**
   * La taxonomía de fallos: clase de equipo → subunidad → elemento mantenible, y las listas de modos, mecanismos,
   * causas y métodos de detección (estructura de la ISO 14224). Es un borrador que se valida con averías reales.
   */
  const taxonomia = api('GET', '/api/taxonomia');
</script>

<h1>Taxonomía de fallos</h1>
<p class="muted">Ampliación de la ISO 14224 para equipos de taller. Versión borrador.</p>

<Cargando promesa={taxonomia}>
  {#snippet children(t)}
    {#each t.clases as c (c.id)}
      <details class="panel" open>
        <summary><strong>{c.codigo}</strong> · {c.nombre}</summary>
        {#each c.subunidades as s (s.id)}
          <h3>{s.nombre}</h3>
          <ul>
            {#each s.elementos as e (e.id)}
              <li>
                {e.nombre}
                {#if e.mecanismo_esperado}<span class="muted">· mecanismo esperado {e.mecanismo_esperado}</span>{/if}
              </li>
            {/each}
          </ul>
        {/each}
      </details>
    {/each}

    <div class="rejilla listas">
      <section class="panel">
        <h2>Modos de fallo</h2>
        <ul>
          {#each t.modos as m (m.codigo)}<li><strong>{m.codigo}</strong> {m.nombre}</li>{/each}
        </ul>
      </section>
      <section class="panel">
        <h2>Mecanismos</h2>
        <ul>
          {#each t.mecanismos as m (m.codigo)}<li><strong>{m.codigo}</strong> {m.grupo}: {m.nombre}</li>{/each}
        </ul>
      </section>
      <section class="panel">
        <h2>Causas</h2>
        <ul>
          {#each t.causas as m (m.codigo)}<li><strong>{m.codigo}</strong> {m.grupo}: {m.nombre}</li>{/each}
        </ul>
      </section>
      <section class="panel">
        <h2>Detección</h2>
        <ul>
          {#each t.deteccion as m (m.codigo)}<li><strong>{m.codigo}</strong> {m.nombre}</li>{/each}
        </ul>
      </section>
    </div>
  {/snippet}
</Cargando>

<style>
  details {
    margin-bottom: 12px;
  }
  h3 {
    font-size: 15px;
    margin: 12px 0 4px;
  }
  .listas {
    margin-top: 16px;
    grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  }
  .listas h2 {
    margin-top: 0;
  }
</style>
