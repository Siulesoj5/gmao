<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { usarT } from '#lib/i18n/usar.ts';

  /**
   * La consola de administración: las partes de la administración que puedes usar, con lo que puedes hacer en cada
   * una y un resumen de tu ámbito. Lo que no puedes usar no sale; quien decide es cada pantalla.
   */
  const t = usarT();
  const datos = api('GET', '/api/consola');
  // Las rutas llegan del servidor como texto: se resuelven aquí con su consulta, si la llevan.
  const enlace = (ruta: string) => {
    const [camino = '/', consulta] = ruta.split('?');
    return `${resolve(camino as '/')}${consulta ? `?${consulta}` : ''}`;
  };
</script>

<svelte:head><title>{t('Consola de administración')}</title></svelte:head>

<h1>{t('Consola de administración')}</h1>
<Cargando promesa={datos}>
  {#snippet children(d)}
    <p class="muted">
      {d.organizacion
        ? `${t('Lo que puedes administrar desde')} ${d.organizacion}.`
        : `${t('Lo que puedes administrar')}.`}
      {t('Solo sale lo que tienes permiso para usar.')}
    </p>
    {#if d.partes.length}
      <div class="partes">
        {#each d.partes as p (p.clave)}
          <section class="parte">
            <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- enlace() ya usa resolve() -->
            <h2><a href={enlace(p.ruta)}>{p.nombre}</a></h2>
            <p class="muted">{p.descripcion}</p>
            <p class="resumen">{p.resumen}</p>
            <ul>
              {#each p.acciones as a (a.clave)}
                <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- enlace() ya usa resolve() -->
                <li><a href={enlace(a.ruta)}>{a.nombre}</a></li>
              {/each}
            </ul>
          </section>
        {/each}
      </div>
    {:else}
      <p>{t('No tienes nada que administrar aquí.')}</p>
    {/if}
  {/snippet}
</Cargando>

<style>
  .partes {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
    gap: 14px;
    margin-top: 12px;
  }
  .parte {
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 12px 14px;
  }
  h2 {
    margin: 0 0 4px;
    font-size: 16px;
  }
  h2 a {
    color: inherit;
    text-decoration: none;
  }
  .resumen {
    font-weight: 600;
    margin: 6px 0;
  }
  ul {
    margin: 0;
    padding-left: 18px;
    font-size: 14px;
  }
  li {
    padding: 4px 0;
  }
</style>
