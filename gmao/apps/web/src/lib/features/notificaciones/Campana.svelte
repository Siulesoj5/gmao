<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { api } from '#lib/api/client.ts';
  import { menuContextual } from '#lib/ui/clic-derecho.ts';
  import { fechaHora } from '#lib/ui/formato.ts';
  import type { EntradaMenu } from '#lib/ui/menu.svelte.ts';
  import { resolve } from '$app/paths';
  import Aplazar from './Aplazar.svelte';
  import { CAMBIO } from './aplazar.ts';
  import { rutaDeAviso } from './enlaces.ts';

  /**
   * La campana de avisos: cuántos hay sin leer y la lista. Se consulta al servidor cada minuto (y al volver a la
   * pestaña). Si la persona lo permite, los avisos nuevos salen también como notificación del navegador.
   */
  const pedir = () => api('GET', '/api/notificaciones');
  type Datos = Awaited<ReturnType<typeof pedir>>;
  let datos = $state<Datos>({ sin_leer: 0, lista: [] });
  let abierta = $state(false);
  /** El aviso que se está dejando para más tarde. */
  let aplazando = $state(0);
  let ultimoVisto = 0;
  const navegador = typeof Notification !== 'undefined';
  let permiso = $state(navegador ? Notification.permission : 'denied');

  async function cargar() {
    try {
      const d = await pedir();
      const nuevas = d.lista.filter((n) => !n.leida && n.id > ultimoVisto);
      if (ultimoVisto && navegador && Notification.permission === 'granted' && document.hidden) {
        for (const n of nuevas.slice(0, 3)) new Notification('GMAO', { body: n.texto, tag: `gmao-${n.id}` });
      }
      ultimoVisto = Math.max(ultimoVisto, ...d.lista.map((n) => n.id));
      datos = d;
    } catch {
      // Sin conexión: se vuelve a intentar en el siguiente minuto.
    }
  }

  onMount(() => {
    void cargar();
    const t = setInterval(() => void cargar(), 60_000);
    const alVolver = () => !document.hidden && void cargar();
    document.addEventListener('visibilitychange', alVolver);
    const alCambiar = () => void cargar();
    addEventListener(CAMBIO, alCambiar);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', alVolver);
      removeEventListener(CAMBIO, alCambiar);
    };
  });

  async function abrir(n: Datos['lista'][number]) {
    abierta = false;
    if (!n.leida) {
      await api('POST', '/api/notificaciones/leidas', { body: { ids: [n.id] } }).catch(() => {});
      void cargar();
    }
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- rutaDeAviso ya usa resolve()
    await goto(rutaDeAviso(n.enlace));
  }

  async function todasLeidas() {
    await api('POST', '/api/notificaciones/leidas', { body: {} }).catch(() => {});
    await cargar();
  }

  async function leida(n: Datos['lista'][number]) {
    await api('POST', '/api/notificaciones/leidas', { body: { ids: [n.id] } }).catch(() => {});
    await cargar();
  }
  async function noLeida(n: Datos['lista'][number]) {
    await api('POST', '/api/notificaciones/{id}/no-leida', { params: { id: n.id } }).catch(() => {});
    await cargar();
  }
  async function borrar(n: Datos['lista'][number]) {
    await api('DELETE', '/api/notificaciones/{id}', { params: { id: n.id } }).catch(() => {});
    await cargar();
  }
  /** El clic derecho de un aviso: abrirlo, marcarlo como leído o no leído (o todos) y borrarlo. */
  const menuAviso = (n: Datos['lista'][number]): EntradaMenu[] => [
    { texto: 'Abrir', icono: 'arrow-right', hacer: () => abrir(n) },
    n.leida
      ? { texto: 'Marcar como no leído', icono: 'eye-off', hacer: () => noLeida(n) }
      : { texto: 'Marcar como leído', icono: 'check', hacer: () => leida(n) },
    datos.sin_leer > 0 && { texto: 'Marcar todo como leído', icono: 'list-checks', hacer: todasLeidas },
    n.se_puede_aplazar && { texto: 'Dejar para más tarde', icono: 'clock', hacer: () => void (aplazando = n.id) },
    'raya',
    { texto: 'Borrar', icono: 'trash-2', peligro: true, hacer: () => borrar(n) },
  ];

  async function pedirPermiso() {
    permiso = await Notification.requestPermission();
  }
</script>

<div class="campana">
  <button
    class="btn sutil"
    type="button"
    aria-expanded={abierta}
    aria-label={datos.sin_leer ? `Avisos: ${datos.sin_leer} sin leer` : 'Avisos'}
    onclick={() => (abierta = !abierta)}
  >
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        d="M12 3a6 6 0 0 0-6 6v3.5L4.5 16h15L18 12.5V9a6 6 0 0 0-6-6Zm-2 15a2 2 0 0 0 4 0"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linejoin="round"
      />
    </svg>
    {#if datos.sin_leer}<span class="cuenta">{datos.sin_leer > 99 ? '99+' : datos.sin_leer}</span>{/if}
  </button>
  {#if abierta}
    <div class="panel" role="dialog" aria-label="Avisos">
      <div class="fila cabeza">
        <strong>Avisos</strong>
        {#if datos.sin_leer}
          <button class="btn sutil" type="button" onclick={todasLeidas}>Marcar todo como leído</button>
        {/if}
      </div>
      {#if datos.lista.length === 0}
        <p class="muted">No tienes avisos.</p>
      {:else}
        <ul>
          {#each datos.lista as n (n.id)}
            <li use:menuContextual={() => menuAviso(n)}>
              <button type="button" class:nuevo={!n.leida} onclick={() => abrir(n)}>
                <span>{n.texto}</span>
                <span class="muted pequeno">
                  {n.gravedad === 'critica' ? 'Urgente · ' : ''}{fechaHora(n.creada)}{n.resuelto
                    ? ' · Ya está hecho'
                    : ''}
                </span>
              </button>
              {#if aplazando === n.id}
                <Aplazar
                  id={n.id}
                  hecho={() => {
                    aplazando = 0;
                    void cargar();
                  }}
                  cancelar={() => (aplazando = 0)}
                />
              {:else if n.se_puede_aplazar && !n.leida && !n.resuelto}
                <button class="tarde muted pequeno" type="button" onclick={() => (aplazando = n.id)}>
                  Dejar para más tarde
                </button>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
      <p class="pequeno">
        <a href={resolve('/cuenta/avisos')} onclick={() => (abierta = false)}>Ver todos y elegir cuáles salen aquí</a>
      </p>
      {#if navegador && permiso === 'default'}
        <button class="btn sutil pequeno" type="button" onclick={pedirPermiso}>
          Avisarme también con notificaciones del navegador
        </button>
      {/if}
    </div>
  {/if}
</div>

<style>
  .campana {
    position: relative;
  }
  .campana > button {
    position: relative;
    display: inline-flex;
    align-items: center;
  }
  .cuenta {
    position: absolute;
    top: -2px;
    right: -4px;
    min-width: 18px;
    height: 18px;
    padding: 0 4px;
    border-radius: 9px;
    background: var(--danger);
    color: #fff;
    font-size: 11px;
    font-weight: 700;
    line-height: 18px;
    text-align: center;
  }
  .panel {
    position: absolute;
    right: 0;
    top: calc(100% + 6px);
    width: min(380px, 92vw);
    max-height: 70vh;
    overflow: auto;
    background: var(--panel);
    box-shadow: var(--shadow-lg);
    border-radius: var(--radius);
    padding: 12px;
    z-index: 30;
  }
  /* En el móvil, de lado a lado: si cuelga del botón se sale por la izquierda. */
  @media (max-width: 720px) {
    .panel {
      position: fixed;
      inset: 64px 12px auto;
      width: auto;
    }
  }
  .cabeza {
    justify-content: space-between;
    margin-bottom: 6px;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li > button {
    display: grid;
    gap: 2px;
    width: 100%;
    text-align: left;
    background: none;
    border: 0;
    border-left: 3px solid transparent;
    padding: 8px 8px;
    color: var(--text);
    cursor: pointer;
    font: inherit;
  }
  li > button:hover {
    background: var(--hover);
  }
  li > button.nuevo {
    border-left-color: var(--accent);
    font-weight: 600;
  }
  .pequeno {
    font-size: 12px;
  }
  li > button.tarde {
    width: auto;
    padding: 0 8px 8px 11px;
    border-left: 0;
    color: var(--muted);
    font-size: 12px;
    text-decoration: underline;
  }
</style>
