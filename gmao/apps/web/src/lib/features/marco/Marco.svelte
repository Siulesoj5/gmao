<script lang="ts">
  import { AMBITOS_ENTORNO, sufijoAmbito } from '#lib/features/organizaciones/ambitos.ts';
  import { resolve } from '$app/paths';
  import { afterNavigate, goto } from '$app/navigation';
  import { page } from '$app/state';
  import { fecha, fechaHora, fechaLocal } from '#lib/ui/formato.ts';
  import { tick, type Snippet } from 'svelte';
  import BotonBusqueda from '../busqueda/BotonBusqueda.svelte';
  import Busqueda from '../busqueda/Busqueda.svelte';
  import { olvidarRecientes } from '../busqueda/recientes.svelte.ts';
  import Campana from '../notificaciones/Campana.svelte';
  import BotonTema from '../tema/BotonTema.svelte';
  import { aplicarTema, leerTema, siguienteTema } from '../tema/tema.ts';
  import type { Sesion } from '../sesion/sesion.svelte.ts';
  import { mensajeDeError } from '#lib/api/client.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { vigilarNumeros } from '#lib/ui/campos-numero.ts';
  import Icono from './Icono.svelte';
  import { menuPara, seccionDe } from './menu.ts';
  import { avisoDerecho } from '../organizaciones/vista.ts';
  // En los enlaces del menú, `as '/'`: todas sus rutas existen, pero TypeScript no comprueba de una vez una unión tan
  // larga (más de 25) contra las sobrecargas de resolve().

  /**
   * El marco de la pantalla: menú lateral con las secciones que permiten los permisos, cabecera con quién soy, las
   * pestañas de la sección en la que se está (si tiene más de una pantalla) y el contenido.
   */
  let { sesion, children }: { sesion: Sesion; children: Snippet } = $props();
  // Los campos de número con los botones − y + de la aplicación (ver campos-numero.ts).
  $effect(() => vigilarNumeros());
  const yo = $derived(sesion.yo!);
  const bloques = $derived(menuPara(yo.permisos, yo.modulos, yo.interfaz.ocultas));
  // La pantalla con la que se entra, si la organización ha elegido una: solo la primera vez en cada pestaña.
  $effect(() => {
    const inicio = yo.interfaz.inicio;
    if (!inicio || ruta !== '/' || sessionStorage.getItem('gmao_inicio') === inicio) return;
    sessionStorage.setItem('gmao_inicio', inicio);
    void goto(resolve(inicio as '/'));
  });
  // La dirección sin la base de la aplicación, para buscar en qué sección se está.
  const base = resolve('/').replace(/\/$/, '');
  const ruta = $derived(page.url.pathname.slice(base.length) || '/');
  const actual = $derived(seccionDe(bloques.flat(), ruta));
  const org = $derived(yo.organizacion);
  const t = (texto: string) => sesion.t(texto);
  // El idioma de la página, para el lector de pantalla y el corrector del navegador.
  $effect(() => {
    document.documentElement.lang = sesion.idioma;
  });
  // El derecho de uso, si pide atención: días de gracia, caducado, suspendido o por empezar.
  const avisoDelDerecho = $derived(org ? avisoDerecho(yo.derecho, fecha) : null);
  // Cambiar de organización cambia todo lo que se ve: se vuelve a cargar la pantalla desde el inicio.
  async function cambiar(id: number) {
    try {
      await sesion.cambiarOrganizacion(id);
      window.location.assign(resolve('/'));
    } catch (err) {
      avisos.error(mensajeDeError(err));
    }
  }
  // En el móvil el menú va plegado: se abre con «Menú» y se cierra al ir a otra pantalla.
  let menuAbierto = $state(false);
  afterNavigate(() => (menuAbierto = false));

  async function salir() {
    await sesion.salir();
    olvidarRecientes();
  }

  let buscando = $state(false);
  // Las pantallas leen los filtros de la dirección al abrirse. Si la búsqueda lleva a la misma pantalla con otros (de
  // las órdenes a «Avisar de una avería»), se vuelve a montar para que los lea.
  let saltando = $state(false);
  async function irDesdeBusqueda(href: string) {
    saltando = new URL(href, location.origin).pathname === page.url.pathname;
    await tick();
    try {
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- la dirección ya sale de resolve()
      await goto(href);
    } finally {
      saltando = false;
    }
  }
  // Sube al cambiar el tema desde la búsqueda, para que el botón enseñe el icono que toca.
  let versionTema = $state(0);
  const ordenes = $derived([
    {
      nombre: 'Cambiar entre tema claro y oscuro',
      icono: 'eye' as const,
      sinonimos: 'modo noche color aspecto',
      hacer: () => {
        aplicarTema(siguienteTema(leerTema()));
        versionTema += 1;
      },
    },
    ...yo.organizaciones
      .filter((o) => o.id !== org?.id)
      .map((o) => ({
        nombre: `Cambiar a ${o.nombre}${sufijoAmbito(o.ambito)}`,
        icono: 'building-2' as const,
        sinonimos: `organización empresa planta ${o.ruta}`,
        hacer: () => cambiar(o.id),
      })),
    {
      nombre: 'Mis avisos',
      icono: 'clock' as const,
      sinonimos: 'avisos notificaciones campana alertas aplazar posponer silenciar historial',
      hacer: () => irDesdeBusqueda(resolve('/cuenta/avisos')),
    },
    {
      nombre: 'Soporte',
      icono: 'life-buoy' as const,
      sinonimos: 'soporte ayuda incidencia problema expediente consulta petición avería del programa',
      hacer: () => irDesdeBusqueda(resolve('/soporte')),
    },
    {
      nombre: 'Observabilidad',
      icono: 'activity' as const,
      sinonimos: 'observabilidad métricas monitorización alertas umbrales disponibilidad errores latencia',
      hacer: () => irDesdeBusqueda(resolve('/observabilidad')),
    },
    {
      nombre: 'Versión y novedades',
      icono: 'info' as const,
      sinonimos: 'versión novedades notas publicación acerca de actualización',
      hacer: () => irDesdeBusqueda(resolve('/version')),
    },
    { nombre: 'Salir', icono: 'log-out' as const, sinonimos: 'cerrar sesión desconectar', hacer: salir },
  ]);
</script>

{#if yo.viendo_por}
  <div class="viendo" role="status">
    Estás viendo el programa como <strong>{yo.nombre}</strong> ({yo.rol_nombre}). Solo puedes mirar.
    <button class="btn" type="button" onclick={() => sesion.dejarDeVerComo()}>Volver a mi cuenta</button>
  </div>
{/if}
{#if yo.soporte}
  <div class="aviso-org" role="status">
    Acceso de soporte a <strong>{org?.nombre}</strong>:
    {org?.solo_lectura === false
      ? 'puedes cambiar solo lo que te han autorizado, y todo lo que hagas queda registrado.'
      : 'solo consulta, y todo lo que mires queda registrado.'}
  </div>
{:else if org?.entorno === 'prueba'}
  <div class="aviso-org prueba" role="status">
    Entorno de {AMBITOS_ENTORNO[org.ambito].toLowerCase()}: los cambios que hagas aquí no afectan a los datos reales.
  </div>
{/if}
{#if yo.emergencia?.hasta && !yo.viendo_por}
  <div class="aviso-org" role="status">
    Acceso de emergencia hasta el {fechaHora(yo.emergencia.hasta)}: lo que cambies queda registrado y se revisará.
    <a href={resolve('/cuenta')}>Terminarlo</a>
  </div>
{/if}
{#if avisoDelDerecho}
  <div class="aviso-org" class:prueba={yo.derecho.estado === 'gracia'} role="status">{avisoDelDerecho}</div>
{/if}
{#if org?.solo_lectura && !(avisoDelDerecho && org.estado === 'activa')}
  <div class="aviso-org" role="status">
    {org.nombre} está en solo lectura ({org.estado}): se puede consultar, pero no cambiar.
  </div>
{/if}
<div class="marco" class:abierto={menuAbierto}>
  <div class="barra-movil">
    <a class="marca" href={resolve('/')}>GMAO</a>
    <span class="fila">
      <BotonBusqueda soloIcono {t} abrir={() => (buscando = true)} />
      <Campana />
      <button class="btn" type="button" aria-expanded={menuAbierto} onclick={() => (menuAbierto = !menuAbierto)}>
        {menuAbierto ? t('Cerrar') : t('Menú')}
      </button>
    </span>
  </div>
  <nav class="menu" aria-label={t('Menú')}>
    <a class="marca solo-ancho" href={resolve('/')}>GMAO</a>
    {#each bloques as bloque, i (i)}
      {#if i > 0}<hr />{/if}
      {#each bloque as s (s.nombre)}
        <a
          href={resolve(s.paginas[0]!.ruta as '/')}
          aria-current={actual?.seccion.nombre === s.nombre ? 'page' : undefined}
        >
          <Icono nombre={s.icono} />
          <span>{t(s.nombre)}</span>
        </a>
      {/each}
    {/each}
  </nav>
  <div class="cuerpo">
    <header>
      <span class="fila">
        <span>
          <a class="yo" href={resolve('/cuenta')} title={t('Mi cuenta: preferencias y delegaciones')}>
            <strong>{yo.nombre}</strong>
          </a>
          <span class="muted">· {yo.rol_nombre}</span>
        </span>
        {#if yo.organizaciones.length > 1}
          <label class="org">
            <span class="muted">{t('Organización')}</span>
            <select value={org?.id} onchange={(e) => cambiar(Number(e.currentTarget.value))}>
              {#each yo.organizaciones as o (o.id)}
                <option value={o.id}>{o.ruta}{sufijoAmbito(o.ambito)}</option>
              {/each}
            </select>
          </label>
        {:else if org}
          <span class="muted">{org.nombre}</span>
        {/if}
      </span>
      <span class="fila">
        <span class="solo-ancho"><BotonBusqueda {t} abrir={() => (buscando = true)} /></span>
        <span class="solo-ancho"><Campana /></span>
        {#key versionTema}<BotonTema />{/key}
        <button class="btn sutil" type="button" onclick={salir}>{t('Salir')}</button>
      </span>
    </header>
    {#if actual && actual.seccion.paginas.length > 1 && !actual.seccion.pestanasPropias}
      <nav class="pestanas-seccion" aria-label={t(actual.seccion.nombre)}>
        {#each actual.seccion.paginas as p (p.ruta)}
          <a href={resolve(p.ruta as '/')} aria-current={actual.pagina.ruta === p.ruta ? 'page' : undefined}>
            {t(p.nombre)}
          </a>
        {/each}
      </nav>
    {/if}
    <main>
      {#if !saltando}{@render children()}{/if}
    </main>
  </div>
</div>
<!-- Al pie de cada página impresa: de quién es, qué es y cuándo se imprimió; a su derecha va el número de página. -->
<div class="pie-impreso solo-impreso" aria-hidden="true">
  {[org?.nombre, actual?.pagina.nombre, `impreso el ${fecha(fechaLocal())}`].filter(Boolean).join(' · ')}
</div>
<Busqueda {yo} {ordenes} bind:abierta={buscando} ir={irDesdeBusqueda} />

<style>
  .marco {
    display: grid;
    grid-template-columns: auto 1fr;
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
  .menu {
    display: flex;
    flex-direction: column;
    gap: 1px;
    width: 256px;
    padding: 18px 12px;
    position: sticky;
    top: 0;
    max-height: 100dvh;
    overflow-y: auto;
    border-right: 1px solid var(--border);
    min-height: 100dvh;
  }
  .menu a {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 10px;
    border-radius: 7px;
    color: var(--muted);
    text-decoration: none;
    font-size: 14.5px;
    line-height: 1.3;
  }
  .menu a :global(svg) {
    flex: none;
  }
  .menu a:hover {
    color: var(--text);
    background: var(--hover);
  }
  .menu a[aria-current='page'] {
    color: var(--accent);
    background: var(--accent-soft);
    box-shadow: inset 3px 0 0 var(--accent);
    border-radius: 0 7px 7px 0;
    font-weight: 600;
  }
  .menu a[aria-current='page'] :global(svg) {
    color: var(--accent);
  }
  hr {
    border: 0;
    border-top: 1px solid var(--border);
    margin: 7px 10px;
  }
  /* Las pantallas de la sección, como pestañas encima del contenido. */
  .pestanas-seccion {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin: 12px 28px 0;
    border-bottom: 1px solid var(--border);
    max-width: 1504px;
  }
  .pestanas-seccion a {
    padding: 8px 14px;
    margin-bottom: -1px;
    border-bottom: 2px solid transparent;
    color: var(--muted);
    text-decoration: none;
    font-size: 14.5px;
  }
  .pestanas-seccion a:hover {
    color: var(--text);
  }
  .pestanas-seccion a[aria-current='page'] {
    color: var(--text);
    border-bottom-color: var(--accent);
    font-weight: 600;
  }
  .marca,
  .menu a.marca {
    font-weight: 700;
    font-size: 18px;
    margin-bottom: 12px;
    color: var(--text);
    background: none;
    text-decoration: none;
  }
  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 14px 32px 0;
  }
  /* La búsqueda, los avisos, el tema y Salir, siempre en una línea: si falta sitio, baja la organización. */
  header > .fila:last-child {
    flex-wrap: nowrap;
    flex: none;
  }
  main {
    padding: 18px 28px 48px;
    max-width: 1560px;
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
    .menu {
      display: none;
      width: auto;
      position: static;
      max-height: none;
      min-height: 0;
      border-right: 0;
      padding: 4px 12px 16px;
    }
    .abierto .menu {
      display: flex;
    }
    .menu .solo-ancho {
      display: none;
    }
    .menu a {
      padding: 10px;
    }
    .pestanas-seccion {
      margin: 8px 16px 0;
    }
    /* Arriba, quién eres a la izquierda y el tema y Salir a la derecha; debajo, la organización a lo ancho. */
    header {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
      padding: 8px 16px 0;
      gap: 4px 8px;
    }
    header > .fila:first-child {
      display: contents;
    }
    header > .fila:first-child > :first-child {
      grid-row: 1;
      grid-column: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    header > .fila:last-child {
      grid-row: 1;
      grid-column: 2;
      gap: 2px;
    }
    header > .fila:first-child > :nth-child(2) {
      grid-row: 2;
      grid-column: 1 / -1;
    }
    .org {
      display: flex;
      min-width: 0;
    }
    .org select {
      flex: 1;
      min-width: 0;
      max-width: none;
    }
    main {
      padding: 12px 16px 32px;
    }
  }
  /* Al imprimir solo sale el contenido, con el margen de la hoja en cada página (ver la impresión en app.css). */
  @media print {
    .marco {
      display: block;
      min-height: 0;
    }
    nav,
    header,
    .barra-movil,
    .aviso-org,
    .viendo {
      display: none !important;
    }
    .cuerpo {
      padding: 16mm 16mm 20mm;
      box-decoration-break: clone;
    }
    main {
      padding: 0;
      max-width: none;
      /* La letra de pantalla (15 px) queda en 9 puntos, la de un documento, y en la hoja caben las tablas anchas. */
      zoom: 0.8;
    }
    .pie-impreso {
      position: fixed;
      left: 16mm;
      right: 16mm;
      bottom: 7mm;
      height: 5mm;
      padding-right: 42mm;
      font-size: 8pt;
      line-height: 5mm;
      color: var(--muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
  }
  .yo {
    color: inherit;
    text-decoration: none;
  }
  .yo:hover {
    text-decoration: underline;
  }
</style>
