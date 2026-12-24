<script lang="ts">
  import { page } from '$app/state';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import TablaMaestra from '#lib/features/maestros/TablaMaestra.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import CampoCodigo from '#lib/ui/CampoCodigo.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import Grupo from '#lib/ui/Grupo.svelte';
  import Interruptor from '#lib/ui/Interruptor.svelte';
  import { Plegados, Recordado } from '#lib/ui/recordar.svelte.ts';
  import SelectorVista from '#lib/ui/SelectorVista.svelte';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Maestro de codificación de averías: la taxonomía de fallos (ampliación de la ISO 14224:2016) en árbol
   * clase de equipo → subunidad → elemento mantenible, y las listas de modos, mecanismos, causas y métodos de
   * detección. Todos la consultan; el administrador la cambia. Lo que ya clasifica averías no se borra: se da de baja.
   * Los elementos se ven en lista (por clase de equipo, con su mecanismo esperado y las averías de los últimos 12
   * meses) o en árbol.
   */
  const sesion = leerSesion();
  const edita = sesion.puede('catalogos.gestionar');
  let version = $state(0);
  const taxonomia = $derived.by(() => {
    void version;
    return api('GET', '/api/taxonomia');
  });
  const PARTES = [
    { valor: 'arbol', nombre: 'Equipos y elementos', icono: 'boxes' },
    { valor: 'modos', nombre: 'Modos', icono: 'activity' },
    { valor: 'mecanismos', nombre: 'Mecanismos', icono: 'settings-2' },
    { valor: 'causas', nombre: 'Causas', icono: 'search' },
    { valor: 'deteccion', nombre: 'Detección', icono: 'eye' },
  ] as const;
  // Con ?parte=causas se entra directo a esa lista (el acceso desde los desplegables del parte de cierre).
  const parte = page.url.searchParams.get('parte');
  let pestana = $state<(typeof PARTES)[number]['valor']>(PARTES.find((p) => p.valor === parte)?.valor ?? 'arbol');
  let verBajas = $state(false);
  const VISTAS = [
    { valor: 'lista', nombre: 'Lista', icono: 'list' },
    { valor: 'arbol', nombre: 'Árbol', icono: 'list-tree' },
  ] as const;
  const vista = new Recordado<'lista' | 'arbol'>('taxonomia.vista', 'lista', ['lista', 'arbol']);
  const plegados = new Plegados('taxonomia');
  let buscar = $state('');
  // Averías de los últimos 12 meses por elemento, para ver de un vistazo qué falla más.
  const hace12 = new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10);
  const porElemento = api('GET', '/api/averias', { query: { desde: hace12 } })
    .then((r) => {
      const n: Record<number, number> = {};
      for (const f of r.filas) if (f.elemento_id) n[f.elemento_id] = (n[f.elemento_id] ?? 0) + 1;
      return n;
    })
    .catch(() => ({}) as Record<number, number>);
  let padreNuevo = $state(0);
  const TONOS = ['aviso', 'violeta', '', 'alerta', 'bien', 'gris'];

  type Nivel = 'clases' | 'subunidades' | 'elementos';
  /** Qué se está editando o añadiendo: el nivel, el id (0 si es nuevo) y el padre si es nuevo. */
  let edicion = $state<{ nivel: Nivel; id: number; padre: number } | null>(null);
  let codigo = $state('');
  let nombre = $state('');
  let mecanismo = $state('');

  // Los códigos no se repiten entre hermanos: las clases entre sí, y las partes de una misma clase o subunidad.
  let clases = $state.raw<Respuesta<'/api/taxonomia'>['clases']>([]);
  $effect(() => void taxonomia.then((t) => (clases = t.clases)).catch(() => undefined));
  const hermanos = $derived.by(() => {
    if (!edicion) return [];
    const { nivel, id, padre } = edicion;
    if (nivel === 'clases') return clases;
    if (nivel === 'subunidades')
      return clases.find((c) => c.id === padre || c.subunidades.some((s) => s.id === id))?.subunidades ?? [];
    const subs = clases.flatMap((c) => c.subunidades);
    const de = id
      ? subs.find((s) => s.elementos.some((e) => e.id === id))
      : subs.find((s) => s.id === (padre || padreNuevo));
    return de?.elementos ?? [];
  });
  const propio = $derived((edicion?.id && hermanos.find((h) => h.id === edicion?.id)?.codigo) || '');

  function empezar(nivel: Nivel, id: number, padre: number, c = '', n = '', m = '') {
    edicion = { nivel, id, padre };
    codigo = c;
    nombre = n;
    mecanismo = m;
  }

  interface Datos {
    codigo: string;
    nombre: string;
    mecanismo_esperado: string | null;
    activo: boolean;
  }
  /** Cómo está ahora una clase, una subunidad o un elemento, y de cuál cuelga: para poder deshacer. */
  async function comoEsta(nivel: Nivel, id: number): Promise<{ padre: number; datos: Datos } | null> {
    const { clases } = await taxonomia;
    const subs = clases.flatMap((c) => c.subunidades.map((s) => ({ ...s, padre: c.id })));
    const x =
      nivel === 'clases'
        ? clases.map((c) => ({ ...c, padre: 0, mecanismo_esperado: null })).find((c) => c.id === id)
        : nivel === 'subunidades'
          ? subs.map((s) => ({ ...s, mecanismo_esperado: null })).find((s) => s.id === id)
          : subs.flatMap((s) => s.elementos.map((e) => ({ ...e, padre: s.id }))).find((e) => e.id === id);
    if (!x) return null;
    const { codigo, nombre, mecanismo_esperado, activo } = x;
    return { padre: x.padre, datos: { codigo, nombre, mecanismo_esperado, activo: Boolean(activo) } };
  }

  async function cambiar(nivel: Nivel, id: number, { codigo, nombre, activo, mecanismo_esperado }: Datos) {
    const body = { codigo, nombre, activo };
    const params = { id };
    if (nivel === 'clases') await api('PUT', '/api/taxonomia/clases/{id}', { params, body });
    if (nivel === 'subunidades') await api('PUT', '/api/taxonomia/subunidades/{id}', { params, body });
    if (nivel === 'elementos')
      await api('PUT', '/api/taxonomia/elementos/{id}', { params, body: { ...body, mecanismo_esperado } });
  }

  async function crear(nivel: Nivel, padre: number, { codigo, nombre, mecanismo_esperado }: Datos): Promise<number> {
    const body = { codigo, nombre };
    if (nivel === 'clases') return (await api('POST', '/api/taxonomia/clases', { body })).id;
    if (nivel === 'subunidades')
      return (await api('POST', '/api/taxonomia/subunidades', { body: { ...body, clase_id: padre } })).id;
    return (
      await api('POST', '/api/taxonomia/elementos', { body: { ...body, mecanismo_esperado, subunidad_id: padre } })
    ).id;
  }

  async function quitar(nivel: Nivel, id: number) {
    const params = { id };
    if (nivel === 'clases') await api('DELETE', '/api/taxonomia/clases/{id}', { params });
    if (nivel === 'subunidades') await api('DELETE', '/api/taxonomia/subunidades/{id}', { params });
    if (nivel === 'elementos') await api('DELETE', '/api/taxonomia/elementos/{id}', { params });
  }
  const recargar = () => version++;

  async function guardar(activo = true) {
    if (!edicion) return;
    const { nivel, id, padre } = edicion;
    const datos = { codigo: codigo.trim(), nombre: nombre.trim(), mecanismo_esperado: mecanismo || null, activo };
    try {
      if (id) {
        const antes = await comoEsta(nivel, id);
        await cambiar(nivel, id, datos);
        const texto = activo ? 'Guardado' : 'Dado de baja';
        if (antes) avisos.hecho(texto, () => cambiar(nivel, id, antes.datos), recargar);
        else avisos.ok(texto);
      } else {
        const nuevo = await crear(nivel, padre, datos);
        avisos.hecho('Añadido', () => quitar(nivel, nuevo), recargar);
      }
      edicion = null;
      version++;
    } catch (e) {
      avisos.error(e instanceof Error ? e.message : 'No se ha podido guardar');
    }
  }

  async function baja(nivel: Nivel, x: { id: number; codigo: string; nombre: string; activo: 0 | 1 }, m = '') {
    empezar(nivel, x.id, 0, x.codigo, x.nombre, m);
    await guardar(!x.activo);
  }

  async function borrar(nivel: Nivel, id: number) {
    try {
      const antes = await comoEsta(nivel, id);
      await quitar(nivel, id);
      if (antes)
        avisos.hecho(
          'Borrado',
          async () => {
            const nuevo = await crear(nivel, antes.padre, antes.datos);
            if (!antes.datos.activo) await cambiar(nivel, nuevo, antes.datos);
          },
          recargar,
        );
      else avisos.ok('Borrado');
      version++;
    } catch (e) {
      avisos.error(e instanceof Error ? e.message : 'No se ha podido borrar');
    }
  }
</script>

{#snippet editor(conMecanismo: boolean, mecanismos: { codigo: string; nombre: string }[])}
  <form
    class="fila editor"
    onsubmit={(e) => {
      e.preventDefault();
      void guardar();
    }}
  >
    <CampoCodigo max={10} existentes={hermanos} {propio} bind:valor={codigo} />
    <label class="campo ancho"><span>Nombre</span><input required maxlength="120" bind:value={nombre} /></label>
    {#if conMecanismo}
      <label class="campo">
        <span>Mecanismo esperado</span>
        <select bind:value={mecanismo}>
          <option value="">Ninguno</option>
          {#each mecanismos as m (m.codigo)}<option value={m.codigo}>{m.codigo} · {m.nombre}</option>{/each}
        </select>
      </label>
    {/if}
    <button class="btn primario">Guardar</button>
    <button class="btn sutil" type="button" onclick={() => (edicion = null)}>Cancelar</button>
  </form>
{/snippet}

{#snippet botones(nivel: Nivel, x: { id: number; codigo: string; nombre: string; activo: 0 | 1 }, m = '')}
  {#if edita}
    <span class="botones">
      <button class="btn" type="button" onclick={() => empezar(nivel, x.id, 0, x.codigo, x.nombre, m)}>Cambiar</button>
      <button class="btn sutil" type="button" onclick={() => baja(nivel, x, m)}>
        {x.activo ? 'Dar de baja' : 'Recuperar'}
      </button>
      <button class="btn sutil" type="button" onclick={() => borrar(nivel, x.id)}>Borrar</button>
    </span>
  {/if}
{/snippet}

<div class="cabecera">
  <h1>Codificación de averías</h1>
  {#if pestana === 'arbol'}
    <SelectorVista opciones={VISTAS} valor={vista.valor} cambiar={(v) => vista.poner(v)} />
  {/if}
  <div class="herramientas">
    {#if pestana === 'arbol'}
      <input type="search" placeholder="Buscar código o elemento" aria-label="Buscar" bind:value={buscar} />
      <Interruptor bind:marcado={verBajas} texto="Ver de baja" borde />
      {#if edita}
        <button class="btn primario" type="button" onclick={() => empezar('elementos', 0, 0)}>
          <Icono nombre="plus" tamano={15} />Nuevo elemento
        </button>
      {/if}
    {/if}
  </div>
</div>

<div class="partes">
  <SelectorVista opciones={PARTES} valor={pestana} cambiar={(v) => (pestana = v)} etiqueta="Parte de la codificación" />
  <span class="muted">Según la ISO 14224:2016, ampliada para el taller.</span>
</div>
{#if pestana === 'arbol'}
  <Cargando promesa={taxonomia}>
    {#snippet children(t)}
      {@const ver = <T extends { activo: 0 | 1 }>(xs: T[]) => xs.filter((x) => verBajas || x.activo)}
      {@const q = buscar.trim().toLowerCase()}
      {@const casa = (e: { codigo: string; nombre: string }) =>
        !q || `${e.codigo} ${e.nombre}`.toLowerCase().includes(q)}
      {@const nombreMec = Object.fromEntries(
        t.mecanismos.map((m, i) => [m.codigo, { nombre: m.nombre, tono: TONOS[i % TONOS.length] }]),
      )}
      {#if edicion?.nivel === 'elementos' && edicion.id === 0 && edicion.padre === 0}
        <form
          class="fila editor"
          onsubmit={(e) => {
            e.preventDefault();
            if (edicion) edicion.padre = padreNuevo;
            void guardar();
          }}
        >
          <label class="campo">
            <span>Subunidad</span>
            <select required bind:value={padreNuevo}>
              <option value={0} disabled>Elige…</option>
              {#each t.clases.filter((c) => c.activo) as c (c.id)}
                <optgroup label={c.nombre}>
                  {#each c.subunidades.filter((x) => x.activo) as su (su.id)}<option value={su.id}>
                      {su.nombre}
                    </option>{/each}
                </optgroup>
              {/each}
            </select>
          </label>
          <CampoCodigo max={10} existentes={hermanos} {propio} bind:valor={codigo} />
          <label class="campo ancho"><span>Nombre</span><input required maxlength="120" bind:value={nombre} /></label>
          <label class="campo">
            <span>Mecanismo esperado</span>
            <select bind:value={mecanismo}>
              <option value="">Ninguno</option>
              {#each t.mecanismos as m (m.codigo)}<option value={m.codigo}>{m.codigo} · {m.nombre}</option>{/each}
            </select>
          </label>
          <button class="btn primario">Guardar</button>
          <button class="btn sutil" type="button" onclick={() => (edicion = null)}>Cancelar</button>
        </form>
      {/if}
      {#if vista.valor === 'lista'}
        {#await porElemento then averias}
          {@const maximo = Math.max(1, ...Object.values(averias))}
          {#each ver(t.clases) as c (c.id)}
            {@const filas = ver(c.subunidades).flatMap((su) =>
              ver(su.elementos)
                .filter(casa)
                .map((e) => ({ e, su })),
            )}
            {#if filas.length}
              <Grupo
                nombre={c.nombre}
                n={filas.length}
                plegado={plegados.plegado(String(c.id))}
                alternar={() => plegados.alternar(String(c.id))}
              >
                {#snippet cabeza()}
                  <span class="clase-nombre">{c.nombre} <span class="codigo">{c.codigo}</span></span>
                {/snippet}
                <div class="tabla-ancha">
                  <table class="fija">
                    <colgroup>
                      <col /><col style:width="20%" /><col style:width="200px" /><col
                        style:width="190px"
                      />{#if edita}<col style:width="210px" />{/if}
                    </colgroup>
                    <thead>
                      <tr>
                        <th>Elemento</th><th>Subunidad</th><th>Mecanismo esperado</th><th>Averías en 12 meses</th><th
                        ></th>
                      </tr>
                    </thead>
                    <tbody>
                      {#each filas as { e, su } (e.id)}
                        {@const n = averias[e.id] ?? 0}
                        {@const m = e.mecanismo_esperado ? nombreMec[e.mecanismo_esperado] : null}
                        <tr class:baja={!e.activo}>
                          <td>
                            <b class="elemento">{e.nombre}</b> <span class="codigo">{e.codigo}</span>
                            {#if !e.activo}<span class="chapa gris">De baja</span>{/if}
                          </td>
                          <td class="muted">{su.nombre}</td>
                          <td>
                            {#if m}<span class="chapa {m.tono}">{m.nombre}</span>{:else}<span class="muted">
                                —
                              </span>{/if}
                          </td>
                          <td>
                            <span class="cuenta">
                              {#if n}<span class="barra" style:width="{(n / maximo) * 120}px"></span>{/if}{n}
                            </span>
                          </td>
                          {#if edita}<td class="acciones">
                              {@render botones('elementos', e, e.mecanismo_esperado ?? '')}
                            </td>{/if}
                        </tr>
                        {#if edicion?.nivel === 'elementos' && edicion.id === e.id}
                          <tr><td colspan="5">{@render editor(true, t.mecanismos)}</td></tr>
                        {/if}
                      {/each}
                    </tbody>
                  </table>
                </div>
              </Grupo>
            {/if}
          {:else}
            <p class="muted">No hay clases de equipo todavía.</p>
          {/each}
        {/await}
      {:else}
        {#each ver(t.clases) as c (c.id)}
          <details class="clase" class:inactiva={!c.activo} open={t.clases.length <= 4}>
            <summary>
              <strong>{c.codigo}</strong> · {c.nombre}{#if !c.activo}<span class="muted"> · de baja</span>{/if}
              {@render botones('clases', c)}
            </summary>
            {#if edicion?.nivel === 'clases' && edicion.id === c.id}{@render editor(false, [])}{/if}
            {#each ver(c.subunidades) as s (s.id)}
              <h3 class:inactiva={!s.activo}>
                {s.codigo} · {s.nombre}{#if !s.activo}<span class="muted"> · de baja</span>{/if}
                {@render botones('subunidades', s)}
              </h3>
              {#if edicion?.nivel === 'subunidades' && edicion.id === s.id}{@render editor(false, [])}{/if}
              <ul>
                {#each ver(s.elementos) as e (e.id)}
                  <li class:inactiva={!e.activo}>
                    <span class="muted">{e.codigo}</span>
                    {e.nombre}
                    {#if e.mecanismo_esperado}<span class="muted">
                        · mecanismo esperado {e.mecanismo_esperado}
                      </span>{/if}
                    {#if !e.activo}<span class="muted"> · de baja</span>{/if}
                    {@render botones('elementos', e, e.mecanismo_esperado ?? '')}
                    {#if edicion?.nivel === 'elementos' && edicion.id === e.id}{@render editor(true, t.mecanismos)}{/if}
                  </li>
                {/each}
              </ul>
              {#if edita}
                {#if edicion?.nivel === 'elementos' && edicion.id === 0 && edicion.padre === s.id}
                  {@render editor(true, t.mecanismos)}
                {:else}
                  <button class="btn nuevo" type="button" onclick={() => empezar('elementos', 0, s.id)}>
                    Añadir elemento a {s.nombre}
                  </button>
                {/if}
              {/if}
            {/each}
            {#if edita}
              {#if edicion?.nivel === 'subunidades' && edicion.id === 0 && edicion.padre === c.id}
                {@render editor(false, [])}
              {:else}
                <p>
                  <button class="btn" type="button" onclick={() => empezar('subunidades', 0, c.id)}>
                    Añadir subunidad a {c.nombre}
                  </button>
                </p>
              {/if}
            {/if}
          </details>
        {/each}
        {#if edita}
          {#if edicion?.nivel === 'clases' && edicion.id === 0}
            {@render editor(false, [])}
          {:else}
            <p>
              <button class="btn" type="button" onclick={() => empezar('clases', 0, 0)}>Añadir clase de equipo</button>
            </p>
          {/if}
        {/if}
      {/if}
    {/snippet}
  </Cargando>
{:else}
  {#key pestana}<TablaMaestra lista={pestana} editable={edita} titulo={false} />{/key}
{/if}

<style>
  .partes {
    display: flex;
    align-items: center;
    gap: 16px;
    flex-wrap: wrap;
    margin: 4px 0 16px;
  }
  .partes .muted {
    font-size: 13.5px;
  }
  .fija {
    table-layout: fixed;
  }
  .clase-nombre {
    font-weight: 600;
    font-size: 14.5px;
  }
  .fija td {
    white-space: normal;
  }
  .elemento {
    font-weight: 550;
  }
  .fija .chapa {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .baja td {
    color: var(--muted);
  }
  .cuenta {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 13.5px;
  }
  .barra {
    display: inline-block;
    height: 5px;
    border-radius: 3px;
    background: var(--accent);
    opacity: 0.75;
  }
  .acciones {
    text-align: right;
  }
  .acciones .botones {
    visibility: hidden;
  }
  tr:hover .acciones .botones,
  .acciones .botones:focus-within {
    visibility: visible;
  }
  .clase {
    margin: 12px 0 20px;
  }
  summary {
    cursor: pointer;
    font-size: 16px;
  }
  h3 {
    font-size: 15px;
    margin: 14px 0 4px;
  }
  ul {
    margin: 0 0 4px;
  }
  li {
    margin: 2px 0;
  }
  .botones {
    margin-left: 8px;
    font-size: 13px;
    font-weight: 400;
  }
  .botones .btn {
    padding: 0 4px;
  }
  .editor {
    align-items: end;
    margin: 8px 0 12px;
  }
  .ancho {
    flex: 1 1 220px;
  }
  .nuevo {
    font-size: 14px;
    margin-left: 24px;
  }
</style>
