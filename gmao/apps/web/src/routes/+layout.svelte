<script lang="ts">
  // La letra va dentro de la aplicación (licencia OFL), sin pedirla a servicios de terceros.
  import '@fontsource-variable/inter';
  import '../app.css';
  import { page } from '$app/state';
  import { alPerderSesion } from '#lib/api/client.ts';
  import type { Snippet } from 'svelte';
  import { altaRapida } from '#lib/features/maestros/alta-rapida.svelte.ts';
  import AltaRapida from '#lib/features/maestros/AltaRapida.svelte';
  import CodigoFuente from '#lib/features/marco/CodigoFuente.svelte';
  import Marco from '#lib/features/marco/Marco.svelte';
  import CambiarContrasena from '#lib/features/sesion/CambiarContrasena.svelte';
  import CodigoSegundoFactor from '#lib/features/sesion/CodigoSegundoFactor.svelte';
  import ConfigurarSegundoFactor from '#lib/features/sesion/ConfigurarSegundoFactor.svelte';
  import ConfirmarIdentidad from '#lib/features/sesion/ConfirmarIdentidad.svelte';
  import { ponerSesion } from '#lib/features/sesion/contexto.ts';
  import AceptarInvitacion from '#lib/features/sesion/AceptarInvitacion.svelte';
  import Entrar from '#lib/features/sesion/Entrar.svelte';
  import PrimeraCuenta from '#lib/features/sesion/PrimeraCuenta.svelte';
  import { Sesion } from '#lib/features/sesion/sesion.svelte.ts';
  import FichaBreve from '#lib/features/usuarios/FichaBreve.svelte';
  import { aplicarTema, leerTema } from '#lib/features/tema/tema.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import Avisos from '#lib/ui/Avisos.svelte';
  import ClicDerecho from '#lib/ui/ClicDerecho.svelte';
  import { suavizarCambioDePantalla } from '#lib/ui/cambio-pantalla.ts';
  import { vigilarTablas } from '#lib/ui/tablas-movil.ts';
  import { vigilarValores } from '#lib/ui/valores-campo.ts';
  import Desplegables from '#lib/ui/Desplegables.svelte';
  import MenuHost from '#lib/ui/MenuHost.svelte';
  import SelectorFecha from '#lib/ui/SelectorFecha.svelte';

  let { children }: { children: Snippet } = $props();

  const sesion = ponerSesion(new Sesion());
  // El enlace de una invitación lleva el código detrás de «#», que no llega al servidor ni a los registros.
  let invitacion = $state(/^#invitacion=([0-9a-f]{64})$/.exec(globalThis.location?.hash ?? '')?.[1] ?? '');
  function olvidarInvitacion() {
    invitacion = '';
    history.replaceState(null, '', location.pathname + location.search);
  }
  aplicarTema(leerTema());
  void sesion.cargar();
  $effect(() => alPerderSesion(() => sesion.perdida()));
  // El tema guardado en la cuenta manda sobre el de este navegador.
  $effect(() => {
    const t = sesion.yo?.preferencias.tema;
    if (t === 'claro' || t === 'oscuro') aplicarTema(t);
  });
  // La ficha rápida de la máquina (la que abre el QR) usa su propio marco, más sencillo, para el móvil.
  const rapida = $derived(page.route.id === '/m/[codigo]');
  // La pantalla colgada en el taller se abre con su enlace, sin la cuenta de nadie.
  const colgada = $derived(page.route.id === '/pantalla');
  // En el móvil las tablas de las listas se apilan, con el nombre de cada columna delante del dato.
  $effect(() => vigilarTablas());
  // Cada campo solo deja escribir lo que le toca, también en Firefox.
  $effect(() => vigilarValores());
  suavizarCambioDePantalla();
</script>

<!-- Al pasar de una ficha a otra del mismo tipo (de una orden a otra) se empieza de cero, sin restos de la anterior.
     También al deshacer un cambio que se hizo en otra pantalla. -->
{#snippet pantalla()}
  {#key `${page.url.pathname} ${avisos.remontar}`}{@render children()}{/key}
{/snippet}

{#if colgada}
  {@render children()}
{:else if sesion.estado === 'cargando'}
  <p class="centro muted" role="status">Cargando…</p>
{:else if sesion.estado === 'sin-conexion'}
  <div class="centro">
    <p role="alert">No se puede conectar con el servidor.</p>
    <button class="btn" type="button" onclick={() => sesion.cargar()}>Volver a intentarlo</button>
  </div>
{:else if sesion.estado === 'primera-cuenta'}
  <PrimeraCuenta {sesion} />
{:else if (sesion.estado === 'fuera' || sesion.estado === 'dentro') && invitacion}
  <AceptarInvitacion {sesion} codigo={invitacion} alTerminar={olvidarInvitacion} />
{:else if sesion.estado === 'fuera'}
  <Entrar {sesion} />
{:else if sesion.yo?.segundo_factor === 'pendiente'}
  <CodigoSegundoFactor {sesion} />
{:else if sesion.yo?.debe_cambiar_contrasena}
  <CambiarContrasena {sesion} />
{:else if sesion.yo?.segundo_factor === 'por_configurar'}
  <ConfigurarSegundoFactor {sesion} />
{:else if rapida}
  <main class="rapida">{@render pantalla()}</main>
{:else}
  <Marco {sesion}>{@render pantalla()}</Marco>
{/if}
<footer><CodigoFuente /></footer>
<Avisos />
<ConfirmarIdentidad {sesion} />
{#if altaRapida.abierta}
  {#key altaRapida.abierta}
    <AltaRapida que={altaRapida.abierta.que} texto={altaRapida.abierta.texto} />
  {/key}
{/if}
<FichaBreve {sesion} />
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
