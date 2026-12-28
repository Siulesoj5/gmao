<script lang="ts">
  import { api, mensajeDeError } from '#lib/api/client.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import AltaSegundoFactor from './AltaSegundoFactor.svelte';
  import CodigosRecuperacion from './CodigosRecuperacion.svelte';
  import type { Sesion } from './sesion.svelte.ts';

  /** El segundo factor de la propia cuenta: activarlo, cambiar de móvil, pedir códigos nuevos o quitarlo. */
  let { sesion }: { sesion: Sesion } = $props();
  let version = $state(0);
  const estado = $derived.by(() => {
    void version;
    return api('GET', '/api/yo/segundo-factor');
  });
  let configurando = $state(false);
  let codigos = $state<string[] | null>(null);

  function terminar() {
    configurando = false;
    codigos = null;
    version++;
    void sesion.cargar();
  }

  async function codigosNuevos() {
    try {
      codigos = (await api('POST', '/api/yo/segundo-factor/codigos')).codigos;
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }

  async function quitar() {
    try {
      await api('DELETE', '/api/yo/segundo-factor');
      avisos.ok('Segundo factor quitado');
      terminar();
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }
</script>

<Cargando promesa={estado}>
  {#snippet children(s)}
    {#if codigos}
      <CodigosRecuperacion {codigos} alTerminar={terminar} />
    {:else if configurando}
      <AltaSegundoFactor cambio={s.desde !== null} alTerminar={terminar} />
      <div><button class="btn sutil" type="button" onclick={() => (configurando = false)}>Cancelar</button></div>
    {:else if s.desde}
      <p>
        Activo desde el {fechaHora(s.desde)}. Te quedan {s.codigos_recuperacion} códigos de recuperación.
        {#if s.obligatorio}<span class="muted">Tu cuenta tiene que usarlo.</span>{/if}
      </p>
      <div class="fila">
        <button class="btn" type="button" onclick={() => (configurando = true)}>Cambiar de móvil</button>
        <button class="btn" type="button" onclick={codigosNuevos}>Crear códigos nuevos</button>
        {#if !s.obligatorio}<button class="btn sutil" type="button" onclick={quitar}>Quitar</button>{/if}
      </div>
    {:else}
      <p class="muted">Además de la contraseña, se pide un código que da una aplicación de tu móvil.</p>
      <div><button class="btn" type="button" onclick={() => (configurando = true)}>Activar</button></div>
    {/if}
  {/snippet}
</Cargando>
