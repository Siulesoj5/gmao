<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import { aplicarTema, ETIQUETA_TEMA, leerTema, siguienteTema } from './tema.ts';

  /** Botón de tema: con el oscuro enseña un sol (pasar a claro); con el claro, una luna (pasar a oscuro). */
  let tema = $state(leerTema());

  function cambiar() {
    tema = siguienteTema(tema);
    aplicarTema(tema);
    // También en la cuenta, para que siga igual en otro dispositivo. Si falla, se queda en este navegador.
    void api('PUT', '/api/yo/preferencias', { body: { tema } }).catch(() => undefined);
  }
</script>

<button class="tema" type="button" onclick={cambiar} aria-label={ETIQUETA_TEMA[tema]} title={ETIQUETA_TEMA[tema]}>
  {#if tema === 'oscuro'}
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="4.5" />
      <path
        d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"
      />
    </svg>
  {:else}
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7z" />
    </svg>
  {/if}
</button>

<style>
  .tema {
    display: inline-grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--muted);
    cursor: pointer;
  }
  .tema:hover {
    color: var(--text);
    background: var(--hover);
  }
  .tema:focus-visible {
    outline: 2px solid var(--accent);
  }
  svg {
    width: 20px;
    height: 20px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
