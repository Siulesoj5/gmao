<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fecha, fechaLocal } from '#lib/ui/formato.ts';

  /** Lo que está pendiente en los documentos, junto y por orden de prisa. */
  const lista = api('GET', '/api/documentos/atender');
  const hoy = fechaLocal();
  type Clave = Respuesta<'/api/documentos/atender'>[number]['clave'];
  const GRUPOS: Record<Clave, { nombre: string; que: string }> = {
    caducados: { nombre: 'Caducados', que: 'Prepara otra revisión o retíralos.' },
    ordenes: {
      nombre: 'Órdenes abiertas con una revisión que ya no vale',
      que: 'Avisa a quien la hace para que use la que vale.',
    },
    enlaces_rotos: { nombre: 'Enlaces que no funcionan', que: 'Prepara otra revisión con la dirección buena.' },
    copias: { nombre: 'Copias en papel por recoger', que: 'Son de revisiones que ya no valen.' },
    sin_leer: { nombre: 'Sin leer', que: 'Alguien tiene que leerlos y no ha dicho que lo haya hecho.' },
    revisar: { nombre: 'Toca revisarlos', que: 'Comprueba que siguen bien y aprueba otra revisión.' },
    caducan: { nombre: 'Caducan este mes', que: 'Pide el nuevo antes de que dejen de valer.' },
    enlaces_sin_mirar: {
      nombre: 'Enlaces que nadie ha mirado en seis meses',
      que: 'Ábrelos en su ficha y di si funcionan.',
    },
  };
</script>

<nav class="migas" aria-label="Dónde estás">
  <a href={resolve('/documentos')}><Icono nombre="file-text" tamano={15} />Documentos</a>
</nav>
<h1>Lo que hay que atender</h1>
<Cargando promesa={lista}>
  {#snippet children(grupos)}
    {#each grupos.filter((g) => g.lineas.length) as g (g.clave)}
      <section>
        <h2>{GRUPOS[g.clave].nombre} ({g.lineas.length})</h2>
        <p class="muted">{GRUPOS[g.clave].que}</p>
        <ul>
          {#each g.lineas as x, i (i)}
            <li>
              <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- la ruta la da el servidor -->
              <a href={x.enlace}>{x.titulo}</a> <span class="codigo">{x.codigo}</span>
              <span class:tarde={x.fecha !== null && x.fecha < hoy} class="dato">
                {x.dato}{x.fecha ? ` · ${fecha(x.fecha)}` : ''}
              </span>
            </li>
          {/each}
        </ul>
        {#if g.lineas.length === 100}<p class="muted">Solo salen los 100 primeros.</p>{/if}
      </section>
    {:else}
      <p><span class="chapa bien">Todo al día</span> No hay nada pendiente en los documentos.</p>
    {/each}
  {/snippet}
</Cargando>

<style>
  ul {
    list-style: none;
    margin: 8px 0 0;
    padding: 0;
  }
  li {
    padding: 8px 0;
    border-bottom: 1px solid var(--border);
  }
  .dato {
    display: block;
    color: var(--muted);
  }
  .dato.tarde {
    color: var(--danger);
  }
</style>
