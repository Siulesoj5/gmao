<script lang="ts">
  import Interruptor from '#lib/ui/Interruptor.svelte';
  import PaginaFormulario from '#lib/ui/PaginaFormulario.svelte';
  import { PaginaAlta } from '#lib/ui/pagina-alta.svelte.ts';
  import { menuContextual } from '#lib/ui/clic-derecho.ts';
  import type { EntradaMenu } from '#lib/ui/menu.svelte.ts';
  import { copiar } from '#lib/ui/portapapeles.ts';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import { diaMes } from '#lib/features/almacen/vistas.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CabeceraCalidad from '#lib/features/mejora/CabeceraCalidad.svelte';
  import { COLUMNAS_SUGERENCIA, haceCuanto, TONO_CATEGORIA } from '#lib/features/mejora/vistas.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { CATEGORIAS, ESTADOS, type Categoria, type EstadoSugerencia } from '#lib/features/sugerencias/etiquetas.ts';
  import Avatar from '#lib/ui/Avatar.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaLocal } from '#lib/ui/formato.ts';
  import Grupo from '#lib/ui/Grupo.svelte';
  import Kanban from '#lib/ui/Kanban.svelte';
  import { Plegados, Recordado } from '#lib/ui/recordar.svelte.ts';
  import SelectorVista from '#lib/ui/SelectorVista.svelte';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { conFicha } from '#lib/features/usuarios/ficha-breve.svelte.ts';

  /**
   * Buzón de sugerencias: cualquiera propone una mejora; quien gestiona la estudia, la contesta y, si sale adelante,
   * la convierte en una orden de mejora. En Kanban o en lista, por estado; las rechazadas solo salen si se piden. Las
   * anónimas no guardan quién las envió.
   */
  const sesion = leerSesion();
  const gestiona = sesion.puede('sugerencias.gestionar');
  const hoy = fechaLocal();
  type Sugerencia = Respuesta<'/api/sugerencias'>[number];

  const VISTAS = [
    { valor: 'lista', nombre: 'Lista', icono: 'list' },
    { valor: 'kanban', nombre: 'Kanban', icono: 'kanban' },
  ] as const;
  const vista = new Recordado<'lista' | 'kanban'>('sugerencias.vista', 'kanban', ['lista', 'kanban']);
  const plegados = new Plegados('sugerencias', ['hecha']);

  let lista = $state(api('GET', '/api/sugerencias'));
  const maquinas = api('GET', '/api/activos').catch(() => []);
  const recargar = () => (lista = api('GET', '/api/sugerencias'));
  // La búsqueda general llega con ?buscar=<texto> (aunque esté rechazada) o con ?nueva=1 para proponer.
  const buscado = page.url.searchParams.get('buscar') ?? '';
  let buscar = $state(buscado);
  let maquina = $state(0);
  let verRechazadas = $state(Boolean(buscado));

  // Proponer.
  const proponiendo = new PaginaAlta(
    'sugerencia',
    page.url.searchParams.get('nueva') === '1' && sesion.puede('sugerencias.enviar'),
  );
  let categoria = $state<Categoria>('mejora');
  let texto = $state('');
  let activo = $state('');
  let anonima = $state(false);
  const form = new EstadoForm();

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/sugerencias', {
        body: { categoria, texto: texto.trim(), activo_id: activo ? Number(activo) : null, anonima },
      });
      texto = '';
      activo = '';
      anonima = false;
      proponiendo.cerrar();
      avisos.ok('Sugerencia enviada. Gracias.');
      recargar();
    });
  }

  // Gestionar la elegida.
  let elegida = $state<Sugerencia | null>(null);
  let respuesta = $state('');
  let estado = $state<EstadoSugerencia>('nueva');
  function elegir(s: Sugerencia) {
    if (!gestiona) return;
    elegida = s;
    respuesta = s.respuesta;
    estado = s.estado;
  }
  async function guardar(s: Sugerencia) {
    const antes = { estado: s.estado, respuesta: s.respuesta };
    try {
      await api('PUT', '/api/sugerencias/{id}', { params: { id: s.id }, body: { estado, respuesta } });
      avisos.hecho(
        'Guardado',
        () => api('PUT', '/api/sugerencias/{id}', { params: { id: s.id }, body: antes }),
        recargar,
      );
      elegida = null;
      recargar();
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }
  async function aOrden(s: Sugerencia) {
    try {
      const o = await api('POST', '/api/sugerencias/{id}/orden', { params: { id: s.id }, body: {} });
      await goto(resolve('/ordenes/[id]', { id: String(o.id) }));
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }
  async function ponerEstado(s: Sugerencia, nuevo: EstadoSugerencia) {
    const antes = { estado: s.estado, respuesta: s.respuesta };
    try {
      await api('PUT', '/api/sugerencias/{id}', {
        params: { id: s.id },
        body: { estado: nuevo, respuesta: s.respuesta },
      });
      avisos.hecho(
        `Pasa a «${ESTADOS[nuevo]}»`,
        () => api('PUT', '/api/sugerencias/{id}', { params: { id: s.id }, body: antes }),
        recargar,
      );
      recargar();
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }
  const irA = (ruta: string) =>
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- las rutas salen de resolve()
    void goto(ruta);
  /** El clic derecho de una sugerencia: responderla, cambiar su estado, convertirla en orden y copiar el texto. */
  const menuSug = (s: Sugerencia): EntradaMenu[] => [
    { titulo: CATEGORIAS[s.categoria] },
    gestiona && { texto: 'Revisar y responder', icono: 'pencil', hacer: () => elegir(s) },
    gestiona && {
      texto: 'Cambiar el estado',
      icono: 'refresh-cw',
      opciones: (Object.keys(ESTADOS) as EstadoSugerencia[]).map((e) => ({
        texto: ESTADOS[e],
        marcada: e === s.estado,
        hacer: () => (e === s.estado ? undefined : ponerEstado(s, e)),
      })),
    },
    sesion.puede('ordenes.planificar') &&
      !s.orden_id &&
      s.estado !== 'rechazada' &&
      s.estado !== 'hecha' &&
      s.activo_id && { texto: 'Crear orden de mejora', icono: 'ordenes', hacer: () => aOrden(s) },
    sesion.puede('ordenes.planificar') &&
      s.estado !== 'rechazada' &&
      s.estado !== 'hecha' && {
        texto: 'Empezar un proyecto de mejora',
        icono: 'target',
        hacer: () => irA(`${resolve('/proyectos')}?sugerencia=${s.id}`),
      },
    s.orden_id && {
      texto: `Abrir la orden ${s.orden_id}`,
      icono: 'ordenes',
      hacer: () => irA(resolve('/ordenes/[id]', { id: String(s.orden_id) })),
    },
    s.activo_id && {
      texto: 'Ver la máquina',
      icono: 'activos',
      hacer: () => irA(resolve('/activos/[id]', { id: String(s.activo_id) })),
    },
    'raya',
    { texto: 'Copiar el texto', icono: 'copy', hacer: () => copiar(s.texto, 'Texto copiado') },
  ];
  const autor = (s: Sugerencia) => (s.anonima ? null : s.autor);
</script>

{#if proponiendo.abierta}
  <PaginaFormulario
    icono="lightbulb"
    seccion="Sugerencias"
    titulo="Proponer una mejora"
    accion="Enviar"
    ocupado={form.ocupado}
    error={form.error}
    onsubmit={enviar}
    alCancelar={() => proponiendo.cerrar()}
  >
    <label class="campo">
      <span><Icono nombre="lightbulb" tamano={16} />Qué propones</span>
      <textarea placeholder="Obligatorio" rows="3" maxlength="2000" required bind:value={texto}></textarea>
    </label>
    <label class="campo">
      <span><Icono nombre="shapes" tamano={16} />Tipo</span>
      <select bind:value={categoria}>
        {#each Object.entries(CATEGORIAS) as [v, n] (v)}<option value={v}>{n}</option>{/each}
      </select>
    </label>
    <label class="campo">
      <span><Icono nombre="activos" tamano={16} />Máquina</span>
      <select bind:value={activo}>
        <option value="">Ninguna en concreto</option>
        {#await maquinas then ms}
          {#each ms as m (m.id)}<option value={String(m.id)}>{m.codigo} · {m.nombre}</option>{/each}
        {/await}
      </select>
    </label>
    <div class="campo">
      <span><Icono nombre="eye-off" tamano={16} />Enviarla sin mi nombre</span><Interruptor
        bind:marcado={anonima}
        texto={anonima ? 'Sí' : 'No'}
        etiqueta="Enviarla sin mi nombre"
      /><small class="muted">Luego no podrás seguirla aquí.</small>
    </div>
  </PaginaFormulario>
{:else}
  <CabeceraCalidad actual="sugerencias">
    {#snippet herramientas()}
      <SelectorVista opciones={VISTAS} valor={vista.valor} cambiar={(v) => vista.poner(v)} />
      <input type="search" placeholder="Buscar sugerencia" aria-label="Buscar" bind:value={buscar} />
      <select aria-label="Máquina" bind:value={maquina}>
        <option value={0}>Todas las máquinas</option>
        {#await maquinas then ms}
          {#each ms as m (m.id)}<option value={m.id}>{m.codigo} · {m.nombre}</option>{/each}
        {/await}
      </select>
      {#if sesion.puede('sugerencias.enviar')}
        <button class="btn primario" type="button" onclick={() => proponiendo.abrir()}>
          <Icono nombre="plus" tamano={15} />Proponer una mejora
        </button>
      {/if}
    {/snippet}
  </CabeceraCalidad>

  {#if elegida}
    {@const s = elegida}
    <section class="hoja" aria-label="Contestar la sugerencia">
      <div class="fila cabeza-hoja">
        <span class="chapa {TONO_CATEGORIA[s.categoria]}">{CATEGORIAS[s.categoria]}</span>
        {#if s.activo_codigo}<span class="codigo">{s.activo_codigo}</span>{/if}
        <span class="muted">
          <span {...conFicha(s.autor_id, s.autor)}>{s.anonima ? 'Anónima' : (s.autor ?? '—')}</span> · {diaMes(
            s.creado,
          )}
        </span>
        <span class="espacio"></span>
        <button class="btn sutil" type="button" aria-label="Cerrar" onclick={() => (elegida = null)}>
          <Icono nombre="x" tamano={15} />
        </button>
      </div>
      <p class="texto">{s.texto}</p>
      <div class="formulario gestion">
        <label class="campo">
          <span><Icono nombre="message-square" tamano={16} />Respuesta</span>
          <textarea placeholder="Añadir" rows="2" bind:value={respuesta}></textarea>
        </label>
        <label class="campo">
          <span><Icono nombre="activity" tamano={16} />Estado</span>
          <select bind:value={estado}>
            {#each Object.entries(ESTADOS) as [v, n] (v)}<option value={v}>{n}</option>{/each}
          </select>
        </label>
      </div>
      <div class="fila">
        <button
          class="btn primario"
          type="button"
          disabled={estado === s.estado && respuesta === s.respuesta}
          onclick={() => guardar(s)}
        >
          Guardar
        </button>
        {#if s.orden_id}
          <a class="btn" href={resolve('/ordenes/[id]', { id: String(s.orden_id) })}>
            <Icono nombre="ordenes" tamano={15} />Orden {s.orden_id}
          </a>
        {:else if s.estado !== 'rechazada' && s.estado !== 'hecha' && sesion.puede('ordenes.planificar')}
          <button
            class="btn"
            type="button"
            disabled={!s.activo_id}
            title={s.activo_id ? '' : 'No dice de qué máquina es'}
            onclick={() => aOrden(s)}
          >
            <Icono nombre="wrench" tamano={15} />Crear orden de mejora
          </button>
          <a class="btn" href="{resolve('/proyectos')}?sugerencia={s.id}">Empezar un proyecto</a>
        {/if}
      </div>
    </section>
  {/if}

  {#snippet tarjetaSug(s: Sugerencia)}
    <div class="tarjeta-cabeza">
      <span class="chapa {TONO_CATEGORIA[s.categoria]}">{CATEGORIAS[s.categoria]}</span>
      {#if s.activo_codigo}<span class="codigo">{s.activo_codigo}</span>{/if}
    </div>
    {#if gestiona}
      <button type="button" class="titulo enlace" onclick={() => elegir(s)}>{s.texto}</button>
    {:else}
      <p class="titulo">{s.texto}</p>
    {/if}
    {#if s.respuesta}<p class="respuesta">{s.respuesta}</p>{/if}
    <div class="pie">
      {#if autor(s)}<span {...conFicha(s.autor_id, s.autor)}><Avatar nombre={autor(s)} tamano={22} /></span>{:else}<span
          class="muted"
        >
          Anónima
        </span>{/if}
      {#if s.orden_id}<span class="muted con-icono"><Icono nombre="ordenes" tamano={13} />OT {s.orden_id}</span>{/if}
      <span class="espacio"></span>
      <span class="muted">{haceCuanto(s.creado, hoy)}</span>
    </div>
  {/snippet}

  <Cargando promesa={lista}>
    {#snippet children(todas)}
      {@const q = buscar.trim().toLowerCase()}
      {@const visibles = todas.filter(
        (s) =>
          (!maquina || s.activo_id === maquina) &&
          `${s.texto} ${s.respuesta} ${s.activo_codigo ?? ''} ${s.autor ?? ''}`.toLowerCase().includes(q),
      )}
      {@const columnas = COLUMNAS_SUGERENCIA.filter((c) => c.clave !== 'rechazada' || verRechazadas).map((c) => ({
        ...c,
        elementos: visibles.filter((s) => s.estado === c.clave),
      }))}
      {@const abiertas = todas.filter((s) => ['nueva', 'en_estudio', 'aceptada'].includes(s.estado)).length}
      {@const nuevas = todas.filter((s) => s.estado === 'nueva').length}
      {@const hechas = todas.filter(
        (s) => s.estado === 'hecha' && (s.respondida ?? s.creado).startsWith(hoy.slice(0, 4)),
      ).length}
      {@const rechazadas = todas.filter((s) => s.estado === 'rechazada').length}
      <p class="resumen">
        {#if !gestiona}<span>Tus sugerencias</span>{/if}
        <span><b>{abiertas}</b> {abiertas === 1 ? 'abierta' : 'abiertas'}</span>
        <span class:alerta={gestiona && nuevas > 0}>
          <b>{nuevas}</b>
          {nuevas === 1 ? 'nueva' : 'nuevas'} sin revisar
        </span>
        <span><b>{hechas}</b> {hechas === 1 ? 'hecha' : 'hechas'} este año</span>
        {#if rechazadas}
          <button type="button" class="enlace" onclick={() => (verRechazadas = !verRechazadas)}>
            <b>{rechazadas}</b>
            {rechazadas === 1 ? 'rechazada' : 'rechazadas'} · {verRechazadas ? 'ocultarlas' : 'verlas'}
          </button>
        {/if}
      </p>

      {#if !todas.length}
        <p class="muted">
          Todavía no hay sugerencias. {sesion.puede('sugerencias.enviar')
            ? 'Propón la primera con el botón de arriba.'
            : ''}
        </p>
      {:else if vista.valor === 'kanban'}
        <Kanban
          columnas={columnas.map((c) => ({ nombre: c.nombre, tono: c.tono, elementos: c.elementos }))}
          clave={(s) => s.id}
          menu={menuSug}
        >
          {#snippet tarjeta(s)}{@render tarjetaSug(s)}{/snippet}
        </Kanban>
      {:else}
        {#each columnas as c (c.clave)}
          {#if c.elementos.length}
            <Grupo
              nombre={c.nombre}
              n={c.elementos.length}
              plegado={plegados.plegado(c.clave)}
              alternar={() => plegados.alternar(c.clave)}
            >
              {#snippet cabeza()}<span class="chapa {c.tono}">{c.nombre}</span>{/snippet}
              <div class="tabla-ancha">
                <table class="fija">
                  <colgroup>
                    <col style:width="160px" /><col /><col style:width="120px" /><col style:width="190px" /><col
                      style:width="110px"
                    />
                  </colgroup>
                  <thead>
                    <tr><th>Tipo</th><th>Sugerencia</th><th>Máquina</th><th>De</th><th>Enviada</th></tr>
                  </thead>
                  <tbody>
                    {#each c.elementos as s (s.id)}
                      <tr use:menuContextual={() => menuSug(s)}>
                        <td><span class="chapa {TONO_CATEGORIA[s.categoria]}">{CATEGORIAS[s.categoria]}</span></td>
                        <td class="sugerencia">
                          {#if gestiona}
                            <button type="button" class="enlace titulo-fila" onclick={() => elegir(s)}>
                              {s.texto}
                            </button>
                          {:else}{s.texto}{/if}
                          {#if s.respuesta}<span class="sub">{s.respuesta}</span>{/if}
                        </td>
                        <td>
                          {#if s.activo_codigo}<span class="codigo">{s.activo_codigo}</span>{:else}—{/if}
                        </td>
                        <td>
                          {#if autor(s)}<span class="persona" {...conFicha(s.autor_id, s.autor)}>
                              <Avatar nombre={autor(s)} tamano={20} />{autor(s)}
                            </span>
                          {:else}<span class="muted">Anónima</span>{/if}
                        </td>
                        <td class="muted">{haceCuanto(s.creado, hoy)}</td>
                      </tr>
                    {/each}
                  </tbody>
                </table>
              </div>
            </Grupo>
          {/if}
        {/each}
      {/if}
    {/snippet}
  </Cargando>
{/if}

<style>
  .hoja {
    display: grid;
    gap: 12px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--hoja);
    padding: 14px 18px;
    margin: 0 0 18px;
  }
  .cabeza-hoja {
    gap: 10px;
  }
  .texto {
    margin: 0;
    font-size: 15px;
  }
  textarea {
    width: 100%;
  }
  .gestion {
    margin: 0;
  }
  .espacio {
    flex: 1;
  }
  .enlace {
    font: inherit;
    border: 0;
    background: transparent;
    padding: 0;
    color: inherit;
    cursor: pointer;
    text-align: left;
  }
  .resumen .enlace {
    color: var(--muted);
  }
  .resumen .enlace:hover,
  .titulo.enlace:hover,
  .titulo-fila:hover {
    color: var(--accent);
  }
  .tarjeta-cabeza {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }
  .titulo {
    display: block;
    margin: 8px 0 6px;
    font-weight: 550;
    line-height: 1.35;
  }
  .respuesta {
    margin: 0 0 6px;
    padding-left: 10px;
    border-left: 2px solid var(--border);
    color: var(--muted);
    font-size: 13px;
  }
  .pie {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 8px;
    font-size: 13px;
  }
  .con-icono {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .fija {
    table-layout: fixed;
    width: 100%;
  }
  .sugerencia {
    white-space: normal;
  }
  .titulo-fila {
    font-weight: 550;
  }
  .sub {
    display: block;
    color: var(--muted);
    font-size: 13px;
    margin-top: 2px;
  }
  .persona {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
</style>
