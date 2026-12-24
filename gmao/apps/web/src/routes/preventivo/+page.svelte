<script lang="ts">
  import PaginaFormulario from '#lib/ui/PaginaFormulario.svelte';
  import { PaginaAlta } from '#lib/ui/pagina-alta.svelte.ts';
  import { menuContextual } from '#lib/ui/clic-derecho.ts';
  import type { EntradaMenu } from '#lib/ui/menu.svelte.ts';
  import { copiar } from '#lib/ui/portapapeles.ts';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import FormPunto from '#lib/features/preventivo/FormPunto.svelte';
  import Reglamentario from '#lib/features/preventivo/Reglamentario.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { diaCorto, hoyTexto } from '#lib/features/ordenes/lista.ts';
  import { NIVELES } from '#lib/features/preventivo/etiquetas.ts';
  import {
    grupoDe,
    mesesDelAnio,
    porMaquina,
    porVencimiento,
    relativo,
    diasHasta,
    frecuenciaTexto,
  } from '#lib/features/preventivo/planes.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import SelectorMaestro from '#lib/features/maestros/SelectorMaestro.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import CabeceraColumna from '#lib/ui/CabeceraColumna.svelte';
  import FiltrosColumnas from '#lib/ui/FiltrosColumnas.svelte';
  import { ListaColumnas } from '#lib/ui/columnas.svelte.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { numero } from '#lib/ui/formato.ts';
  import Grupo from '#lib/ui/Grupo.svelte';
  import Interruptor from '#lib/ui/Interruptor.svelte';
  import { Plegados, Recordado } from '#lib/ui/recordar.svelte.ts';
  import SelectorVista from '#lib/ui/SelectorVista.svelte';
  import Tendencia from '#lib/ui/Tendencia.svelte';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Mantenimiento preventivo según la UNE-EN 13306:2018, que lo divide en dos:
   * - Sistemático (predeterminado, 7.3): planes por calendario (cada N días) o por uso (cada N horas de máquina).
   * - Basado en la condición (7.4): puntos de medida con umbrales de alerta y alarma. Su variante predictiva (7.5)
   *   extrapola la tendencia de las medidas y crea la orden antes de que se llegue a la alarma.
   * Cada hora el servidor crea las órdenes que tocan; aquí también se puede pedir en el momento.
   * Pestañas: sistemático (lista por vencimiento, plan anual o por máquina), por condición e inspecciones obligatorias.
   * Las gamas están en Procedimientos y las rondas, en su propia página.
   */
  const sesion = leerSesion();
  const gestiona = sesion.puede('preventivo.gestionar');
  const mide = sesion.puede('preventivo.medir');
  const PESTANAS = [
    { valor: 'sistematico', nombre: 'Sistemático', icono: 'planes' },
    { valor: 'condicion', nombre: 'Por condición', icono: 'activity' },
    { valor: 'reglamentario', nombre: 'Inspecciones obligatorias', icono: 'shield-check' },
  ] as const;
  type Pestana = (typeof PESTANAS)[number]['valor'];
  const pedida = page.url.searchParams.get('vista');
  let pestana = $state<Pestana>(PESTANAS.find((x) => x.valor === pedida)?.valor ?? 'sistematico');

  const VISTAS = [
    { valor: 'lista', nombre: 'Lista', icono: 'list' },
    { valor: 'anual', nombre: 'Plan anual', icono: 'calendar' },
    { valor: 'maquina', nombre: 'Por máquina', icono: 'activos' },
  ] as const;
  type Vista = (typeof VISTAS)[number]['valor'];
  const vista = new Recordado<Vista>(
    'planes.vista',
    'lista',
    VISTAS.map((v) => v.valor),
  );
  const plegados = new Plegados('planes', ['sin_uso']);
  const hoy = hoyTexto();
  const anio = Number(hoy.slice(0, 4));
  const mesActual = Number(hoy.slice(5, 7)) - 1;
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  // La búsqueda general llega con ?buscar=<título> o con ?nueva=1 para crear un plan.
  let buscar = $state(page.url.searchParams.get('buscar') ?? '');
  let maquina = $state(0);
  /** Lo que se busca: el título del plan o del punto, y el código o el nombre de la máquina. */
  function pasa(x: { activo_id: number; activo_codigo: string; activo_nombre: string }, titulo: string) {
    const t = buscar.trim().toLowerCase();
    return (
      (!maquina || x.activo_id === maquina) &&
      (!t || `${titulo} ${x.activo_codigo} ${x.activo_nombre}`.toLowerCase().includes(t))
    );
  }
  let version = $state(0);
  const planes = $derived.by(() => {
    void version;
    return api('GET', '/api/planes').then((l) => l.filter((p) => !p.tipo_inspeccion));
  });
  const gamas = gestiona
    ? api('GET', '/api/gamas')
        .then((l) => l.filter((g) => g.activo))
        .catch(() => [])
    : Promise.resolve([]);
  const puntos = $derived.by(() => {
    void version;
    return pestana === 'condicion' ? api('GET', '/api/puntos') : Promise.resolve([]);
  });
  const activos = api('GET', '/api/activos');
  type Plan = Awaited<typeof planes>[number];

  // La frecuencia se compara en días; las de horas de uso no se pueden pasar a días y van detrás, por sus horas.
  const DIAS_FRECUENCIA = { dias: 1, meses: 365 / 12, horas: 1 };
  const columnas = new ListaColumnas<Plan>('planes', {
    plan: { nombre: 'Plan', valor: (p) => p.titulo, etiquetas: (p) => `${p.activo_codigo} ${p.activo_nombre}` },
    frecuencia: {
      nombre: 'Frecuencia',
      valor: (p) => (p.frecuencia_tipo === 'horas' ? 1e6 : 0) + p.frecuencia_valor * DIAS_FRECUENCIA[p.frecuencia_tipo],
      etiquetas: (p) => frecuenciaTexto(p),
      porValor: true,
      sentidos: ['La más frecuente primero', 'La menos frecuente primero'],
    },
    ultima: {
      nombre: 'Última vez',
      tipo: 'fecha',
      valor: (p) => (p.frecuencia_tipo === 'horas' ? null : p.ultima_fecha),
    },
    proxima: { nombre: 'Próxima', tipo: 'fecha', valor: (p) => p.proxima_fecha },
    gama: { nombre: 'Gama', valor: (p) => p.gama, etiquetas: (p) => p.gama || 'Sin gama' },
    uso: { nombre: 'En uso', valor: (p) => (p.activo ? 'En uso' : 'Parado') },
  });

  /** El plan tal como está, como lo pide el servidor. */
  const cuerpoDe = (p: Plan) => ({
    titulo: p.titulo,
    instrucciones: p.instrucciones,
    especialidad: p.especialidad,
    frecuencia_tipo: p.frecuencia_tipo,
    frecuencia_valor: p.frecuencia_valor,
    activo: Boolean(p.activo),
    ...(p.gama_id ? { gama_id: p.gama_id } : {}),
    ...(p.proveedor_id ? { proveedor_id: p.proveedor_id } : {}),
  });

  /** Poner un plan en uso o dejarlo parado, sin tocar lo demás. */
  async function enUso(p: Plan, activo: boolean) {
    const params = { id: p.id };
    const antes = cuerpoDe(p);
    try {
      await api('PUT', '/api/planes/{id}', { params, body: { ...antes, activo } });
      avisos.hecho(
        activo ? 'Plan en uso' : 'Plan parado',
        () => api('PUT', '/api/planes/{id}', { params, body: antes }),
        () => version++,
      );
      version++;
    } catch (e) {
      avisos.error(e instanceof Error ? e.message : 'No se ha podido');
    }
  }

  let especialidad = $state('');
  const nuevoPunto = new PaginaAlta('punto');

  // Medida rápida desde la lista.
  let midiendo = $state(0);
  let valor = $state<number | null>(null);
  const formMedida = new EstadoForm();
  function medir(e: SubmitEvent, id: number) {
    e.preventDefault();
    void formMedida.run(async () => {
      const r = await api('POST', '/api/puntos/{id}/lecturas', { params: { id }, body: { valor: valor ?? 0 } });
      avisos.ok(
        r.orden_id
          ? `Medida guardada: ${NIVELES[r.nivel].nombre.toLowerCase()}. Se ha creado la orden ${r.orden_id}`
          : `Medida guardada: ${NIVELES[r.nivel].nombre.toLowerCase()}`,
      );
      midiendo = 0;
      valor = null;
      version++;
    });
  }

  const nuevo = new PaginaAlta('plan', page.url.searchParams.get('nueva') === '1' && gestiona);
  let activo_id = $state(0);
  let titulo = $state('');
  let instrucciones = $state('');
  let frecuencia_tipo = $state<'dias' | 'meses' | 'horas'>('dias');
  let frecuencia_valor = $state<number | null>(null);
  let gama_id = $state(0);
  const form = new EstadoForm();

  function crear(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/planes', {
        body: {
          activo_id,
          titulo: titulo.trim(),
          instrucciones,
          frecuencia_tipo,
          frecuencia_valor: frecuencia_valor ?? 0,
          especialidad,
          ...(gama_id ? { gama_id } : {}),
        },
      });
      avisos.ok('Plan creado');
      nuevo.cerrar();
      titulo = '';
      instrucciones = '';
      version++;
    });
  }

  async function duplicar(p: Plan) {
    try {
      await api('POST', '/api/planes', {
        body: {
          activo_id: p.activo_id,
          titulo: `${p.titulo} (copia)`,
          instrucciones: p.instrucciones,
          frecuencia_tipo: p.frecuencia_tipo,
          frecuencia_valor: p.frecuencia_valor,
          especialidad: p.especialidad,
          ...(p.gama_id ? { gama_id: p.gama_id } : {}),
        },
      });
      avisos.ok('Plan duplicado');
      version++;
    } catch (e) {
      avisos.error(e instanceof Error ? e.message : 'No se ha podido');
    }
  }

  async function ordenAhora(p: Plan) {
    try {
      const { id } = await api('POST', '/api/planes/{id}/orden', { params: { id: p.id } });
      avisos.ok(`Creada la orden ${id}`);
      version++;
    } catch (e) {
      avisos.error(e instanceof Error ? e.message : 'No se ha podido');
    }
  }
  async function saltar(p: Plan) {
    try {
      const r = await api('POST', '/api/planes/{id}/saltar', { params: { id: p.id } });
      const texto = r.proxima_fecha
        ? `La próxima pasa al ${diaCorto(r.proxima_fecha)}`
        : `La próxima pasa a las ${numero(r.proximas_horas)} h`;
      // El servidor no deja un plan sin última vez: si aún no tenía ninguna, no se puede volver a ese punto.
      const { ultima_fecha, ultimas_horas } = p;
      const vuelta =
        p.frecuencia_tipo === 'horas'
          ? ultimas_horas !== null && { ultimas_horas }
          : ultima_fecha !== null && { ultima_fecha };
      if (vuelta)
        avisos.hecho(
          texto,
          () => api('PUT', '/api/planes/{id}', { params: { id: p.id }, body: { ...cuerpoDe(p), ...vuelta } }),
          () => version++,
        );
      else avisos.ok(texto);
      version++;
    } catch (e) {
      avisos.error(e instanceof Error ? e.message : 'No se ha podido');
    }
  }
  const irA = (ruta: string) =>
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- las rutas salen de resolve()
    void goto(ruta);
  /** El clic derecho de un plan: su máquina y su orden abierta, ponerlo en uso o pararlo, duplicarlo y generar. */
  const menuPlan = (p: Plan): EntradaMenu[] => [
    { titulo: p.titulo },
    {
      texto: 'Ver la máquina',
      icono: 'activos',
      hacer: () => irA(resolve('/activos/[id]', { id: String(p.activo_id) })),
    },
    p.orden_abierta && {
      texto: `Abrir la orden ${p.orden_abierta}`,
      icono: 'ordenes',
      hacer: () => irA(resolve('/ordenes/[id]', { id: String(p.orden_abierta) })),
    },
    'raya',
    gestiona && {
      texto: p.activo ? 'Parar el plan' : 'Poner en uso',
      icono: p.activo ? 'circle-pause' : 'circle-play',
      hacer: () => enUso(p, !p.activo),
    },
    gestiona &&
      p.activo &&
      !p.orden_abierta && { texto: 'Generar la orden ahora', icono: 'plus', hacer: () => ordenAhora(p) },
    gestiona && !p.orden_abierta && { texto: 'Saltar esta vez', icono: 'arrow-right', hacer: () => saltar(p) },
    gestiona && { texto: 'Duplicar', icono: 'copy', hacer: () => duplicar(p) },
    gestiona && { texto: 'Generar las órdenes que tocan', icono: 'refresh-cw', hacer: generar },
    'raya',
    { texto: 'Copiar el título', icono: 'copy', hacer: () => copiar(p.titulo, 'Título copiado') },
  ];
  type Punto = Awaited<typeof puntos>[number];
  const columnasPuntos = new ListaColumnas<Punto>('puntos', {
    punto: {
      nombre: 'Punto de medida',
      valor: (p) => p.nombre,
      etiquetas: (p) => `${p.activo_codigo} ${p.activo_nombre}`,
    },
    ultima: { nombre: 'Última medida', tipo: 'fecha', valor: (p) => p.ultima_fecha },
    estado: { nombre: 'Estado', valor: (p) => NIVELES[p.nivel].nombre },
    alarma: { nombre: 'Alarma prevista', tipo: 'fecha', valor: (p) => p.fecha_alarma_prevista },
    proxima: {
      nombre: 'Próxima medida',
      tipo: 'fecha',
      valor: (p) => p.proxima_medida,
    },
  });
  const menuPunto = (p: Punto): EntradaMenu[] => [
    { titulo: p.nombre },
    {
      texto: 'Abrir',
      icono: 'arrow-right',
      hacer: () => irA(resolve('/preventivo/puntos/[id]', { id: String(p.id) })),
    },
    mide &&
      p.activo && {
        texto: 'Apuntar una medida',
        icono: 'pencil',
        hacer: () => {
          midiendo = p.id;
          valor = null;
        },
      },
    {
      texto: 'Ver la máquina',
      icono: 'activos',
      hacer: () => irA(resolve('/activos/[id]', { id: String(p.activo_id) })),
    },
    p.orden_abierta && {
      texto: `Abrir la orden ${p.orden_abierta}`,
      icono: 'ordenes',
      hacer: () => irA(resolve('/ordenes/[id]', { id: String(p.orden_abierta) })),
    },
  ];

  async function generar() {
    const r = await api('POST', '/api/planes/generar');
    avisos.ok(
      r.creadas
        ? `Creadas ${r.creadas} órdenes: ${r.sistematicas} sistemáticas y ${r.condicionales} por condición`
        : 'No toca ninguna todavía',
    );
    version++;
  }
</script>

{#if nuevo.abierta}
  <PaginaFormulario
    icono="planes"
    seccion="Planes de mantenimiento"
    titulo="Nuevo plan"
    accion="Crear plan"
    ocupado={form.ocupado}
    error={form.error}
    onsubmit={crear}
    alCancelar={() => nuevo.cerrar()}
  >
    {#snippet cabeza()}
      <input
        class="nombre-ficha"
        required
        maxlength="160"
        placeholder="Qué hay que hacer"
        aria-label="Qué hay que hacer"
        bind:value={titulo}
      />
    {/snippet}
    <h2 class="doc-seccion"><Icono nombre="list-checks" tamano={17} />Trabajo</h2>
    <label class="campo">
      <span><Icono nombre="activos" tamano={16} />Máquina</span>
      <select required bind:value={activo_id}>
        <option value={0} disabled>Elige…</option>
        {#await activos then lista}
          {#each lista as a (a.id)}<option value={a.id}>{a.codigo} · {a.nombre}</option>{/each}
        {/await}
      </select>
    </label>
    {#await gamas then lista}
      {#if lista.length}
        <label class="campo">
          <span><Icono nombre="list-checks" tamano={16} />Gama</span>
          <select bind:value={gama_id}>
            <option value={0}>Sin gama</option>
            {#each lista as g (g.id)}<option value={g.id}>{g.codigo} · {g.nombre}</option>{/each}
          </select><small class="muted">Pone los pasos, las horas y los repuestos de cada orden.</small>
        </label>
      {/if}
    {/await}
    <label class="campo">
      <span><Icono nombre="wrench" tamano={16} />Especialidad</span>
      <SelectorMaestro lista="especialidades" vacio="Cualquiera" bind:valor={especialidad} />
    </label>
    <label class="campo">
      <span><Icono nombre="list-checks" tamano={16} />Instrucciones</span><textarea
        placeholder="Añadir"
        bind:value={instrucciones}></textarea>
    </label>
    {#snippet lado()}
      <h2 class="doc-seccion"><Icono nombre="calendar" tamano={17} />Cuándo</h2>
      <div class="hoja-campos">
        <div class="campo">
          <span><Icono nombre="timer" tamano={16} />Cada</span>
          <span class="fila">
            <input
              aria-label="Cada cuánto"
              placeholder="Cuánto"
              type="number"
              min="1"
              required
              bind:value={frecuencia_valor}
            />
            <select aria-label="Unidad de tiempo" bind:value={frecuencia_tipo}>
              <option value="dias">días</option>
              <option value="meses">meses</option>
              <option value="horas">horas de uso</option>
            </select>
          </span>
        </div>
      </div>
    {/snippet}
  </PaginaFormulario>
{:else if nuevoPunto.abierta}
  <FormPunto
    alGuardar={(id) => goto(resolve('/preventivo/puntos/[id]', { id: String(id) }), { replace: true })}
    alCancelar={() => nuevoPunto.cerrar()}
  />
{:else}
  <div class="cabecera">
    <h1>Planes de mantenimiento</h1>
    {#if pestana === 'sistematico'}
      <SelectorVista opciones={VISTAS} valor={vista.valor} cambiar={(v) => vista.poner(v)} />
    {/if}
    <div class="herramientas">
      <input type="search" placeholder="Buscar" aria-label="Buscar plan o máquina" bind:value={buscar} />
      {#await activos then lista}
        <select bind:value={maquina} aria-label="Máquina">
          <option value={0}>Todas las máquinas</option>
          {#each lista as a (a.id)}<option value={a.id}>{a.codigo} · {a.nombre}</option>{/each}
        </select>
      {/await}
      {#if gestiona}
        <button class="btn" type="button" onclick={generar}>
          <Icono nombre="refresh-cw" tamano={15} />Generar las que tocan
        </button>
        {#if pestana === 'sistematico'}
          <button class="btn primario" type="button" onclick={() => nuevo.abrir()}>
            <Icono nombre="plus" tamano={15} />Nuevo plan
          </button>
        {:else if pestana === 'condicion'}
          <button class="btn primario" type="button" onclick={() => nuevoPunto.abrir()}>
            <Icono nombre="plus" tamano={15} />Nuevo punto de medida
          </button>
        {/if}
      {/if}
    </div>
  </div>

  <div class="pestanas" role="group" aria-label="Tipo de plan">
    {#each PESTANAS as t (t.valor)}
      <button type="button" aria-pressed={pestana === t.valor} onclick={() => (pestana = t.valor)}>
        <Icono nombre={t.icono} tamano={15} />{t.nombre}
      </button>
    {/each}
  </div>

  {#snippet filaPlan(p: Plan)}
    <tr class:parado={!p.activo} use:menuContextual={() => menuPlan(p)}>
      <td class="titulo">
        {p.titulo}
        <span class="sub">
          <a href={resolve('/activos/[id]', { id: String(p.activo_id) })}>{p.activo_codigo}</a> · {p.activo_nombre}
          {#if p.orden_abierta}
            · <a href={resolve('/ordenes/[id]', { id: String(p.orden_abierta) })}>orden {p.orden_abierta} abierta</a>
          {/if}
        </span>
      </td>
      <td class="frecuencia">
        <Icono nombre="repeat" tamano={14} />{frecuenciaTexto(p)}
      </td>
      <td>{p.frecuencia_tipo === 'horas' ? `${numero(p.ultimas_horas)} h` : diaCorto(p.ultima_fecha)}</td>
      <td class:tarde={p.activo && p.vencido}>
        {#if p.proxima_fecha}
          {diaCorto(p.proxima_fecha)}<span class="sub">{relativo(p.proxima_fecha, hoy)}</span>
        {:else}
          a las {numero(p.proximas_horas)} h<span class="sub">ahora {numero(p.horas_uso)} h</span>
        {/if}
      </td>
      <td>
        {#if p.gama}<span class="etiqueta"><Icono nombre="list-checks" tamano={13} />{p.gama}</span>{:else}—{/if}
      </td>
      <td>
        <Interruptor
          marcado={Boolean(p.activo)}
          etiqueta="En uso"
          disabled={!gestiona}
          cambiar={(v) => void enUso(p, v)}
        />
      </td>
    </tr>
  {/snippet}

  {#snippet tablaPlanes(lista: Plan[])}
    <div class="tabla-ancha">
      <table class="fija">
        <colgroup>
          <col /><col style:width="170px" /><col style:width="125px" /><col style:width="120px" /><col
            style:width="150px"
          /><col style:width="100px" />
        </colgroup>
        <thead>
          <tr>
            <th aria-sort={columnas.sentido('plan')}><CabeceraColumna lista={columnas} columna="plan" /></th><th
              aria-sort={columnas.sentido('frecuencia')}
            >
              <CabeceraColumna lista={columnas} columna="frecuencia" />
            </th><th aria-sort={columnas.sentido('ultima')}>
              <CabeceraColumna lista={columnas} columna="ultima" />
            </th><th aria-sort={columnas.sentido('proxima')}>
              <CabeceraColumna lista={columnas} columna="proxima" />
            </th><th aria-sort={columnas.sentido('gama')}><CabeceraColumna lista={columnas} columna="gama" /></th><th
              aria-sort={columnas.sentido('uso')}
            >
              <CabeceraColumna lista={columnas} columna="uso" />
            </th>
          </tr>
        </thead>
        <tbody>
          {#each columnas.ordenar(lista) as p (p.id)}{@render filaPlan(p)}{/each}
        </tbody>
      </table>
    </div>
  {/snippet}

  {#if pestana === 'sistematico'}
    <Cargando promesa={planes}>
      {#snippet children(todos)}
        {@const coinciden = todos.filter((p) => pasa(p, p.titulo))}
        {@const lista = columnas.filtrar(coinciden)}
        {@const usados = todos.filter((p) => p.activo)}
        <p class="resumen">
          <span class:alerta={usados.some((p) => p.vencido)}>
            <b>{usados.filter((p) => p.vencido).length}</b> vencidos
          </span>
          <span><b>{usados.filter((p) => grupoDe(p, hoy) === 'semana').length}</b> esta semana</span>
          <span><b>{usados.length}</b> planes en uso</span>
        </p>
        <FiltrosColumnas lista={columnas} filas={coinciden} />
        {#if lista.length === 0}
          <p class="muted vacio">{todos.length ? 'Ningún plan con estos filtros.' : 'No hay planes todavía.'}</p>
        {:else if vista.valor === 'lista'}
          {#each porVencimiento(lista, hoy) as g (g.clave)}
            <Grupo
              nombre={g.nombre}
              n={g.planes.length}
              plegado={plegados.plegado(g.clave)}
              alternar={() => plegados.alternar(g.clave)}
            >
              {#snippet cabeza()}<span class="chapa {g.tono}">{g.nombre}</span>{/snippet}
              {@render tablaPlanes(g.planes)}
            </Grupo>
          {/each}
        {:else if vista.valor === 'maquina'}
          {#each porMaquina(lista) as grupo (grupo[0]!.activo_id)}
            {@const a = grupo[0]!}
            <Grupo
              nombre="{a.activo_codigo} {a.activo_nombre}"
              n={grupo.length}
              plegado={plegados.plegado(`m${a.activo_id}`)}
              alternar={() => plegados.alternar(`m${a.activo_id}`)}
            >
              {#snippet cabeza()}
                <span class="maquina">
                  <span class="icono"><Icono nombre="activos" tamano={15} /></span>
                  <b>{a.activo_codigo}</b>
                  <span class="muted">{a.activo_nombre}</span>
                </span>
              {/snippet}
              {@render tablaPlanes(grupo)}
            </Grupo>
          {/each}
        {:else}
          <div class="tabla-ancha">
            <table class="fija anual">
              <colgroup>
                <col />
                {#each MESES as m (m)}<col style:width="58px" />{/each}
              </colgroup>
              <thead>
                <tr>
                  <th>Plan · {anio}</th>
                  {#each MESES as m, i (m)}<th class="mes" class:actual={i === mesActual}>{m}</th>{/each}
                </tr>
              </thead>
              <tbody>
                {#each lista.filter((p) => p.activo) as p (p.id)}
                  <tr>
                    <td class="titulo">
                      {p.titulo}
                      <span class="sub">
                        {p.activo_codigo} · {frecuenciaTexto(p)}
                      </span>
                    </td>
                    {#each mesesDelAnio(p, anio, hoy) as m, i (i)}
                      {@const veces = m.hechas + m.previstas + (m.vencida ? 1 : 0)}
                      {@const tono = m.vencida ? 'vencido' : m.previstas ? 'previsto' : 'hecho'}
                      <td class="mes" class:actual={i === mesActual}>
                        {#if veces > 1}
                          <span class="veces {tono}">×{veces}</span>
                        {:else if veces === 1}
                          <span
                            class="punto {tono}"
                            title={tono === 'hecho' ? 'Hecho' : tono === 'previsto' ? 'Previsto' : 'Vencido'}
                          ></span>
                        {/if}
                      </td>
                    {/each}
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
          <p class="leyenda">
            <span><span class="punto hecho"></span>Hecho</span>
            <span><span class="punto previsto"></span>Previsto</span>
            <span><span class="punto vencido"></span>Vencido</span>
            <span><span class="veces previsto">×4</span>Varias veces al mes</span>
            <span class="muted">Los planes por horas de uso solo enseñan las veces hechas.</span>
          </p>
        {/if}
      {/snippet}
    </Cargando>
  {:else if pestana === 'reglamentario'}
    <Reglamentario {gestiona} {version} alCambiar={() => version++} />
  {:else}
    <Cargando promesa={puntos}>
      {#snippet children(todos)}
        {@const enUsoP = todos.filter((p) => p.activo)}
        {@const coinciden = todos.filter((p) => pasa(p, p.nombre))}
        {@const lista = columnasPuntos.ordenar(columnasPuntos.filtrar(coinciden))}
        <p class="resumen">
          <span class:alerta={enUsoP.some((p) => p.nivel === 'alerta')}>
            <b>{enUsoP.filter((p) => p.nivel === 'alerta').length}</b> en alerta
          </span>
          <span class:alerta={enUsoP.some((p) => p.nivel === 'alarma')}>
            <b>{enUsoP.filter((p) => p.nivel === 'alarma').length}</b> en alarma
          </span>
          <span class:alerta={enUsoP.some((p) => p.fecha_alarma_prevista)}>
            <b>{enUsoP.filter((p) => p.fecha_alarma_prevista).length}</b> con alarma prevista
          </span>
          <span><b>{enUsoP.filter((p) => p.toca_medir).length}</b> toca medir</span>
        </p>
        <FiltrosColumnas lista={columnasPuntos} filas={coinciden} />
        <div class="tabla-ancha">
          <table class="fija">
            <colgroup>
              <col /><col style:width="145px" /><col style:width="190px" /><col style:width="120px" /><col
                style:width="155px"
              /><col style:width="190px" />
            </colgroup>
            <thead>
              <tr>
                <th aria-sort={columnasPuntos.sentido('punto')}>
                  <CabeceraColumna lista={columnasPuntos} columna="punto" />
                </th><th aria-sort={columnasPuntos.sentido('ultima')}>
                  <CabeceraColumna lista={columnasPuntos} columna="ultima" />
                </th><th>Tendencia</th><th aria-sort={columnasPuntos.sentido('estado')}>
                  <CabeceraColumna lista={columnasPuntos} columna="estado" />
                </th><th aria-sort={columnasPuntos.sentido('alarma')}>
                  <CabeceraColumna lista={columnasPuntos} columna="alarma" />
                </th>
                <th aria-sort={columnasPuntos.sentido('proxima')}>
                  <CabeceraColumna lista={columnasPuntos} columna="proxima" />
                </th>
              </tr>
            </thead>
            <tbody>
              {#each lista as p (p.id)}
                <tr class:parado={!p.activo} use:menuContextual={() => menuPunto(p)}>
                  <td class="titulo">
                    <a class="nombre" href={resolve('/preventivo/puntos/[id]', { id: String(p.id) })}>{p.nombre}</a>
                    <span class="sub">
                      {p.activo_codigo}{p.elemento ? ` · ${p.elemento}` : ''} ·
                      {p.valor_alerta === null ? '' : `alerta ${numero(p.valor_alerta)} / `}alarma {numero(
                        p.valor_alarma,
                      )}
                      {p.unidad}
                    </span>
                  </td>
                  <td>
                    {#if p.ultimo_valor === null}—{:else}
                      <b>{numero(p.ultimo_valor)}</b> <span class="muted">{p.unidad}</span>
                      <span class="sub">{diaCorto(p.ultima_fecha)}</span>
                    {/if}
                  </td>
                  <td>
                    <Tendencia valores={p.ultimas_medidas ?? []} alerta={p.valor_alerta} alarma={p.valor_alarma} />
                  </td>
                  <td>
                    <span class="chapa {NIVELES[p.nivel].tono}">{NIVELES[p.nivel].nombre}</span>
                    {#if p.orden_abierta}
                      <span class="sub">
                        <a href={resolve('/ordenes/[id]', { id: String(p.orden_abierta) })}>orden {p.orden_abierta}</a>
                      </span>
                    {/if}
                  </td>
                  <td class:tarde={p.fecha_alarma_prevista && diasHasta(p.fecha_alarma_prevista, hoy) <= 90}>
                    {p.fecha_alarma_prevista ? `≈ ${diaCorto(p.fecha_alarma_prevista)}` : '—'}
                  </td>
                  <td>
                    <span class="fila medir">
                      {#if p.toca_medir}<span class="chapa aviso">Toca</span>{:else}{diaCorto(p.proxima_medida)}{/if}
                      {#if mide && p.activo}
                        {#if midiendo === p.id}
                          <form class="fila medida" onsubmit={(e) => medir(e, p.id)}>
                            <input
                              type="number"
                              step="any"
                              required
                              aria-label="Valor en {p.unidad}"
                              bind:value={valor}
                            />
                            <span class="muted">{p.unidad}</span>
                            <button class="btn primario" disabled={formMedida.ocupado}>Guardar</button>
                            <button class="btn sutil" type="button" onclick={() => (midiendo = 0)}>Cancelar</button>
                          </form>
                        {:else}
                          <button
                            class="btn sutil"
                            type="button"
                            onclick={() => {
                              midiendo = p.id;
                              valor = null;
                            }}
                          >
                            Medir
                          </button>
                        {/if}
                      {/if}
                    </span>
                  </td>
                </tr>
              {:else}
                <tr>
                  <td colspan="6" class="muted">
                    {todos.length ? 'Ningún punto con estos filtros.' : 'No hay puntos de medida todavía.'}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        {#if formMedida.error}<p class="error" role="alert">{formMedida.error}</p>{/if}
        <p class="muted nota">
          Al pasar el umbral de alarma se crea una orden de preventivo condicional. Con tres medidas o más se ajusta una
          recta por mínimos cuadrados (ISO 13381-1:2015, extrapolación de tendencia): si llegará a la alarma antes de la
          antelación fijada, se crea una orden de preventivo predictivo. La tendencia enseña las seis últimas medidas
          desde el último mantenimiento.
        </p>
      {/snippet}
    </Cargando>
  {/if}
{/if}

<style>
  .vacio {
    text-align: center;
    padding: 32px 0;
  }
  .fija {
    table-layout: fixed;
  }
  .titulo {
    white-space: normal;
    font-weight: 550;
  }
  .titulo .sub,
  .titulo .nombre {
    font-weight: 450;
  }
  .titulo .nombre {
    color: var(--text);
    font-weight: 550;
  }
  .frecuencia {
    white-space: nowrap;
    color: var(--muted);
  }
  .frecuencia :global(svg) {
    vertical-align: -2px;
    margin-right: 6px;
  }
  .tarde {
    color: var(--danger);
    font-weight: 600;
  }
  .tarde .sub {
    color: var(--danger);
  }
  .parado td {
    color: var(--muted);
  }
  .maquina {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 14.5px;
  }
  .maquina .icono {
    display: inline-flex;
    padding: 4px;
    border-radius: 6px;
    background: var(--panel-2);
    color: var(--muted);
  }
  .anual .mes {
    text-align: center;
    padding-left: 0;
    padding-right: 0;
    border-left: 1px solid var(--border);
  }
  .anual .actual {
    background: color-mix(in srgb, var(--accent-soft) 45%, transparent);
  }
  .punto {
    display: inline-block;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    vertical-align: middle;
  }
  .veces {
    display: inline-block;
    font-size: 11px;
    font-weight: 600;
    border-radius: 5px;
    padding: 0 5px;
    color: var(--accent-text);
  }
  .hecho {
    background: var(--ok);
  }
  .previsto {
    background: var(--accent);
  }
  .vencido {
    background: var(--danger);
  }
  .leyenda {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 18px;
    font-size: 13px;
    margin: 10px 0;
  }
  .leyenda > span {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .medir {
    gap: 8px;
    flex-wrap: nowrap;
  }
  .medida input {
    width: 80px;
  }
  .nota {
    font-size: 13px;
  }
</style>
