<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import TablaMaestra from '#lib/features/maestros/TablaMaestra.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Maestro de codificación de averías: la taxonomía de fallos (ampliación de la ISO 14224:2016) en árbol
   * clase de equipo → subunidad → elemento mantenible, y las listas de modos, mecanismos, causas y métodos de
   * detección. Todos la consultan; el administrador la cambia. Lo que ya clasifica averías no se borra: se da de baja.
   */
  const sesion = leerSesion();
  const edita = sesion.puede('catalogos.gestionar');
  let version = $state(0);
  const taxonomia = $derived.by(() => {
    void version;
    return api('GET', '/api/taxonomia');
  });
  let pestana = $state<'arbol' | 'modos' | 'mecanismos' | 'causas' | 'deteccion'>('arbol');
  let verBajas = $state(false);

  type Nivel = 'clases' | 'subunidades' | 'elementos';
  /** Qué se está editando o añadiendo: el nivel, el id (0 si es nuevo) y el padre si es nuevo. */
  let edicion = $state<{ nivel: Nivel; id: number; padre: number } | null>(null);
  let codigo = $state('');
  let nombre = $state('');
  let mecanismo = $state('');

  function empezar(nivel: Nivel, id: number, padre: number, c = '', n = '', m = '') {
    edicion = { nivel, id, padre };
    codigo = c;
    nombre = n;
    mecanismo = m;
  }

  async function guardar(activo = true) {
    if (!edicion) return;
    const { nivel, id, padre } = edicion;
    const base = { codigo: codigo.trim(), nombre: nombre.trim() };
    const extra = nivel === 'elementos' ? { mecanismo_esperado: mecanismo || null } : {};
    try {
      if (id) {
        const body = { ...base, ...extra, activo };
        if (nivel === 'clases') await api('PUT', '/api/taxonomia/clases/{id}', { params: { id }, body });
        if (nivel === 'subunidades') await api('PUT', '/api/taxonomia/subunidades/{id}', { params: { id }, body });
        if (nivel === 'elementos') await api('PUT', '/api/taxonomia/elementos/{id}', { params: { id }, body });
      } else {
        if (nivel === 'clases') await api('POST', '/api/taxonomia/clases', { body: base });
        if (nivel === 'subunidades')
          await api('POST', '/api/taxonomia/subunidades', { body: { ...base, clase_id: padre } });
        if (nivel === 'elementos')
          await api('POST', '/api/taxonomia/elementos', { body: { ...base, ...extra, subunidad_id: padre } });
      }
      avisos.ok('Guardado');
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
      if (nivel === 'clases') await api('DELETE', '/api/taxonomia/clases/{id}', { params: { id } });
      if (nivel === 'subunidades') await api('DELETE', '/api/taxonomia/subunidades/{id}', { params: { id } });
      if (nivel === 'elementos') await api('DELETE', '/api/taxonomia/elementos/{id}', { params: { id } });
      avisos.ok('Borrado');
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
    <label class="campo"><span>Código</span><input required maxlength="10" bind:value={codigo} /></label>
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

<h1>Codificación de averías</h1>
<p class="muted">
  Taxonomía de fallos: ampliación de la ISO 14224:2016 para equipos de taller. Cada avería se clasifica con el elemento
  que falló, el modo (cómo se notó), el mecanismo (qué le pasó a la pieza), la causa y cómo se detectó.
  {#if edita}Lo que ya clasifica averías no se puede borrar: se da de baja y deja de salir al cerrar órdenes.{/if}
</p>

<div class="pestanas" role="group" aria-label="Parte de la codificación">
  <button type="button" aria-pressed={pestana === 'arbol'} onclick={() => (pestana = 'arbol')}>
    Equipos y elementos
  </button>
  <button type="button" aria-pressed={pestana === 'modos'} onclick={() => (pestana = 'modos')}>Modos</button>
  <button type="button" aria-pressed={pestana === 'mecanismos'} onclick={() => (pestana = 'mecanismos')}>
    Mecanismos
  </button>
  <button type="button" aria-pressed={pestana === 'causas'} onclick={() => (pestana = 'causas')}>Causas</button>
  <button type="button" aria-pressed={pestana === 'deteccion'} onclick={() => (pestana = 'deteccion')}>
    Detección
  </button>
</div>

{#if pestana === 'arbol'}
  <Cargando promesa={taxonomia}>
    {#snippet children(t)}
      {@const ver = <T extends { activo: 0 | 1 }>(xs: T[]) => xs.filter((x) => verBajas || x.activo)}
      <label class="fila muted"><input type="checkbox" bind:checked={verBajas} /> Ver también lo dado de baja</label>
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
                  {#if e.mecanismo_esperado}<span class="muted">· mecanismo esperado {e.mecanismo_esperado}</span>{/if}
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
    {/snippet}
  </Cargando>
{:else}
  {#key pestana}<TablaMaestra lista={pestana} editable={edita} titulo={false} />{/key}
{/if}

<style>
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
