<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import Almacenes from '#lib/features/maestros/Almacenes.svelte';
  import CabeceraMaestros from '#lib/features/maestros/CabeceraMaestros.svelte';
  import { entrada, INDICE, type Tabla, type TablaSimple } from '#lib/features/maestros/indice.ts';
  import TablaMaestra from '#lib/features/maestros/TablaMaestra.svelte';
  import Ubicaciones from '#lib/features/maestros/Ubicaciones.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';

  /**
   * Tablas maestras: los datos de referencia que usan los desplegables del resto del programa. A la izquierda, el
   * índice por grupos con cuántos hay en uso; a la derecha, la tabla elegida. Los proveedores, la codificación de
   * averías y las personas tienen su propia pantalla.
   *
   * Las ubicaciones y los almacenes son de cada organización; el resto, común a toda la instalación, solo lo cambia
   * la organización central (el servidor lo comprueba igualmente). Quien solo cuida las tablas comunes no ve las
   * propias de cada organización.
   */
  const sesion = leerSesion();
  const centrales = $derived(sesion.puede('catalogos.gestionar'));
  const propias = $derived(sesion.puede('maestros.gestionar'));
  const esPropia = (t: Tabla) => t === 'ubicaciones' || t === 'almacenes';
  const indice = $derived(
    INDICE.map((g) => ({ ...g, tablas: g.tablas.filter((t) => propias || !esPropia(t.clave)) })).filter(
      (g) => g.tablas.length > 0,
    ),
  );
  const visibles = $derived(indice.flatMap((g) => g.tablas.map((t) => t.clave)));
  const tabla = $derived.by((): Tabla => {
    const t = page.url.searchParams.get('tabla') as Tabla | null;
    return t && visibles.includes(t) ? t : (visibles[0] ?? 'ubicaciones');
  });
  const elegir = (t: Tabla) =>
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- la dirección sale de resolve()
    goto(`${resolve('/maestros')}?tabla=${t}`, { replaceState: true });

  let version = $state(0);
  const cuentas = $derived.by(() => {
    void version;
    const simples = visibles.filter((t): t is TablaSimple => !esPropia(t));
    return Promise.all([
      ...(propias
        ? [
            api('GET', '/api/ubicaciones').then((l) => ['ubicaciones', l.filter((u) => u.activo).length] as const),
            api('GET', '/api/almacen/almacenes').then((l) => ['almacenes', l.filter((a) => a.activo).length] as const),
          ]
        : []),
      ...simples.map((t) =>
        api('GET', '/api/maestros/{lista}', { params: { lista: t } }).then(
          (d) => [t, d.filas.filter((f) => f.activo).length] as const,
        ),
      ),
    ]).then((l) => Object.fromEntries(l) as Record<Tabla, number>);
  });
  const e = $derived(entrada(tabla));
</script>

<CabeceraMaestros actual="tablas" />

<div class="maestros">
  <nav class="indice" aria-label="Tablas maestras">
    {#each indice as g (g.grupo)}
      <h2>{g.grupo}</h2>
      <ul>
        {#each g.tablas as t (t.clave)}
          <li>
            <button type="button" aria-current={t.clave === tabla ? 'page' : undefined} onclick={() => elegir(t.clave)}>
              <Icono nombre={t.icono} tamano={16} />
              <span class="nombre">{t.nombre}</span>
              <Cargando promesa={cuentas} callado>
                {#snippet children(c)}<span class="n">{c[t.clave]}</span>{/snippet}
              </Cargando>
            </button>
          </li>
        {/each}
      </ul>
    {/each}
    <div class="propias">
      <p class="muted">Tienen su propia pantalla:</p>
      <a href={resolve('/proveedores')}><Icono nombre="externos" tamano={15} />Proveedores</a>
      <a href={resolve('/taxonomia')}><Icono nombre="tag" tamano={15} />Codificación de averías</a>
      <a href={resolve('/usuarios')}><Icono nombre="users" tamano={15} />Personas</a>
    </div>
  </nav>

  <section class="contenido" aria-label={e.nombre}>
    {#if tabla === 'ubicaciones'}
      <h2 class="titulo">{e.nombre}</h2>
      <p class="muted uso">{e.uso} Escribe cada sitio una sola vez: no se pueden repetir nombres en el mismo sitio.</p>
      <Ubicaciones alCambiar={() => version++} />
    {:else if tabla === 'almacenes'}
      <h2 class="titulo">{e.nombre}</h2>
      <p class="muted uso">{e.uso}</p>
      <Almacenes />
    {:else}
      {#key tabla}
        {#if !centrales}
          <p class="muted">Esta tabla es común a toda la instalación: solo se cambia desde la organización central.</p>
        {/if}
        <TablaMaestra lista={tabla} editable={centrales} uso={e.uso} alCambiar={() => version++} />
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
  li button {
    font: inherit;
    width: 100%;
    display: flex;
    align-items: center;
    gap: 10px;
    border: 0;
    background: transparent;
    color: var(--text);
    padding: 7px 10px;
    border-radius: 7px;
    cursor: pointer;
    text-align: left;
  }
  li button:hover {
    background: var(--panel-2);
  }
  li button[aria-current='page'] {
    background: color-mix(in srgb, var(--accent) 12%, transparent);
    color: var(--accent);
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
  .propias {
    margin-top: 16px;
    padding-top: 12px;
    border-top: 1px solid var(--border);
    display: grid;
    gap: 8px;
  }
  .propias p {
    margin: 0;
    font-size: 13.5px;
  }
  .propias a {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 14px;
    font-weight: 450;
    text-decoration: none;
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
      grid-template-columns: 1fr;
    }
  }
</style>
