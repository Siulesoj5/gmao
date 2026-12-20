<script lang="ts">
  import { resolve } from '$app/paths';
  import { afterNavigate } from '$app/navigation';
  import { page } from '$app/state';
  import type { Snippet } from 'svelte';
  import Campana from '../notificaciones/Campana.svelte';
  import BotonTema from '../tema/BotonTema.svelte';
  import type { Sesion } from '../sesion/sesion.svelte.ts';
  import { mensajeDeError } from '#lib/api/client.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { gruposPara } from './menu.ts';

  /** El marco de la pantalla: menú lateral (según los permisos), cabecera con quién soy, y el contenido. */
  let { sesion, children }: { sesion: Sesion; children: Snippet } = $props();
  const yo = $derived(sesion.yo!);
  const grupos = $derived(gruposPara(yo.permisos, yo.modulos));
  const org = $derived(yo.organizacion);
  // Cambiar de organización cambia todo lo que se ve: se vuelve a cargar la pantalla desde el inicio.
  async function cambiar(e: Event) {
    const id = Number((e.currentTarget as HTMLSelectElement).value);
    try {
      await sesion.cambiarOrganizacion(id);
      window.location.assign(resolve('/'));
    } catch (err) {
      avisos.error(mensajeDeError(err));
    }
  }
  const activa = (ruta: string) =>
    ruta === '/' ? page.url.pathname === resolve('/') : page.url.pathname.startsWith(resolve(ruta as '/'));
  // En el móvil el menú va plegado: se abre con «Menú» y se cierra al ir a otra pantalla.
  let menuAbierto = $state(false);
  afterNavigate(() => (menuAbierto = false));
</script>

{#if yo.viendo_por}
  <div class="viendo" role="status">
    Estás viendo el programa como <strong>{yo.nombre}</strong> ({yo.rol_nombre}). Solo puedes mirar.
    <button class="btn" type="button" onclick={() => sesion.dejarDeVerComo()}>Volver a mi cuenta</button>
  </div>
{/if}
{#if yo.soporte}
  <div class="aviso-org" role="status">
    Acceso de soporte a <strong>{org?.nombre}</strong>: solo consulta, y todo lo que mires queda registrado.
  </div>
{:else if org?.entorno === 'prueba'}
  <div class="aviso-org prueba" role="status">
    Entorno de prueba: los cambios que hagas aquí no afectan a los datos reales.
  </div>
{/if}
{#if org?.solo_lectura}
  <div class="aviso-org" role="status">
    {org.nombre} está en solo lectura ({org.estado}): se puede consultar, pero no cambiar.
  </div>
{/if}
<div class="marco" class:abierto={menuAbierto}>
  <div class="barra-movil">
    <a class="marca" href={resolve('/')}>GMAO</a>
    <span class="fila">
      <Campana />
      <button class="btn" type="button" aria-expanded={menuAbierto} onclick={() => (menuAbierto = !menuAbierto)}>
        {menuAbierto ? 'Cerrar' : 'Menú'}
      </button>
    </span>
  </div>
  <nav aria-label="Menú">
    <a class="marca solo-ancho" href={resolve('/')}>GMAO</a>
    {#each grupos as g (g.grupo)}
      {#if g.grupo}<span class="grupo">{g.grupo}</span>{/if}
      {#each g.secciones as s (s.ruta)}
        <a href={resolve(s.ruta)} aria-current={activa(s.ruta) ? 'page' : undefined}>{s.nombre}</a>
      {/each}
    {/each}
  </nav>
  <div class="cuerpo">
    <header>
      <span class="fila">
        <span><strong>{yo.nombre}</strong> <span class="muted">· {yo.rol_nombre}</span></span>
        {#if yo.organizaciones.length > 1}
          <label class="org">
            <span class="muted">Organización</span>
            <select value={org?.id} onchange={cambiar}>
              {#each yo.organizaciones as o (o.id)}
                <option value={o.id}>{o.ruta}{o.entorno === 'prueba' ? ' (prueba)' : ''}</option>
              {/each}
            </select>
          </label>
        {:else if org}
          <span class="muted">{org.nombre}</span>
        {/if}
      </span>
      <span class="fila">
        <span class="solo-ancho"><Campana /></span>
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
    align-items: start;
    min-height: 100dvh;
  }
  .barra-movil {
    display: none;
  }
  /* Sin esto, una tabla ancha estira toda la página en el móvil en vez de desplazarse dentro de su caja. */
  .cuerpo {
    min-width: 0;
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
  .aviso-org {
    background: var(--accent-soft);
    color: var(--text);
    padding: 8px 16px;
  }
  .aviso-org.prueba {
    background: var(--warn);
    color: #111;
  }
  .org {
    display: inline-flex;
    gap: 6px;
    align-items: center;
  }
  .org select {
    max-width: 320px;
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
      grid-template-rows: auto auto 1fr;
      align-content: start;
    }
    .solo-ancho {
      display: none;
    }
    .barra-movil {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 10px 16px;
      position: sticky;
      top: 0;
      background: var(--bg);
      z-index: 20;
      box-shadow: var(--shadow);
    }
    .barra-movil .marca {
      margin: 0;
    }
    nav {
      display: none;
      padding: 4px 16px 16px;
      column-count: 2;
      column-gap: 24px;
    }
    .abierto nav {
      display: block;
    }
    nav a {
      display: block;
      padding: 9px 0 9px 12px;
      break-inside: avoid;
    }
    .grupo {
      display: block;
      margin: 12px 0 2px 15px;
      break-after: avoid;
    }
    header {
      padding: 8px 16px 0;
      flex-wrap: wrap;
      gap: 6px;
    }
    main {
      padding: 12px 16px 32px;
    }
  }
  /* Al imprimir (el informe mensual, por ejemplo) solo sale el contenido. */
  @media print {
    .marco {
      display: block;
      min-height: 0;
    }
    nav,
    header,
    .barra-movil,
    .aviso-org {
      background: var(--accent-soft);
      color: var(--text);
      padding: 8px 16px;
    }
    .aviso-org.prueba {
      background: var(--warn);
      color: #111;
    }
    .org {
      display: inline-flex;
      gap: 6px;
      align-items: center;
    }
    .org select {
      max-width: 320px;
    }
    .viendo {
      display: none !important;
    }
    main {
      padding: 0;
      max-width: none;
    }
  }
</style>
