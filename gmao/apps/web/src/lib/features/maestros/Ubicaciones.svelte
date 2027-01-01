<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import Interruptor from '#lib/ui/Interruptor.svelte';
  import { Plegados } from '#lib/ui/recordar.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { menuContextual } from '#lib/ui/clic-derecho.ts';
  import type { EntradaMenu } from '#lib/ui/menu.svelte.ts';
  import { copiar } from '#lib/ui/portapapeles.ts';
  import ClasesDeSitio from './ClasesDeSitio.svelte';
  import MoverUbicacion from './MoverUbicacion.svelte';
  import { filasArbol, ICONO_NIVEL, nombreNivel } from './indice.ts';

  type Ubicacion = Awaited<ReturnType<typeof cargar>>[number];
  const cargar = () => api('GET', '/api/ubicaciones');

  /**
   * Las ubicaciones en árbol (nave → zona → puesto), plegables, con las máquinas que hay en cada una contando las de
   * dentro. Se añade una dentro de otra con «+», se cambia en la misma fila y se da de baja con el interruptor. A la
   * derecha, la elegida y sus máquinas. Las máquinas las eligen de un desplegable, así que aquí se crean una sola vez.
   */
  let { alCambiar }: { alCambiar?: () => void } = $props();
  let version = $state(0);
  const ubicaciones = $derived.by(() => {
    void version;
    return cargar();
  });
  const maquinas = api('GET', '/api/activos').catch(() => []);
  const plegados = new Plegados('maestros.ubicaciones');
  let buscar = $state('');
  let verBajas = $state(false);
  let elegida = $state<number | null>(null);
  let editando = $state<number | null>(null);
  let nombre = $state('');
  let descripcion = $state('');
  let tipo = $state('');
  const pedirClases = () => api('GET', '/api/ubicaciones/clases').catch(() => []);
  let clases = $state.raw<Awaited<ReturnType<typeof pedirClases>>>([]);
  void pedirClases().then((l) => (clases = l));
  const clase = (codigo: string) => clases.find((k) => k.codigo === codigo)?.nombre;
  let verClases = $state(false);
  /** La que se va a mover o a juntar con otra. */
  let moviendo = $state(0);
  /** Dentro de cuál se está añadiendo una nueva (0, arriba del todo; null, ninguna). */
  let anadiendoEn = $state<number | null>(null);
  let nuevoNombre = $state('');
  const form = new EstadoForm();
  const cambiado = () => {
    version++;
    alCambiar?.();
  };

  async function guardar(u: Ubicacion, cambios: Partial<{ activo: boolean }> = {}) {
    const esta = editando === u.id;
    const antes = {
      nombre: u.nombre,
      padre_id: u.padre_id,
      descripcion: u.descripcion,
      tipo: u.tipo,
      activo: Boolean(u.activo),
    };
    try {
      await api('PUT', '/api/ubicaciones/{id}', {
        params: { id: u.id },
        body: {
          nombre: esta ? nombre.trim() : u.nombre,
          padre_id: u.padre_id,
          descripcion: esta ? descripcion : u.descripcion,
          tipo: esta ? tipo : u.tipo,
          activo: cambios.activo ?? Boolean(u.activo),
        },
      });
      avisos.hecho(
        cambios.activo === false ? 'Dada de baja' : 'Guardado',
        () => api('PUT', '/api/ubicaciones/{id}', { params: { id: u.id }, body: antes }),
        cambiado,
      );
      editando = null;
      cambiado();
    } catch (e) {
      avisos.error(e instanceof Error ? e.message : 'No se ha podido guardar');
    }
  }

  async function borrar(u: Ubicacion) {
    const antes = { nombre: u.nombre, padre_id: u.padre_id, descripcion: u.descripcion, tipo: u.tipo };
    const activo = Boolean(u.activo);
    try {
      await api('DELETE', '/api/ubicaciones/{id}', { params: { id: u.id } });
      avisos.hecho(
        'Borrada',
        async () => {
          const { id } = await api('POST', '/api/ubicaciones', { body: antes });
          if (!activo) await api('PUT', '/api/ubicaciones/{id}', { params: { id }, body: { ...antes, activo } });
        },
        cambiado,
      );
      if (elegida === u.id) elegida = null;
      cambiado();
    } catch (e) {
      avisos.error(e instanceof Error ? e.message : 'No se ha podido borrar');
    }
  }

  function anadir(e: SubmitEvent) {
    e.preventDefault();
    const padre = anadiendoEn;
    void form.run(async () => {
      const { id } = await api('POST', '/api/ubicaciones', {
        body: { nombre: nuevoNombre.trim(), padre_id: padre || null, tipo },
      });
      avisos.hecho('Ubicación añadida', () => api('DELETE', '/api/ubicaciones/{id}', { params: { id } }), cambiado);
      [nuevoNombre, tipo] = ['', ''];
      anadiendoEn = null;
      if (padre && plegados.plegado(String(padre))) plegados.alternar(String(padre));
      cambiado();
    });
  }

  const nueva = (en: number) => {
    [anadiendoEn, editando, tipo] = [en, null, ''];
  };
  const empezar = (u: Ubicacion) => {
    [editando, anadiendoEn] = [u.id, null];
    nombre = u.nombre;
    descripcion = u.descripcion;
    tipo = u.tipo;
  };
  const mover = (u: Ubicacion) => {
    [moviendo, editando, anadiendoEn] = [u.id, null, null];
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const datos = $derived(Promise.all([ubicaciones, maquinas]));

  /** El clic derecho de una ubicación: lo mismo que los botones de la fila, más ver sus máquinas y copiar la ruta. */
  const menuUbicacion = (u: Ubicacion, hijos: boolean, plegada: boolean, borrable: boolean): EntradaMenu[] => [
    { titulo: u.nombre },
    { texto: 'Ver sus máquinas', icono: 'activos', hacer: () => (elegida = u.id) },
    hijos && {
      texto: plegada ? 'Desplegar' : 'Plegar',
      icono: plegada ? 'chevron-down' : 'chevron-right',
      hacer: () => plegados.alternar(String(u.id)),
    },
    'raya',
    { texto: 'Añadir dentro', icono: 'plus', hacer: () => nueva(u.id) },
    { texto: 'Cambiar', icono: 'pencil', hacer: () => empezar(u) },
    { texto: 'Mover o juntar', icono: 'map-pin', hacer: () => mover(u) },
    {
      texto: u.activo ? 'Dar de baja' : 'Volver a poner en uso',
      icono: u.activo ? 'eye-off' : 'eye',
      hacer: () => guardar(u, { activo: !u.activo }),
    },
    borrable && { texto: 'Borrar', icono: 'trash-2', peligro: true, hacer: () => borrar(u) },
    'raya',
    { texto: 'Copiar la ruta', icono: 'copy', hacer: () => copiar(u.ruta, 'Ruta copiada') },
  ];
</script>

{#snippet elegirClase()}
  <select aria-label="Qué es" bind:value={tipo}>
    <option value="">Sin decir qué es</option>
    {#each clases.filter((k) => k.activo || k.codigo === tipo) as k (k.codigo)}<option value={k.codigo}>
        {k.nombre}
      </option>{/each}
  </select>
{/snippet}

{#snippet formNueva(nivel: number)}
  <tr class="nueva">
    <td colspan="4" style:padding-left="{20 + nivel * 26}px">
      <form class="fila" onsubmit={anadir}>
        <Icono nombre={ICONO_NIVEL[nivel] ?? 'map-pin'} tamano={15} />
        <input
          class="en-fila"
          aria-label="Nombre de la nueva ubicación"
          placeholder="{nombreNivel(nivel)} nueva"
          required
          maxlength="80"
          bind:value={nuevoNombre}
        />
        {@render elegirClase()}
        <button class="btn primario peq" disabled={form.ocupado}>Añadir</button>
        <button class="btn sutil peq" type="button" onclick={() => (anadiendoEn = null)}>Cancelar</button>
      </form>
    </td>
  </tr>
{/snippet}

<Cargando promesa={datos}>
  {#snippet children(d)}
    {@const lista = d[0]}
    {@const plegadas = lista.filter((u) => plegados.plegado(String(u.id))).map((u) => u.id)}
    {@const q = buscar.trim().toLowerCase()}
    {@const todas = filasArbol(
      lista.filter((u) => verBajas || u.activo),
      q ? [] : plegadas,
    )}
    {@const filas = q ? todas.filter((f) => f.u.ruta.toLowerCase().includes(q)) : todas}
    {@const enUso = lista.filter((u) => u.activo).length}
    {@const sel = lista.find((u) => u.id === elegida)}
    <div class="cabeza-tabla">
      <p class="muted resumen-arbol">
        {enUso}
        {enUso === 1 ? 'sitio' : 'sitios'} en uso
      </p>
      <div class="herramientas">
        <input type="search" placeholder="Buscar ubicación" aria-label="Buscar ubicación" bind:value={buscar} />
        {#if lista.some((u) => !u.activo)}<Interruptor bind:marcado={verBajas} texto="Ver de baja" borde />{/if}
        <button class="btn primario" type="button" onclick={() => nueva(0)}>
          <Icono nombre="plus" tamano={15} />Nuevo sitio
        </button>
      </div>
    </div>
    {@const va = lista.find((x) => x.id === moviendo)}
    {#if va}
      {#key va.id}
        <MoverUbicacion
          u={va}
          {lista}
          alGuardar={() => {
            moviendo = 0;
            elegida = null;
            cambiado();
          }}
          alCancelar={() => (moviendo = 0)}
        />
      {/key}
    {/if}
    <div class="arbol">
      <div class="tabla-ancha">
        <table class="fija">
          <colgroup><col /><col style:width="88px" /><col style:width="68px" /><col style:width="96px" /></colgroup>
          <thead><tr><th>Ubicación</th><th class="num">Máquinas</th><th>En uso</th><th></th></tr></thead>
          <tbody>
            {#if anadiendoEn === 0}{@render formNueva(0)}{/if}
            {#each filas as f (f.u.id)}
              {@const u = f.u}
              <tr
                class:inactiva={!u.activo}
                class:elegida={elegida === u.id}
                use:menuContextual={() =>
                  editando === u.id
                    ? []
                    : menuUbicacion(u, !!f.hijos && !q, plegadas.includes(u.id), u.activos === 0 && !f.hijos)}
              >
                {#if editando === u.id}
                  <td style:padding-left="{14 + f.nivel * 26}px">
                    <div class="fila editor">
                      <input class="en-fila" aria-label="Nombre" bind:value={nombre} />
                      {@render elegirClase()}
                      <input
                        class="en-fila"
                        aria-label="Descripción"
                        placeholder="Descripción"
                        bind:value={descripcion}
                      />
                    </div>
                  </td>
                {:else}
                  <td style:padding-left="{14 + f.nivel * 26}px">
                    <div class="nombre">
                      {#if f.hijos && !q}
                        <button
                          class="flecha"
                          type="button"
                          aria-label={plegadas.includes(u.id) ? 'Desplegar' : 'Plegar'}
                          aria-expanded={!plegadas.includes(u.id)}
                          onclick={(e) => {
                            e.stopPropagation();
                            plegados.alternar(String(u.id));
                          }}
                        >
                          <Icono nombre={plegadas.includes(u.id) ? 'chevron-right' : 'chevron-down'} tamano={15} />
                        </button>
                      {:else}<span class="hueco"></span>{/if}
                      <Icono nombre={ICONO_NIVEL[f.nivel] ?? 'map-pin'} tamano={15} />
                      <button
                        type="button"
                        class="elegir"
                        class:negrita={f.nivel === 0}
                        onclick={() => (elegida = u.id)}
                      >
                        {u.nombre}
                      </button>
                      {#if clase(u.tipo)}<span class="chapa gris">{clase(u.tipo)}</span>{/if}
                      {#if u.descripcion}<span class="muted descripcion">{u.descripcion}</span>{/if}
                    </div>
                  </td>
                {/if}
                <td class="num" class:negrita={f.nivel === 0}>{f.total || '—'}</td>
                <td class="centro">
                  <Interruptor
                    marcado={Boolean(u.activo)}
                    etiqueta="{u.nombre} en uso"
                    cambiar={(v) => guardar(u, { activo: v })}
                  />
                </td>
                <td class="acciones">
                  {#if editando === u.id}
                    <button class="btn primario peq" type="button" onclick={() => guardar(u)}>Guardar</button>
                    <button class="btn sutil peq" type="button" onclick={() => (editando = null)}>Cancelar</button>
                  {:else}
                    <button
                      class="icono"
                      type="button"
                      aria-label="Añadir dentro de {u.nombre}"
                      onclick={(e) => {
                        e.stopPropagation();
                        nueva(u.id);
                      }}
                    >
                      <Icono nombre="plus" tamano={15} />
                    </button>
                    <button class="icono" type="button" aria-label="Cambiar {u.nombre}" onclick={() => empezar(u)}>
                      <Icono nombre="pencil" tamano={15} />
                    </button>
                    {#if u.activos === 0 && !f.hijos}
                      <button class="icono" type="button" aria-label="Borrar {u.nombre}" onclick={() => borrar(u)}>
                        <Icono nombre="x" tamano={15} />
                      </button>
                    {/if}
                  {/if}
                </td>
              </tr>
              {#if anadiendoEn === u.id}{@render formNueva(f.nivel + 1)}{/if}
            {:else}
              <tr><td colspan="4" class="muted">{q ? 'Ninguna coincide.' : 'Todavía no hay ubicaciones.'}</td></tr>
            {/each}
          </tbody>
        </table>
      </div>
      {#if sel}
        {@const aqui = d[1].filter((m) => m.ubicacion_id === sel.id)}
        {@const padre = lista.find((x) => x.id === sel.padre_id)}
        <aside class="panel-ubicacion">
          <div class="fila cabeza-panel">
            <h3>{sel.nombre}</h3>
            <button class="icono" type="button" aria-label="Cerrar" onclick={() => (elegida = null)}>
              <Icono nombre="x" tamano={15} />
            </button>
          </div>
          <dl>
            <div>
              <dt>Dentro de</dt>
              <dd>{padre?.nombre ?? '—'}</dd>
            </div>
            <div>
              <dt>Qué es</dt>
              <dd>{clase(sel.tipo) ?? nombreNivel(sel.ruta.split(' › ').length - 1)}</dd>
            </div>
            <div>
              <dt>Descripción</dt>
              <dd>{sel.descripcion || '—'}</dd>
            </div>
          </dl>
          <h4>Máquinas aquí <span class="muted">{aqui.length}</span></h4>
          <ul>
            {#each aqui.slice(0, 8) as m (m.id)}
              <li>
                <a href={resolve('/activos/[id]', { id: String(m.id) })}>{m.codigo} · {m.nombre}</a>
                <span class="chapa {m.estado === 'servicio' ? 'bien' : m.estado === 'parada' ? 'alerta' : 'gris'}">
                  {m.estado === 'servicio' ? 'En marcha' : m.estado === 'parada' ? 'Parada' : 'De baja'}
                </span>
              </li>
            {:else}
              <li class="muted">Ninguna justo aquí.</li>
            {/each}
            {#if aqui.length > 8}<li class="muted">y {aqui.length - 8} más</li>{/if}
          </ul>
          <p class="muted nota">Una ubicación con máquinas no se borra: se da de baja.</p>
          <button class="btn" type="button" onclick={() => mover(sel)}>Mover o juntar</button>
        </aside>
      {/if}
    </div>
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <p>
      <button class="btn sutil" type="button" aria-expanded={verClases} onclick={() => (verClases = !verClases)}>
        Clases de sitio
      </button>
    </p>
    {#if verClases}
      <ClasesDeSitio {clases} alCambiar={async () => (clases = await pedirClases())} />
    {/if}
  {/snippet}
</Cargando>

<style>
  .cabeza-tabla {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    margin-bottom: 12px;
  }
  .resumen-arbol {
    margin: 0;
  }
  /* La ficha va al lado si cabe; si no, debajo: la tabla nunca se queda sin sitio para los nombres. */
  .arbol {
    display: flex;
    flex-wrap: wrap;
    gap: 24px;
    align-items: flex-start;
  }
  .arbol > .tabla-ancha {
    flex: 1 1 520px;
    min-width: 0;
  }
  .arbol > aside {
    flex: 0 1 260px;
  }
  .fija {
    table-layout: fixed;
    width: 100%;
  }
  .elegir {
    font: inherit;
    border: 0;
    background: transparent;
    padding: 0;
    color: inherit;
    cursor: pointer;
  }
  .elegir:hover {
    color: var(--link);
  }
  tr.elegida td {
    background: color-mix(in srgb, var(--accent) 8%, transparent);
  }
  .nombre {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    white-space: nowrap;
  }
  .nombre > :global(svg),
  .nombre > .flecha {
    flex: none;
  }
  .nombre .elegir {
    min-width: 0;
    flex: 0 1 auto;
    overflow: hidden;
    text-overflow: ellipsis;
    text-align: left;
  }
  .negrita {
    font-weight: 600;
  }
  .descripcion {
    flex: 1 1 0;
    min-width: 0;
    font-size: 13px;
    overflow: hidden;
    text-overflow: ellipsis;
    margin-left: 4px;
  }
  .flecha,
  .icono {
    border: 0;
    background: transparent;
    color: var(--muted);
    padding: 3px;
    border-radius: 5px;
    cursor: pointer;
    display: inline-flex;
  }
  .icono:hover,
  .flecha:hover {
    color: var(--text);
    background: var(--panel-2);
  }
  .centro {
    vertical-align: middle;
    line-height: 0;
  }
  .hueco {
    width: 21px;
    flex: none;
  }
  .acciones {
    text-align: right;
    white-space: nowrap;
  }
  .acciones .btn + .btn {
    margin-left: 6px;
  }
  .editor {
    flex-wrap: wrap;
    gap: 8px;
  }
  .editor > * {
    flex: 1 1 150px;
    min-width: 0;
  }
  .en-fila {
    border: 0;
    border-bottom: 1.5px solid var(--border);
    background: transparent;
    padding: 4px 2px;
    font: inherit;
    min-width: 0;
  }
  .nueva .en-fila {
    flex: 1 1 160px;
  }
  .en-fila:focus {
    outline: none;
    border-bottom-color: var(--accent);
  }
  .nueva td {
    background: color-mix(in srgb, var(--accent) 5%, transparent);
  }
  .nueva form {
    flex-wrap: wrap;
    gap: 8px;
  }
  .panel-ubicacion h3 {
    margin: 0;
    font-size: 16px;
  }
  .cabeza-panel {
    justify-content: space-between;
  }
  dl {
    margin: 10px 0 16px;
    padding-bottom: 12px;
    border-bottom: 1px solid var(--border);
  }
  dl div {
    display: grid;
    grid-template-columns: 110px 1fr;
    gap: 8px;
    padding: 5px 0;
    font-size: 14px;
  }
  dt {
    color: var(--muted);
  }
  dd {
    margin: 0;
  }
  h4 {
    display: flex;
    justify-content: space-between;
    margin: 0 0 6px;
    font-size: 14.5px;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 0 0 12px;
  }
  li {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    padding: 7px 0;
    border-bottom: 1px solid var(--border);
    font-size: 14px;
  }
  li a {
    font-weight: 450;
    color: var(--text);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .nota {
    font-size: 13px;
  }
</style>
