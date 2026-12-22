<script lang="ts">
  // La letra va dentro de la aplicación (licencia OFL), sin pedirla a servicios de terceros.
  import '@fontsource-variable/inter';
  import '../app.css';
  import { page } from '$app/state';
  import type { Snippet } from 'svelte';
  import CodigoFuente from '#lib/features/marco/CodigoFuente.svelte';
  import Marco from '#lib/features/marco/Marco.svelte';
  import CambiarContrasena from '#lib/features/sesion/CambiarContrasena.svelte';
  import { ponerSesion } from '#lib/features/sesion/contexto.ts';
  import Entrar from '#lib/features/sesion/Entrar.svelte';
  import PrimeraCuenta from '#lib/features/sesion/PrimeraCuenta.svelte';
  import { Sesion } from '#lib/features/sesion/sesion.svelte.ts';
  import { aplicarTema, leerTema } from '#lib/features/tema/tema.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import Avisos from '#lib/ui/Avisos.svelte';
  import ClicDerecho from '#lib/ui/ClicDerecho.svelte';
  import { suavizarCambioDePantalla } from '#lib/ui/cambio-pantalla.ts';
  import { vigilarTablas } from '#lib/ui/tablas-movil.ts';
  import Desplegables from '#lib/ui/Desplegables.svelte';
  import MenuHost from '#lib/ui/MenuHost.svelte';
  import SelectorFecha from '#lib/ui/SelectorFecha.svelte';

  let { children }: { children: Snippet } = $props();

  const sesion = ponerSesion(new Sesion());
  aplicarTema(leerTema());
  void sesion.cargar();
  // La ficha rápida de la máquina (la que abre el QR) usa su propio marco, más sencillo, para el móvil.
  const rapida = $derived(page.route.id === '/m/[codigo]');
  // En el móvil las tablas de las listas se apilan, con el nombre de cada columna delante del dato.
  $effect(() => vigilarTablas());
  suavizarCambioDePantalla();
</script>

<!-- Al pasar de una ficha a otra del mismo tipo (de una orden a otra) se empieza de cero, sin restos de la anterior.
     También al deshacer un cambio que se hizo en otra pantalla. -->
{#snippet pantalla()}
  {#key `${page.url.pathname} ${avisos.remontar}`}{@render children()}{/key}
{/snippet}

{#if sesion.estado === 'cargando'}
  <p class="centro muted" role="status">Cargando…</p>
{:else if sesion.estado === 'sin-conexion'}
  <div class="centro">
    <p role="alert">No se puede conectar con el servidor.</p>
    <button class="btn" type="button" onclick={() => sesion.cargar()}>Volver a intentarlo</button>
  </div>
{:else if sesion.estado === 'primera-cuenta'}
  <PrimeraCuenta {sesion} />
{:else if sesion.estado === 'fuera'}
  <Entrar {sesion} />
{:else if sesion.yo?.debe_cambiar_contrasena}
  <CambiarContrasena {sesion} />
{:else if rapida}
  <main class="rapida">{@render pantalla()}</main>
{:else}
  <Marco {sesion}>{@render pantalla()}</Marco>
{/if}
<footer><CodigoFuente /></footer>
<Avisos />
<MenuHost />
<Desplegables />
<SelectorFecha />
<ClicDerecho />

<style>
  .centro {
    min-height: 80dvh;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 8px;
  }
  .rapida {
    padding: 16px;
    max-width: 520px;
    margin: 0 auto;
  }
  footer {
    text-align: center;
    padding: 12px;
  }
</style>
