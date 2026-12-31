<script lang="ts" generics="T">
  import type { Snippet } from 'svelte';
  import { mensajeDeError } from '#lib/api/client.ts';
  import { usarT } from '#lib/i18n/usar.ts';

  /**
   * Enseña «Cargando…», el error o el contenido de una promesa. Si la promesa cambia (se ha guardado algo o se ha
   * tocado un filtro), lo anterior sigue a la vista hasta que llega lo nuevo: la pantalla no se vacía, no pierde el
   * sitio por el que se iba y no se borra lo que se estaba escribiendo. Si tarda, una línea arriba avisa de que se está
   * actualizando. Con `callado` no enseña ni la espera ni el error (para un dato suelto que ya los enseña en otro sitio).
   */
  let {
    promesa,
    children,
    callado = false,
  }: { promesa: Promise<T>; children: Snippet<[T]>; callado?: boolean } = $props();

  const t = usarT();
  let datos = $state.raw<{ valor: T } | null>(null);
  let error = $state('');
  let esperando = $state(true);

  $effect.pre(() => {
    let vigente = true;
    esperando = true;
    promesa.then(
      (valor) => {
        if (!vigente) return;
        datos = { valor };
        error = '';
        esperando = false;
      },
      (e: unknown) => {
        if (!vigente) return;
        error = mensajeDeError(e);
        esperando = false;
      },
    );
    // Si llega otra promesa antes, la respuesta de esta ya no interesa.
    return () => (vigente = false);
  });
</script>

{#if !callado}
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  {#if esperando && datos}
    <div class="actualizando" role="progressbar" aria-label={t('Actualizando')}></div>
  {:else if esperando && !error}
    <p class="muted" role="status">{t('Cargando…')}</p>
  {/if}
{/if}
{#if datos}{@render children(datos.valor)}{/if}

<style>
  /* Sale solo si la espera pasa de 0,4 s, para que lo normal (que es más rápido) no parpadee. */
  .actualizando {
    position: fixed;
    inset: 0 0 auto;
    height: 3px;
    z-index: 50;
    background: var(--accent);
    transform-origin: left;
    pointer-events: none;
    animation: avanzar 4s 0.4s ease-out both;
  }
  @keyframes avanzar {
    from {
      transform: scaleX(0);
    }
    to {
      transform: scaleX(0.9);
    }
  }
</style>
