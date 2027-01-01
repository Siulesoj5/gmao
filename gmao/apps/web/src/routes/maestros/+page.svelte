<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import Almacenes from '#lib/features/maestros/Almacenes.svelte';
  import CabeceraMaestros from '#lib/features/maestros/CabeceraMaestros.svelte';
  import {
    entrada,
    filtrarIndice,
    GRUPO_CODIFICACION,
    iconoGrupo,
    INDICE,
    type Tabla,
    type TablaSimple,
  } from '#lib/features/maestros/indice.ts';
  import Marcas from '#lib/features/maestros/Marcas.svelte';
  import TablaDatos from '#lib/features/maestros/TablaDatos.svelte';
  import TablaMaestra from '#lib/features/maestros/TablaMaestra.svelte';
  import Ubicaciones from '#lib/features/maestros/Ubicaciones.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { numero } from '#lib/ui/formato.ts';
  import Cargando from '#lib/ui/Cargando.svelte';

  /**
   * Tablas maestras: desde aquí se ven todos los datos del programa. A la izquierda, el índice por grupos con cuántos
   * hay; a la derecha, la tabla elegida. Las listas de códigos, las ubicaciones y los almacenes se cambian aquí mismo;
   * el resto se consulta aquí y cada fila abre su ficha, donde se cambia el mismo dato.
   *
   * Las ubicaciones y los almacenes son de cada organización; las listas, comunes a toda la instalación, solo las
   * cambia la organización central (el servidor lo comprueba igualmente). Los datos los manda el servidor según los
   * permisos de cada persona.
   */
  const sesion = leerSesion();
  const centrales = $derived(sesion.puede('catalogos.gestionar'));
  const propias = $derived(sesion.puede('maestros.gestionar'));
  const esPropia = (t: string) => t === 'ubicaciones' || t === 'almacenes';
  const seVenMarcas = $derived(sesion.puede('activos.ver') || sesion.puede('almacen.ver'));
  const seVe = (t: Tabla, grupo: string) =>
    t === 'marcas'
      ? seVenMarcas
      : esPropia(t)
        ? propias
        : grupo !== GRUPO_CODIFICACION || sesion.puede('taxonomia.ver');
  const listas = $derived(
    INDICE.map((g) => ({ ...g, tablas: g.tablas.filter((t) => seVe(t.clave, g.grupo)) })).filter(
      (g) => g.tablas.length > 0,
    ),
  );
  let datos = $state.raw<Respuesta<'/api/datos'>>([]);
  const leerDatos = api('GET', '/api/datos').then((d) => (datos = d));

  const visibles = $derived(listas.flatMap((g) => g.tablas.map((t) => t.clave)));
  const pedida = $derived(page.url.searchParams.get('tabla') ?? visibles[0] ?? 'ubicaciones');
  const lista = $derived(visibles.find((t) => t === pedida));
  const irA = (t: string) => `${resolve('/maestros')}?tabla=${t}`;

  let version = $state(0);
  const cuentas = $derived.by(() => {
    void version;
    const simples = visibles.filter((t): t is TablaSimple => !esPropia(t) && t !== 'marcas');
    return Promise.all([
      ...(propias
        ? [
            api('GET', '/api/ubicaciones').then((l) => ['ubicaciones', l.filter((u) => u.activo).length] as const),
            api('GET', '/api/almacen/almacenes').then((l) => ['almacenes', l.filter((a) => a.activo).length] as const),
          ]
        : []),
      ...(seVenMarcas
        ? [api('GET', '/api/marcas').then((d) => ['marcas', d.marcas.filter((m) => m.activo).length] as const)]
        : []),
      ...simples.map((t) =>
        api('GET', '/api/maestros/{lista}', { params: { lista: t } }).then(
          (d) => [t, d.filas.filter((f) => f.activo).length] as const,
        ),
      ),
    ]).then((l) => Object.fromEntries(l) as Record<string, number>);
  });

  let buscar = $state('');
  const indiceListas = $derived(filtrarIndice(listas, buscar));
  const indiceDatos = $derived(filtrarIndice(datos, buscar));
  const e = $derived(entrada(pedida));
</script>

<CabeceraMaestros actual="tablas" />

<div class="maestros">
  <nav class="indice" aria-label="Tablas maestras" data-sveltekit-replacestate>
    <input type="search" placeholder="Buscar una tabla" aria-label="Buscar una tabla" bind:value={buscar} />
    {#if indiceDatos.length}
      <p class="separador">Todos los datos del programa</p>
      {#each indiceDatos as g (g.grupo)}
        <details open={Boolean(buscar.trim()) || g.tablas.some((t) => t.clave === pedida)}>
          <summary>
            <Icono nombre={iconoGrupo(g.grupo)} tamano={16} />
            <span class="nombre">{g.grupo}</span>
            <span class="flecha"><Icono nombre="chevron-right" tamano={14} /></span>
          </summary>
          <ul>
            {#each g.tablas as t (t.clave)}
              <li>
                <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- la dirección sale de resolve() -->
                <a href={irA(t.clave)} aria-current={t.clave === pedida ? 'page' : undefined}>
                  <span class="nombre">{t.nombre}</span>
                  <span class="n">{numero(t.total)}</span>
                </a>
              </li>
            {/each}
          </ul>
        </details>
      {/each}
    {/if}
    {#if indiceListas.length}<p class="separador">Listas para elegir</p>{/if}
    {#each indiceListas as g (g.grupo)}
      <h2>{g.grupo}</h2>
      <ul>
        {#each g.tablas as t (t.clave)}
          <li>
            <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- la dirección sale de resolve() -->
            <a href={irA(t.clave)} aria-current={t.clave === pedida ? 'page' : undefined}>
              <Icono nombre={t.icono} tamano={16} />
              <span class="nombre">{t.nombre}</span>
              <Cargando promesa={cuentas} callado>
                {#snippet children(c)}<span class="n">{c[t.clave]}</span>{/snippet}
              </Cargando>
            </a>
          </li>
        {/each}
      </ul>
    {/each}
    {#if buscar.trim() && !indiceListas.length && !indiceDatos.length}
      <p class="muted">Ninguna tabla se llama así.</p>
    {/if}
    {#await leerDatos catch err}<p class="error" role="alert">{mensajeDeError(err)}</p>{/await}
  </nav>

  <section class="contenido" aria-label={e?.nombre ?? 'Datos'}>
    {#if lista === 'ubicaciones' && e}
      <h2 class="titulo">{e.nombre}</h2>
      <p class="muted uso">{e.uso} Escribe cada sitio una sola vez: no se pueden repetir nombres en el mismo sitio.</p>
      <Ubicaciones alCambiar={() => version++} />
    {:else if lista === 'almacenes' && e}
      <h2 class="titulo">{e.nombre}</h2>
      <p class="muted uso">{e.uso}</p>
      <Almacenes />
    {:else if lista === 'marcas' && e}
      <h2 class="titulo">{e.nombre}</h2>
      <p class="muted uso">{e.uso}</p>
      <Marcas alCambiar={() => version++} />
    {:else if lista && e}
      {#key lista}
        {#if !centrales}
          <p class="muted">
            Esta tabla es común a toda la instalación: la cambia la organización central. Quien administra una
            organización puede proponer códigos o añadir los propios de ella.
          </p>
        {/if}
        <TablaMaestra lista={lista as TablaSimple} editable={centrales} uso={e.uso} alCambiar={() => version++} />
      {/key}
    {:else}
      {#key pedida}
        <TablaDatos tabla={pedida} />
      {/key}
    {/if}
  </section>
</div>

<style>
  .maestros {
    display: grid;
    grid-template-columns: 270px minmax(0, 1fr);
    gap: 28px;
    align-items: start;
  }
  .indice h2 {
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--muted);
    margin: 14px 0 4px;
  }
  .indice h2:first-child {
    margin-top: 0;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 0;
  }
  .indice input {
    width: 100%;
    margin-bottom: 12px;
  }
  li a,
  summary {
    display: flex;
    align-items: center;
    gap: 10px;
    color: var(--text);
    padding: 7px 10px;
    border-radius: 7px;
    cursor: pointer;
    text-decoration: none;
    font-weight: 400;
  }
  li a:hover,
  summary:hover {
    background: var(--panel-2);
  }
  li a[aria-current='page'] {
    background: color-mix(in srgb, var(--accent) 12%, transparent);
    color: var(--link);
    font-weight: 600;
  }
  summary {
    list-style: none;
  }
  summary::-webkit-details-marker {
    display: none;
  }
  .flecha {
    display: inline-flex;
    color: var(--muted);
  }
  details[open] .flecha {
    transform: rotate(90deg);
  }
  details ul {
    margin: 0 0 6px 18px;
    padding-left: 6px;
    border-left: 1px solid var(--border);
  }
  .separador {
    margin: 0 0 6px;
    font-size: 13.5px;
    font-weight: 600;
  }
  .nombre {
    flex: 1;
  }
  .n {
    color: var(--muted);
    font-size: 13px;
    font-weight: 450;
  }
  .separador:not(:first-of-type) {
    margin-top: 16px;
    padding-top: 14px;
    border-top: 1px solid var(--border);
  }
  .titulo {
    margin: 0;
    font-size: 18px;
  }
  .uso {
    margin: 4px 0 12px;
    font-size: 13.5px;
  }
  @media (max-width: 900px) {
    .maestros {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
