<script lang="ts">
  import { afterNavigate } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import type { Sesion } from '#lib/features/sesion/sesion.svelte.ts';
  import Avatar from '#lib/ui/Avatar.svelte';
  import { copiar } from '#lib/ui/portapapeles.ts';
  import { colocarFicha, fichaBreve, vigilarPersonas } from './ficha-breve.svelte.ts';
  import { conexionCorta, llevaEspecialidad, ROLES } from './personas.ts';

  /**
   * La ficha breve de una persona, al lado de su nombre: quién es, qué hace y cómo localizarla. Se cierra al pulsar
   * fuera, con Escape, al desplazar la página o al ir a otra pantalla.
   */
  let { sesion, fetcher }: { sesion: Sesion; fetcher?: typeof fetch } = $props();
  type Persona = Respuesta<'/api/personas/{id}'>;

  let el = $state<HTMLElement>();
  let persona = $state.raw<Persona | null>(null);
  let error = $state('');
  const a = $derived(fichaBreve.abierta);
  const soyYo = $derived(a?.id === sesion.yo?.id);
  const linea = $derived(
    persona
      ? [persona.puesto, llevaEspecialidad(persona.rol) ? persona.especialidad : ''].filter(Boolean).join(' · ')
      : '',
  );

  $effect(() => vigilarPersonas());
  afterNavigate(() => fichaBreve.cerrar());

  $effect(() => {
    const abierta = a;
    persona = null;
    error = '';
    if (!abierta) return;
    api('GET', '/api/personas/{id}', { params: { id: abierta.id }, fetcher }).then(
      (p) => {
        if (fichaBreve.abierta === abierta) persona = p;
      },
      (e: unknown) => {
        if (fichaBreve.abierta === abierta) error = mensajeDeError(e);
      },
    );
  });

  // Dónde estaba el nombre al colocar la ficha, para saber si se ha movido.
  let sitio = { left: 0, top: 0 };
  function colocar() {
    if (!a || !el) return;
    const ancla = a.ancla.getBoundingClientRect();
    sitio = { left: ancla.left, top: ancla.top };
    // El ancho de la página sin la barra de desplazamiento, que es donde se apoya `bottom` y `left`.
    const { clientWidth, clientHeight } = document.documentElement;
    const p = colocarFicha(ancla, el.offsetWidth, { ancho: clientWidth, alto: clientHeight });
    el.style.left = `${p.left}px`;
    el.style.top = p.top === null ? 'auto' : `${p.top}px`;
    el.style.bottom = p.bottom === null ? 'auto' : `${p.bottom}px`;
    el.style.maxHeight = `${p.altoMaximo}px`;
  }
  const seHaMovido = () => {
    const r = a!.ancla.getBoundingClientRect();
    return Math.abs(r.top - sitio.top) > 2 || Math.abs(r.left - sitio.left) > 2;
  };
  $effect(() => {
    if (!a || !el) return;
    colocar();
    el.focus({ preventScroll: true });
    // Si cambia la pantalla de debajo, la ficha sigue al nombre; si el nombre ya no está o no se ve, se cierra.
    const vigia = new MutationObserver(() => {
      if (!a.ancla.isConnected || !a.ancla.getClientRects().length) fichaBreve.cerrar();
      else if (seHaMovido()) colocar();
    });
    vigia.observe(document.body, { childList: true, subtree: true });
    return () => vigia.disconnect();
  });

  // También el de una tabla o un tablero que se desplaza por dentro. El aviso puede llegar tarde, ya abierta la ficha:
  // solo se cierra si el nombre se ha movido.
  function alDesplazar() {
    if (a && seHaMovido()) fichaBreve.cerrar();
  }
  function fuera(e: Event) {
    const t = e.target as Node;
    if (a && !el?.contains(t) && !a.ancla.contains(t)) fichaBreve.cerrar();
  }
  /** Escape cierra la ficha y el tabulador, al pasar de lo último (o de lo primero, hacia atrás); vuelve al nombre. */
  function teclas(e: KeyboardEvent) {
    if (!a || !el) return;
    if (e.key === 'Tab') {
      const pulsables = [...el.querySelectorAll<HTMLElement>('a[href], button')];
      const foco = document.activeElement;
      const sale = e.shiftKey ? foco === el || foco === pulsables[0] : foco === (pulsables.at(-1) ?? el);
      if (el.contains(foco) && !sale) return;
    } else if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    fichaBreve.cerrar(true);
  }
</script>

<svelte:window
  onpointerdowncapture={fuera}
  onkeydowncapture={teclas}
  onscrollcapture={alDesplazar}
  onresize={() => fichaBreve.cerrar()}
/>

{#if a}
  <div class="ficha-breve" role="dialog" aria-label="Ficha de {a.nombre}" tabindex="-1" bind:this={el}>
    <div class="cabeza">
      <Avatar nombre={persona?.nombre ?? a.nombre} tamano={48} />
      <div>
        <b class="nombre">{persona?.nombre ?? a.nombre}</b>
        {#if linea}<div class="muted">{linea}</div>{/if}
      </div>
    </div>
    {#if persona}
      <div class="chapas">
        <span class="chapa sin-punto">{persona.tecnica ? 'Cuenta técnica' : ROLES[persona.rol]}</span>
        {#if persona.baja}<span class="chapa gris sin-punto">Ya no trabaja aquí</span>{/if}
        {#if soyYo}<span class="chapa gris sin-punto">Tú</span>{/if}
      </div>
      {#if persona.funciones}<p>{persona.funciones}</p>{/if}
      <ul>
        <li><Icono nombre="building" tamano={15} /><span>{persona.organizacion}</span></li>
        {#if persona.telefono}
          <li>
            <Icono nombre="phone" tamano={15} /><a href="tel:{persona.telefono.replace(/\s/g, '')}">
              {persona.telefono}
            </a>
          </li>
        {/if}
        {#if persona.email}
          <li><Icono nombre="mail" tamano={15} /><a href="mailto:{persona.email}">{persona.email}</a></li>
        {/if}
        {#if persona.gestionable && !persona.tecnica}
          <li>
            <Icono nombre="clock" tamano={15} /><span>Última conexión: {conexionCorta(persona.ultima_conexion)}</span>
          </li>
        {/if}
      </ul>
      {#if persona.email || persona.gestionable || soyYo}
        <div class="acciones">
          {#if persona.gestionable}
            <a class="btn" href={resolve('/usuarios/[id]', { id: String(persona.id) })}>Ver ficha completa</a>
          {:else if soyYo}
            <a class="btn" href={resolve('/cuenta')}>Mi cuenta</a>
          {/if}
          {#if persona.email}
            <button class="btn sutil" type="button" onclick={() => copiar(persona!.email!, 'Correo copiado')}>
              Copiar correo
            </button>
          {/if}
        </div>
      {/if}
    {:else if error}
      <p class="muted" role="alert">{error}</p>
    {:else}
      <p class="muted" role="status">Cargando…</p>
    {/if}
  </div>
{/if}

<style>
  .ficha-breve {
    position: fixed;
    z-index: 950;
    width: min(320px, calc(100vw - 16px));
    overflow-y: auto;
    padding: 16px;
    background: var(--panel);
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: 12px;
    box-shadow: var(--shadow-lg);
    font-size: 14px;
    outline: none;
  }
  .cabeza {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .cabeza > div {
    min-width: 0;
  }
  .nombre {
    font-size: 16.5px;
    overflow-wrap: anywhere;
  }
  .chapas {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 12px;
  }
  p {
    margin: 12px 0 0;
    white-space: pre-line;
    overflow-wrap: anywhere;
  }
  ul {
    list-style: none;
    margin: 12px 0 0;
    padding: 0;
    display: grid;
    gap: 7px;
  }
  li {
    display: flex;
    align-items: center;
    gap: 9px;
  }
  li > :global(svg) {
    flex: none;
    color: var(--muted);
  }
  li > :not(:global(svg)) {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .acciones {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 14px;
  }
  @media print {
    .ficha-breve {
      display: none;
    }
  }
</style>
