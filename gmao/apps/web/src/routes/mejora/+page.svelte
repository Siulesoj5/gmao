<script lang="ts">
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { menuContextual } from '#lib/ui/clic-derecho.ts';
  import type { EntradaMenu } from '#lib/ui/menu.svelte.ts';
  import { copiar } from '#lib/ui/portapapeles.ts';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { diaMes, nombreCorto } from '#lib/features/almacen/vistas.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CabeceraCalidad from '#lib/features/mejora/CabeceraCalidad.svelte';
  import {
    eficaciaDelAnio,
    grupoAccion,
    haceCuanto,
    maquinasDe,
    partesElemento,
    accionDeMaquina,
    NOMBRE_METODO,
    porGrupoAccion,
    progresoAnalisis,
  } from '#lib/features/mejora/vistas.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Avatar from '#lib/ui/Avatar.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaLocal } from '#lib/ui/formato.ts';
  import Grupo from '#lib/ui/Grupo.svelte';
  import Kanban from '#lib/ui/Kanban.svelte';
  import { Plegados, Recordado } from '#lib/ui/recordar.svelte.ts';
  import SelectorVista from '#lib/ui/SelectorVista.svelte';
  import { conFicha } from '#lib/features/usuarios/ficha-breve.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Causa raíz y mejora: las averías que se repiten sin analizar, los análisis abiertos y cerrados (5 porqués o causa y
   * efecto) y, en la otra pestaña, las acciones que salen de ellos agrupadas por cómo van: vencidas, pendientes, hechas
   * sin saber aún si funcionan y valoradas. Cada análisis se abre en su ficha.
   */
  const sesion = leerSesion();
  const planifica = sesion.puede('ordenes.planificar');
  const yo = sesion.yo!.id;
  const hoy = fechaLocal();

  type Analisis = Respuesta<'/api/analisis'>[number];
  type Candidato = Respuesta<'/api/analisis/candidatos'>[number];
  type Accion = Respuesta<'/api/acciones'>[number];
  type TarjetaCausa = { clave: string; c: Candidato | null; a: Analisis | null };

  const pestana = $derived(page.url.searchParams.get('pestana') === 'acciones' ? 'acciones' : 'causa');
  const VISTAS = [
    { valor: 'lista', nombre: 'Lista', icono: 'list' },
    { valor: 'kanban', nombre: 'Kanban', icono: 'kanban' },
  ] as const;
  type Vista = (typeof VISTAS)[number]['valor'];
  const vistaCausa = new Recordado<Vista>('mejora.vista', 'lista', ['lista', 'kanban']);
  const vistaAcciones = new Recordado<Vista>('mejora.acciones.vista', 'lista', ['lista', 'kanban']);
  const vista = $derived(pestana === 'acciones' ? vistaAcciones : vistaCausa);
  const plegados = new Plegados('mejora', ['cerrado']);
  const plegadosAcciones = new Plegados('mejora.acciones', ['valorada', 'descartada']);

  let version = $state(0);
  let soloMias = $state(!planifica);
  const datos = $derived.by(() => {
    void version;
    return Promise.all([
      api('GET', '/api/analisis'),
      planifica ? api('GET', '/api/analisis/candidatos') : Promise.resolve([] as Candidato[]),
      api('GET', '/api/acciones', { query: soloMias ? { mias: '1' } : {} }),
    ]);
  });
  const personas = planifica ? api('GET', '/api/asignables') : Promise.resolve([]);
  const form = new EstadoForm();

  let buscar = $state('');
  let maquina = $state(0);

  function analizar(c: Candidato) {
    const q = new URLSearchParams({
      activo: String(c.activo_id),
      elemento: String(c.elemento_id),
      titulo: `${c.activo_codigo}: ${partesElemento(c.elemento).nombre}`,
      ordenes: c.ordenes.join(','),
    });
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- la dirección sale de resolve()
    void goto(`${resolve('/mejora/[id]', { id: 'nuevo' })}?${q}`);
  }

  // Acciones.
  let nueva = $state(false);
  let a_titulo = $state('');
  let a_analisis = $state(0);
  let a_responsable = $state(0);
  let a_fecha = $state('');
  function nuevaAccion(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/acciones', {
        body: {
          analisis_id: a_analisis || null,
          titulo: a_titulo.trim(),
          responsable_id: a_responsable || null,
          fecha_limite: a_fecha || null,
        },
      });
      a_titulo = '';
      a_fecha = '';
      nueva = false;
      version++;
    });
  }
  function cambiarAccion(x: Accion, body: { estado?: Accion['estado']; eficacia?: Accion['eficacia'] }) {
    const antes = { estado: x.estado, eficacia: x.eficacia };
    void form.run(async () => {
      await api('PUT', '/api/acciones/{id}', { params: { id: x.id }, body });
      avisos.hecho(
        body.eficacia ? 'Eficacia valorada' : 'Acción cambiada',
        () => api('PUT', '/api/acciones/{id}', { params: { id: x.id }, body: antes }),
        () => version++,
      );
      version++;
    });
  }
  const puedeCambiar = (x: Accion) => planifica || x.responsable_id === yo;
  /** En una no conformidad, si ha funcionado lo dice otra persona. */
  const puedeValorar = (x: Accion) =>
    x.no_conformidad_id === null ? puedeCambiar(x) : planifica && x.responsable_id !== yo;
  const marcar = (x: Accion) =>
    cambiarAccion(x, x.estado === 'hecha' ? { estado: 'pendiente', eficacia: '' } : { estado: 'hecha' });

  const ESTADOS_MENU: Record<Accion['estado'], string> = {
    pendiente: 'Pendiente',
    en_curso: 'En curso',
    hecha: 'Hecha',
    descartada: 'Descartada',
  };
  /** El clic derecho de una acción: su estado, si ha funcionado, su análisis y copiar el título. */
  const menuAccion = (x: Accion): EntradaMenu[] => [
    { titulo: x.titulo },
    puedeCambiar(x) && {
      texto: 'Cambiar el estado',
      icono: 'refresh-cw',
      opciones: (Object.keys(ESTADOS_MENU) as Accion['estado'][]).map((e) => ({
        texto: ESTADOS_MENU[e],
        marcada: e === x.estado,
        hacer: () =>
          e === x.estado ? undefined : cambiarAccion(x, e === 'hecha' ? { estado: e } : { estado: e, eficacia: '' }),
      })),
    },
    puedeValorar(x) &&
      x.estado === 'hecha' && {
        texto: '¿Ha funcionado?',
        icono: 'check',
        opciones: [
          {
            texto: 'Sí, es eficaz',
            marcada: x.eficacia === 'eficaz',
            hacer: () => cambiarAccion(x, { eficacia: 'eficaz' }),
          },
          {
            texto: 'No, se repite',
            marcada: x.eficacia === 'no_eficaz',
            hacer: () => cambiarAccion(x, { eficacia: 'no_eficaz' }),
          },
        ],
      },
    x.no_conformidad_id && {
      texto: 'Abrir su no conformidad',
      icono: 'circle-alert',
      hacer: () => goto(resolve('/no-conformidades/[id]', { id: String(x.no_conformidad_id) })),
    },
    x.analisis_id && {
      texto: 'Abrir su análisis',
      icono: 'search-check',
      hacer: () => goto(resolve('/mejora/[id]', { id: String(x.analisis_id) })),
    },
    'raya',
    { texto: 'Copiar el título', icono: 'copy', hacer: () => copiar(x.titulo, 'Título copiado') },
  ];
</script>

<CabeceraCalidad actual={pestana}>
  {#snippet herramientas()}
    <SelectorVista opciones={VISTAS} valor={vista.valor} cambiar={(v) => vista.poner(v)} />
    <input
      type="search"
      placeholder={pestana === 'acciones' ? 'Buscar acción' : 'Buscar análisis'}
      aria-label="Buscar"
      bind:value={buscar}
    />
    <Cargando promesa={datos} callado>
      {#snippet children([analisis, candidatos])}
        <select aria-label="Máquina" bind:value={maquina}>
          <option value={0}>Todas las máquinas</option>
          {#each maquinasDe(analisis, candidatos) as [id, n] (id)}<option value={id}>{n}</option>{/each}
        </select>
      {/snippet}
    </Cargando>
    {#if pestana === 'acciones'}
      <label class="mias"><input type="checkbox" bind:checked={soloMias} /> Solo las mías</label>
      {#if planifica}
        <button class="btn primario" type="button" onclick={() => (nueva = !nueva)}>
          <Icono nombre="plus" tamano={15} />Nueva acción
        </button>
      {/if}
    {:else if planifica}
      <a class="btn primario" href={resolve('/mejora/[id]', { id: 'nuevo' })}>
        <Icono nombre="plus" tamano={15} />Nuevo análisis
      </a>
    {/if}
  {/snippet}
</CabeceraCalidad>

{#snippet responsable(id: number | null, nombre: string | null)}
  {#if nombre}<span class="persona" {...conFicha(id, nombre)}>
      <Avatar {nombre} tamano={20} />{nombreCorto(nombre)}
    </span>{:else}<span class="muted"> — </span>{/if}
{/snippet}

{#snippet progreso(a: Analisis)}
  {@const p = progresoAnalisis(a)}
  <span class="progreso" class:completo={p.total > 0 && p.cerradas === p.total}>
    <span class="muted">{p.total ? `${p.cerradas} de ${p.total} acciones cerradas` : 'Sin acciones'}</span>
    <span class="barra" style:--lleno={p.fraccion}></span>
  </span>
{/snippet}

{#snippet veces(n: number)}
  <span class="veces" title="{n} averías">
    {#each Array.from({ length: Math.min(n, 8) }, (_, i) => i) as i (i)}<span></span>{/each}
    <span class="texto">{n} veces</span>
  </span>
{/snippet}

{#snippet casilla(x: Accion)}
  <button
    type="button"
    class="casilla"
    class:hecha={x.estado === 'hecha'}
    class:descartada={x.estado === 'descartada'}
    aria-pressed={x.estado === 'hecha'}
    aria-label={x.estado === 'hecha' ? 'Hecha; pulsa para volver a abrirla' : 'Marcar como hecha'}
    disabled={!puedeCambiar(x) || x.estado === 'descartada' || form.ocupado}
    onclick={() => marcar(x)}
  >
    {#if x.estado === 'hecha'}<Icono nombre="check" tamano={13} />{/if}
  </button>
{/snippet}

{#snippet eficacia(x: Accion)}
  {#if x.estado === 'hecha' && !x.eficacia && puedeValorar(x)}
    <span class="fila valorar">
      <button class="btn peq" type="button" onclick={() => cambiarAccion(x, { eficacia: 'eficaz' })}>
        <Icono nombre="check" tamano={13} />Sí
      </button>
      <button class="btn peq" type="button" onclick={() => cambiarAccion(x, { eficacia: 'no_eficaz' })}>
        <Icono nombre="x" tamano={13} />Se repite
      </button>
    </span>
  {:else if x.eficacia === 'eficaz'}<span class="chapa bien">Eficaz</span>
  {:else if x.eficacia === 'no_eficaz'}<span class="chapa alerta">Se repite</span>
  {:else if x.estado === 'hecha'}<span class="muted">sin valorar aún</span>
  {:else}<span class="muted">—</span>{/if}
{/snippet}

{#snippet enlaceAnalisis(x: Accion)}
  {#if x.no_conformidad_id}
    <a class="analisis" href={resolve('/no-conformidades/[id]', { id: String(x.no_conformidad_id) })}>
      {x.no_conformidad}
    </a>
  {:else if x.proyecto_id}
    <a class="analisis" href={resolve('/proyectos/[id]', { id: String(x.proyecto_id) })}>{x.proyecto}</a>
  {:else if x.sgc_revision_id}
    <a class="analisis" href={resolve('/sistema-calidad/revisiones/[id]', { id: String(x.sgc_revision_id) })}>
      {x.sgc_revision}
    </a>
  {:else if x.externalizacion_id}
    <a class="analisis" href={resolve('/proveedores/revisiones/[id]', { id: String(x.externalizacion_id) })}>
      {x.externalizacion}
    </a>
  {:else if x.sgc_riesgo_id}
    <a class="analisis" href={resolve('/sistema-calidad/riesgos/[id]', { id: String(x.sgc_riesgo_id) })}>
      {x.sgc_riesgo}
    </a>
  {:else if x.autoevaluacion_id}
    <a class="analisis" href={resolve('/autoevaluacion/[id]', { id: String(x.autoevaluacion_id) })}>
      {x.autoevaluacion}
    </a>
  {:else if x.amfe_id}
    <a class="analisis" href={resolve('/amfe/[id]', { id: String(x.amfe_id) })}>{x.amfe}</a>
  {:else if x.analisis_id}
    <a class="analisis" href={resolve('/mejora/[id]', { id: String(x.analisis_id) })}>{x.analisis}</a>
  {:else}<span class="muted">Suelta</span>{/if}
{/snippet}

<Cargando promesa={datos}>
  {#snippet children([analisis, candidatos, acciones])}
    {@const q = buscar.trim().toLowerCase()}
    {@const anio = Number(hoy.slice(0, 4))}
    {@const ef = eficaciaDelAnio(acciones, anio)}
    {#if pestana === 'causa'}
      {@const visCand = candidatos.filter(
        (c) =>
          (!maquina || c.activo_id === maquina) &&
          `${c.activo_codigo} ${c.activo_nombre} ${c.elemento}`.toLowerCase().includes(q),
      )}
      {@const visibles = analisis.filter(
        (a) =>
          (!maquina || a.activo_id === maquina) &&
          `${a.titulo} ${a.activo_codigo ?? ''} ${a.activo_nombre ?? ''} ${a.elemento ?? ''} ${a.responsable ?? ''}`
            .toLowerCase()
            .includes(q),
      )}
      {@const grupos = [
        { clave: 'abierto', nombre: 'Abiertos', tono: '', elementos: visibles.filter((a) => a.estado === 'abierto') },
        {
          clave: 'cerrado',
          nombre: 'Cerrados',
          tono: 'bien',
          elementos: visibles.filter((a) => a.estado === 'cerrado'),
        },
      ]}
      {@const abiertas = acciones.filter((x) => x.estado === 'pendiente' || x.estado === 'en_curso').length}
      <p class="resumen">
        {#if planifica}
          <span class:alerta={candidatos.length > 0}>
            <b>{candidatos.length}</b>
            {candidatos.length === 1 ? 'avería que se repite' : 'averías que se repiten'} sin analizar
          </span>
        {/if}
        <span>
          <b>{analisis.filter((a) => a.estado === 'abierto').length}</b> análisis abiertos
        </span>
        <span><b>{abiertas}</b> {abiertas === 1 ? 'acción pendiente' : 'acciones pendientes'}</span>
        {#if ef.valoradas}
          <span><b>{ef.eficaces} de {ef.valoradas}</b> acciones valoradas este año han funcionado</span>
        {/if}
      </p>

      {#if vistaCausa.valor === 'kanban'}
        <Kanban
          columnas={[
            ...(planifica
              ? [
                  {
                    nombre: 'Se repiten sin analizar',
                    tono: 'alerta',
                    elementos: visCand.map((c): TarjetaCausa => ({
                      c,
                      a: null,
                      clave: `c${c.activo_id}-${c.elemento_id}`,
                    })),
                  },
                ]
              : []),
            ...grupos.map((g) => ({
              nombre: g.nombre,
              tono: g.tono,
              elementos: g.elementos.map((a): TarjetaCausa => ({ c: null, a, clave: `a${a.id}` })),
            })),
          ]}
          clave={(e) => e.clave}
        >
          {#snippet tarjeta(e)}
            {#if e.c}
              <div class="tarjeta-cabeza">
                <span class="codigo">{e.c.activo_codigo}</span>{@render veces(e.c.averias)}
              </div>
              <p class="tarjeta-titulo">{partesElemento(e.c.elemento).nombre}</p>
              <div class="sub muted">{partesElemento(e.c.elemento).donde}</div>
              <div class="pie">
                <span class="muted">última {haceCuanto(e.c.ultima, hoy)}</span>
                <button class="btn peq" type="button" onclick={() => e.c && analizar(e.c)}>
                  <Icono nombre="search-check" tamano={14} />Analizar
                </button>
              </div>
            {:else if e.a}
              <div class="tarjeta-cabeza">
                <span class="codigo">{e.a.activo_codigo ?? 'Sin máquina'}</span>
                <span class="etiqueta">{NOMBRE_METODO[e.a.metodo]}</span>
              </div>
              <a class="tarjeta-titulo" href={resolve('/mejora/[id]', { id: String(e.a.id) })}>{e.a.titulo}</a>
              {@render progreso(e.a)}
              <div class="pie">
                {@render responsable(e.a.responsable_id, e.a.responsable)}
                <span class="muted">{diaMes(e.a.creado)}</span>
              </div>
            {/if}
          {/snippet}
        </Kanban>
      {:else}
        {#if planifica && visCand.length}
          <Grupo
            nombre="Se repiten sin analizar"
            n={visCand.length}
            plegado={plegados.plegado('repiten')}
            alternar={() => plegados.alternar('repiten')}
          >
            {#snippet cabeza()}<span class="chapa alerta">Se repiten sin analizar</span>{/snippet}
            {#snippet derecha()}el mismo elemento 3 veces o más en 180 días{/snippet}
            <div class="tabla-ancha">
              <table class="fija repiten">
                <colgroup>
                  <col /><col style:width="240px" /><col style:width="170px" /><col style:width="130px" /><col
                    style:width="130px"
                  />
                </colgroup>
                <thead><tr><th>Elemento</th><th>Máquina</th><th>Veces</th><th>Última</th><th></th></tr></thead>
                <tbody>
                  {#each visCand as c (`${c.activo_id}-${c.elemento_id}`)}
                    {@const el = partesElemento(c.elemento)}
                    <tr>
                      <td class="elemento"><strong>{el.nombre}</strong> <span class="muted">{el.donde}</span></td>
                      <td class="recorta">
                        <span class="codigo">{c.activo_codigo}</span> <span class="muted">{c.activo_nombre}</span>
                      </td>
                      <td>{@render veces(c.averias)}</td>
                      <td class="muted">{haceCuanto(c.ultima, hoy)}</td>
                      <td class="accion">
                        <button class="btn peq" type="button" onclick={() => analizar(c)}>
                          <Icono nombre="search-check" tamano={14} />Analizar
                        </button>
                      </td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
          </Grupo>
        {/if}
        {#each grupos as g (g.clave)}
          <Grupo
            nombre={g.nombre}
            n={g.elementos.length}
            plegado={plegados.plegado(g.clave)}
            alternar={() => plegados.alternar(g.clave)}
          >
            {#snippet cabeza()}<span class="chapa {g.tono}">{g.nombre}</span>{/snippet}
            {#if g.elementos.length}
              <div class="tabla-ancha">
                <table class="fija">
                  <colgroup>
                    <col /><col style:width="210px" /><col style:width="140px" /><col style:width="210px" /><col
                      style:width="150px"
                    /><col style:width="90px" />
                  </colgroup>
                  <thead>
                    <tr>
                      <th>Análisis</th><th>Máquina</th><th>Método</th><th>Progreso</th><th>Responsable</th><th>
                        Abierto
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {#each g.elementos as a (a.id)}
                      <tr>
                        <td class="nombre">
                          <a href={resolve('/mejora/[id]', { id: String(a.id) })}>{a.titulo}</a>
                        </td>
                        <td class="muted recorta">
                          {a.activo_codigo ? `${a.activo_codigo} · ${a.activo_nombre}` : 'Sin máquina'}
                        </td>
                        <td><span class="etiqueta">{NOMBRE_METODO[a.metodo]}</span></td>
                        <td>{@render progreso(a)}</td>
                        <td>{@render responsable(a.responsable_id, a.responsable)}</td>
                        <td class="muted">{diaMes(a.creado)}</td>
                      </tr>
                    {/each}
                  </tbody>
                </table>
              </div>
            {:else}
              <p class="vacio">
                {g.clave === 'abierto' ? 'No hay análisis abiertos.' : 'Todavía no se ha cerrado ningún análisis.'}
              </p>
            {/if}
          </Grupo>
        {/each}
      {/if}
    {:else}
      {@const visibles = acciones.filter(
        (x) =>
          (!maquina || accionDeMaquina(x.analisis_id, analisis, maquina)) &&
          `${x.titulo} ${x.analisis ?? ''} ${x.responsable ?? ''}`.toLowerCase().includes(q),
      )}
      {@const grupos = porGrupoAccion(visibles, hoy)}
      {@const cuenta = (c: string) => acciones.filter((x) => grupoAccion(x, hoy) === c).length}
      <p class="resumen">
        <span class:alerta={cuenta('vencida') > 0}>
          <b>{cuenta('vencida')}</b>
          {cuenta('vencida') === 1 ? 'vencida' : 'vencidas'}
        </span>
        <span><b>{cuenta('abierta')}</b> pendientes o en curso</span>
        <span><b>{cuenta('por_valorar')}</b> por valorar</span>
        {#if ef.valoradas}<span><b>{ef.eficaces} de {ef.valoradas}</b> han funcionado este año</span>{/if}
      </p>

      {#if nueva}
        <form class="nueva-accion" onsubmit={nuevaAccion}>
          <label class="campo crece">
            <span>Qué hay que hacer</span><input required maxlength="200" bind:value={a_titulo} />
          </label>
          <label class="campo">
            <span>Del análisis</span>
            <select bind:value={a_analisis}>
              <option value={0}>Ninguno (suelta)</option>
              {#each analisis.filter((a) => a.estado === 'abierto') as a (a.id)}<option value={a.id}>
                  {a.titulo}
                </option>{/each}
            </select>
          </label>
          {#await personas then l}
            <label class="campo">
              <span>Quién</span>
              <select bind:value={a_responsable}>
                <option value={0}>Sin indicar</option>
                {#each l as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
              </select>
            </label>
          {/await}
          <label class="campo"><span>Antes del</span><CampoFecha bind:value={a_fecha} /></label>
          <button class="btn primario" disabled={form.ocupado}>Añadir</button>
          <button class="btn sutil" type="button" onclick={() => (nueva = false)}>Cancelar</button>
        </form>
      {/if}
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}

      {#if vistaAcciones.valor === 'kanban'}
        <Kanban
          columnas={grupos
            .filter((g) => g.clave !== 'descartada')
            .map((g) => ({ nombre: g.nombre, tono: g.tono, elementos: g.elementos }))}
          clave={(x) => x.id}
          menu={menuAccion}
        >
          {#snippet tarjeta(x)}
            <div class="tarjeta-accion">
              {@render casilla(x)}
              <div>
                <p class="tarjeta-titulo">{x.titulo}</p>
                <div class="sub">{@render enlaceAnalisis(x)}</div>
              </div>
            </div>
            <div class="pie">
              {@render responsable(x.responsable_id, x.responsable)}
              {#if x.fecha_limite}
                <span class="muted" class:tarde={grupoAccion(x, hoy) === 'vencida'}>{diaMes(x.fecha_limite)}</span>
              {/if}
            </div>
            {#if x.estado === 'hecha'}<div class="pie">{@render eficacia(x)}</div>{/if}
          {/snippet}
        </Kanban>
      {:else}
        {#each grupos as g (g.clave)}
          {#if g.elementos.length || g.clave === 'abierta'}
            <Grupo
              nombre={g.nombre}
              n={g.elementos.length}
              plegado={plegadosAcciones.plegado(g.clave)}
              alternar={() => plegadosAcciones.alternar(g.clave)}
            >
              {#snippet cabeza()}<span class="chapa {g.tono}">{g.nombre}</span>{/snippet}
              {#if g.elementos.length}
                <div class="tabla-ancha">
                  <table class="fija">
                    <colgroup>
                      <col style:width="44px" /><col /><col style:width="240px" /><col style:width="150px" /><col
                        style:width="100px"
                      /><col style:width="190px" />
                    </colgroup>
                    <thead>
                      <tr>
                        <th></th><th>Acción</th><th>Análisis</th><th>Responsable</th><th>Antes del</th><th>
                          ¿Ha funcionado?
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {#each g.elementos as x (x.id)}
                        <tr use:menuContextual={() => menuAccion(x)}>
                          <td>{@render casilla(x)}</td>
                          <td class="nombre">
                            {x.titulo}
                            {#if x.estado === 'en_curso'}<span class="chapa aviso">En curso</span>{/if}
                          </td>
                          <td class="recorta">{@render enlaceAnalisis(x)}</td>
                          <td>{@render responsable(x.responsable_id, x.responsable)}</td>
                          <td class:tarde={g.clave === 'vencida'} class:muted={g.clave !== 'vencida'}>
                            {x.fecha_limite ? diaMes(x.fecha_limite) : '—'}
                          </td>
                          <td>{@render eficacia(x)}</td>
                        </tr>
                      {/each}
                    </tbody>
                  </table>
                </div>
              {:else}
                <p class="vacio">No hay acciones pendientes.</p>
              {/if}
            </Grupo>
          {/if}
        {/each}
      {/if}
    {/if}
  {/snippet}
</Cargando>

<style>
  .mias {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 14px;
    color: var(--muted);
  }
  .fija {
    table-layout: fixed;
    width: 100%;
  }
  .nombre a {
    color: var(--text);
    font-weight: 550;
    text-decoration: none;
  }
  .nombre a:hover {
    color: var(--accent);
  }
  .nombre .chapa {
    margin-left: 6px;
  }
  .elemento {
    white-space: normal;
  }
  .elemento strong {
    font-weight: 550;
    margin-right: 6px;
  }
  .recorta {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .repiten tbody tr {
    background: color-mix(in srgb, var(--danger) 5%, transparent);
  }
  .accion {
    text-align: right;
  }
  td {
    vertical-align: middle;
  }
  .persona {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    white-space: nowrap;
  }
  .progreso {
    display: grid;
    gap: 5px;
    font-size: 13px;
  }
  .barra {
    height: 5px;
    border-radius: 3px;
    background: var(--panel-2);
    position: relative;
    overflow: hidden;
  }
  .barra::after {
    content: '';
    position: absolute;
    inset: 0 auto 0 0;
    width: calc(var(--lleno) * 100%);
    background: var(--accent);
    border-radius: 3px;
  }
  .completo .barra::after {
    background: var(--ok);
  }
  .veces {
    display: inline-flex;
    align-items: center;
    gap: 3px;
  }
  .veces > span:not(.texto) {
    width: 7px;
    height: 16px;
    border-radius: 2px;
    background: var(--danger);
  }
  .veces .texto {
    margin-left: 6px;
    color: var(--muted);
    font-size: 13.5px;
  }
  .casilla {
    width: 18px;
    height: 18px;
    padding: 0;
    border: 1.5px solid var(--muted);
    border-radius: 4px;
    background: var(--hoja);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: #fff;
    cursor: pointer;
    flex: none;
  }
  .casilla.hecha {
    background: var(--ok);
    border-color: var(--ok);
  }
  .casilla.descartada {
    border-style: dashed;
  }
  .casilla:disabled {
    cursor: default;
  }
  .analisis {
    font-weight: 450;
    color: var(--muted);
    text-decoration: none;
    font-size: 13.5px;
  }
  .analisis:hover {
    color: var(--accent);
  }
  .tarde {
    color: var(--danger);
    font-weight: 550;
  }
  .valorar {
    gap: 6px;
    flex-wrap: nowrap;
  }
  .vacio {
    color: var(--muted);
    font-size: 13.5px;
    margin: 0 0 0 28px;
  }
  .nueva-accion {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    align-items: end;
    padding: 12px 0 16px;
    margin-bottom: 12px;
    border-bottom: 1px solid var(--border);
  }
  .crece {
    flex: 1 1 260px;
  }
  .tarjeta-cabeza {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }
  .tarjeta-titulo {
    display: block;
    margin: 6px 0 8px;
    font-weight: 550;
    color: var(--text);
    text-decoration: none;
  }
  .tarjeta-accion {
    display: flex;
    gap: 10px;
    align-items: flex-start;
  }
  .tarjeta-accion .tarjeta-titulo {
    margin: 0 0 2px;
  }
  .sub {
    margin-bottom: 6px;
  }
  .pie {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    margin-top: 8px;
    font-size: 13px;
  }
</style>
