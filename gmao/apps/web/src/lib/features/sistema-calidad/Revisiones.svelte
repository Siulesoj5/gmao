<script lang="ts">
  import { resolve } from '$app/paths';
  import { fecha, fechaLocal } from '#lib/ui/formato.ts';
  import type { Revision } from './vista.ts';

  /** Las veces que la dirección ha repasado cómo va todo. */
  let { lista }: { lista: readonly Revision[] } = $props();
  const hoy = fechaLocal();
</script>

{#each lista as x (x.id)}
  <article>
    <h3>
      <a href={resolve('/sistema-calidad/revisiones/[id]', { id: String(x.id) })}>{x.titulo}</a>
      <span class="chapa {x.estado === 'cerrada' ? 'bien' : x.fecha < hoy ? 'alerta' : 'aviso'}">
        {x.estado === 'cerrada' ? 'Hecha' : 'Preparándose'}
      </span>
    </h3>
    <p class="muted">
      {[
        fecha(x.fecha),
        `repasa del ${fecha(x.desde)} al ${fecha(x.hasta)}`,
        x.responsable && `la prepara ${x.responsable}`,
        x.acciones &&
          `${x.acciones === 1 ? '1 encargo' : `${x.acciones} encargos`}, ${x.abiertas ? `${x.abiertas} sin terminar` : 'todo hecho'}`,
        x.proxima && `la siguiente, el ${fecha(x.proxima)}`,
      ]
        .filter(Boolean)
        .join(' · ')}
    </p>
  </article>
{:else}
  <p class="muted">
    Todavía ninguna. Una vez al año, por lo menos, la dirección repasa cómo va la calidad y decide qué hacer. Las cifras
    salen ya puestas.
  </p>
{/each}

<style>
  article {
    padding: 14px 0;
    border-bottom: 1px solid var(--border);
  }
  h3,
  p {
    margin: 0 0 6px;
  }
</style>
