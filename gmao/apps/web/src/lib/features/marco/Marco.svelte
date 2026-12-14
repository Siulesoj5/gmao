<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import type { Snippet } from 'svelte';
  import BotonTema from '../tema/BotonTema.svelte';
  import type { Sesion } from '../sesion/sesion.svelte.ts';
  import { seccionesPara } from './menu.ts';

  /** El marco de la pantalla: menú lateral (según los permisos), cabecera con quién soy, y el contenido. */
  let { sesion, children }: { sesion: Sesion; children: Snippet } = $props();
  const yo = $derived(sesion.yo!);
  const secciones = $derived(seccionesPara(yo.permisos));
  const activa = (ruta: string) =>
    ruta === '/' ? page.url.pathname === resolve('/') : page.url.pathname.startsWith(resolve(ruta as '/'));
</script>

{#if yo.viendo_por}
  <div class="viendo" role="status">
    Estás viendo el programa como <strong>{yo.nombre}</strong> ({yo.rol_nombre}). Solo puedes mirar.
    <button class="btn" type="button" onclick={() => sesion.dejarDeVerComo()}>Volver a mi cuenta</button>
  </div>
{/if}
<div class="marco">
  <nav aria-label="Menú">
    <a class="marca" href={resolve('/')}>GMAO</a>
    {#each secciones as s (s.ruta)}
      <a href={resolve(s.ruta)} aria-current={activa(s.ruta) ? 'page' : undefined}>{s.nombre}</a>
    {/each}
  </nav>
  <div class="cuerpo">
    <header>
      <span><strong>{yo.nombre}</strong> <span class="muted">· {yo.rol_nombre}</span></span>
      <span class="fila">
        <BotonTema />
        <button class="btn sutil" type="button" onclick={() => sesion.salir()}>Salir</button>
      </span>
    </header>
    <main>{@render children()}</main>
  </div>
</div>

<style>
  .marco {
    display: grid;
    grid-template-columns: 220px 1fr;
    min-height: 100dvh;
  }
  nav {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 16px 10px;
    background: var(--panel);
    border-right: 1px solid var(--border);
  }
  nav a {
    padding: 8px 10px;
    border-radius: 8px;
    color: var(--text);
    text-decoration: none;
  }
  nav a:hover {
    background: var(--hover);
  }
  nav a[aria-current='page'] {
    background: var(--accent-soft);
    font-weight: 600;
  }
  .marca {
    font-weight: 700;
    font-size: 18px;
    margin-bottom: 12px;
  }
  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 10px 24px;
    border-bottom: 1px solid var(--border);
    background: var(--panel);
  }
  main {
    padding: 24px;
    max-width: 1200px;
  }
  .viendo {
    background: var(--warn);
    color: #111;
    padding: 8px 16px;
    display: flex;
    gap: 12px;
    align-items: center;
  }
  @media (max-width: 720px) {
    .marco {
      grid-template-columns: 1fr;
    }
    nav {
      flex-direction: row;
      overflow-x: auto;
      border-right: 0;
      border-bottom: 1px solid var(--border);
    }
    .marca {
      margin: 0 8px 0 0;
    }
    main {
      padding: 16px;
    }
  }
</style>
