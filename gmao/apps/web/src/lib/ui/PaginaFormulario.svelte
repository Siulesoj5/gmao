<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import type { NombreIcono } from '#lib/features/marco/iconos.ts';
  import { usarT } from '#lib/i18n/usar.ts';

  /**
   * Un formulario con el aspecto de una ficha: arriba, el dibujo, el nombre y las acciones; debajo, los datos en filas
   * y, a la derecha, una hoja con las propiedades. Ocupa la página: quien lo usa esconde lo demás mientras está abierto.
   */
  let {
    icono,
    seccion,
    titulo,
    accion,
    ocupado = false,
    error = '',
    onsubmit,
    alCancelar,
    dentro = false,
    cabeza,
    children,
    lado,
    otra,
  }: {
    icono: NombreIcono;
    /** De dónde se viene, para las migas. Sin ella no salen (la página ya enseña las suyas). */
    seccion?: string;
    titulo: string;
    /** El texto del botón principal. */
    accion: string;
    ocupado?: boolean;
    error?: string | null;
    onsubmit: (e: SubmitEvent) => void;
    alCancelar?: () => void;
    /** Dentro de otra página: sin dibujo y con los botones al final. */
    dentro?: boolean;
    /** El nombre y el código, que se escriben en el sitio del título. Sin ella sale el título. */
    cabeza?: Snippet;
    children: Snippet;
    lado?: Snippet;
    /** Otro botón, entre cancelar y el principal. */
    otra?: Snippet;
  } = $props();
  const t = usarT();
</script>

{#snippet acciones()}
  <div class="acciones" class:dentro>
    {#if alCancelar}<button class="btn" type="button" onclick={alCancelar}>{t('Cancelar')}</button>{/if}
    {@render otra?.()}
    <button class="btn primario" disabled={ocupado}>{accion}</button>
  </div>
{/snippet}

<form class="formulario pagina-formulario" class:dentro aria-label={titulo} {onsubmit}>
  {#if seccion}
    <nav class="migas" aria-label={t('Dónde estás')}>
      <button type="button" onclick={alCancelar}><Icono nombre={icono} tamano={15} />{seccion}</button>
      <Icono nombre="chevron-right" tamano={14} />
      <span>{titulo}</span>
    </nav>
  {/if}
  <header>
    {#if !dentro}<span class="dibujo"><Icono nombre={icono} tamano={26} /></span>{/if}
    <div class="cabeza">
      {#if cabeza}{@render cabeza()}{:else}{#if dentro}<h2>{titulo}</h2>{:else}<h1>{titulo}</h1>{/if}{/if}
    </div>
    {#if !dentro}{@render acciones()}{/if}
  </header>
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  {#if lado}
    <div class="documento">
      <div>{@render children()}</div>
      <aside>{@render lado()}</aside>
    </div>
  {:else}
    <div class="cuerpo">{@render children()}</div>
  {/if}
  {#if dentro}{@render acciones()}{/if}
</form>

<style>
  .migas button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--muted);
    font: inherit;
    cursor: pointer;
  }
  .migas button:hover {
    color: var(--text);
  }
  header {
    display: flex;
    align-items: flex-start;
    gap: 14px;
    margin: 4px 0 14px;
  }
  .dibujo {
    flex: none;
    display: grid;
    place-items: center;
    width: 52px;
    height: 52px;
    border-radius: 9px;
    background: var(--panel-2);
    color: var(--accent);
  }
  .cabeza {
    flex: 1;
    min-width: 0;
    max-width: 760px;
  }
  h1 {
    margin: 9px 0 0;
    font-size: 25px;
  }
  .acciones {
    display: flex;
    gap: 8px;
    margin-left: auto;
    padding-top: 6px;
  }
  .acciones.dentro {
    margin: 14px 0 0;
    padding: 0;
  }
  .error {
    margin: 0 0 12px;
  }
  .documento {
    grid-template-columns: minmax(0, 1fr) 400px;
  }
  .documento > * {
    min-width: 0;
  }
  .cuerpo {
    max-width: 860px;
  }
  @media (max-width: 1100px) {
    .documento {
      grid-template-columns: 1fr;
      gap: 0;
    }
  }
  /* En el móvil los botones se quedan a mano, abajo del todo. */
  @media (max-width: 720px) {
    .dibujo {
      width: 40px;
      height: 40px;
    }
    .acciones:not(.dentro) {
      position: fixed;
      inset: auto 0 0;
      z-index: 20;
      padding: 10px 16px calc(10px + env(safe-area-inset-bottom));
      background: var(--bg);
      border-top: 1px solid var(--border);
    }
    .acciones:not(.dentro) .btn {
      flex: 1;
      justify-content: center;
      padding: 9px 12px;
    }
    form:not(.dentro) {
      padding-bottom: 72px;
    }
  }
</style>
