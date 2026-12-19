<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import type { Snippet } from 'svelte';
  import BotonTema from '../tema/BotonTema.svelte';
  import type { Sesion } from '../sesion/sesion.svelte.ts';
  import { gruposPara } from './menu.ts';

  /** El marco de la pantalla: menú lateral (según los permisos), cabecera con quién soy, y el contenido. */
  let { sesion, children }: { sesion: Sesion; children: Snippet } = $props();
  const yo = $derived(sesion.yo!);
  const grupos = $derived(gruposPara(yo.permisos));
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
    {#each grupos as g (g.grupo)}
      {#if g.grupo}<span class="grupo">{g.grupo}</span>{/if}
      {#each g.secciones as s (s.ruta)}
        <a href={resolve(s.ruta)} aria-current={activa(s.ruta) ? 'page' : undefined}>{s.nombre}</a>
      {/each}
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
    padding: 20px 12px 20px 20px;
  }
  nav a {
    padding: 7px 0 7px 12px;
    border-left: 3px solid transparent;
    color: var(--muted);
    text-decoration: none;
  }
  nav a:hover {
    color: var(--text);
  }
  nav a[aria-current='page'] {
    color: var(--text);
    border-left-color: var(--accent);
    font-weight: 600;
  }
  .grupo {
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
    margin: 14px 0 2px 15px;
  }
  .marca {
    font-weight: 700;
    font-size: 18px;
    margin-bottom: 16px;
    color: var(--text);
    border-left: 0;
  }
  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 14px 32px 0;
  }
  main {
    padding: 20px 32px 48px;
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
      padding: 12px 16px;
      gap: 4px 16px;
      align-items: center;
    }
    .grupo {
      display: none;
    }
    nav a {
      border-left: 0;
      border-bottom: 2px solid transparent;
      padding: 4px 0;
      white-space: nowrap;
    }
    nav a[aria-current='page'] {
      border-bottom-color: var(--accent);
    }
    header {
      padding: 4px 16px 0;
    }
    .marca {
      margin: 0 8px 0 0;
    }
    main {
      padding: 16px;
    }
  }
</style>
