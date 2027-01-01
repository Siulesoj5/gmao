<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import EditorCorrespondencia from '#lib/features/importar/EditorCorrespondencia.svelte';
  import CabeceraMaestros from '#lib/features/maestros/CabeceraMaestros.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import Interruptor from '#lib/ui/Interruptor.svelte';
  import SelectorVista from '#lib/ui/SelectorVista.svelte';
  import { filaDeMaquina, filaDeRepuesto } from '#lib/features/importar/los-que-hay.ts';
  import { aObjetos, type Celda, leerCsv, leerXlsx, textoDeCsv } from '#lib/features/importar/hoja.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { descargarCsv, fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Cargar muchas máquinas, repuestos, planes de mantenimiento o personas de una vez desde Excel (.xlsx) o CSV. Primero se simula: se comprueba todo y se
   * enseña el informe previo fila a fila, con la clase de cada problema (dato, duplicado o valor que no existe). Solo
   * si no hay ninguno se crean (o todas o ninguna), y después se concilia: se vuelve a buscar cada ficha creada. Las columnas de desplegable
   * (ubicación, clase, familia, proveedor) tienen que existir ya: así la carga no inventa ubicaciones nuevas.
   */
  const sesion = leerSesion();
  type Tipo = 'activos' | 'repuestos' | 'planes' | 'personas';
  const PLANTILLAS: Record<
    Tipo,
    { columnas: string[]; ejemplo: (string | number)[]; fechas: string[]; nombre: string }
  > = {
    activos: {
      nombre: 'máquinas',
      columnas: [
        'codigo',
        'nombre',
        'clase',
        'ubicacion',
        'criticidad',
        'fabricante',
        'modelo',
        'anio',
        'numero_serie',
        'fecha_puesta_servicio',
        'valor_reposicion',
        'ciclo_ideal_s',
        'notas',
        'titularidad',
        'fecha_compra',
        'coste_compra',
        'serie_motivo',
      ],
      ejemplo: [
        'TOR-02',
        'Torno paralelo',
        'TOR',
        'Nave 1',
        'B',
        'Pinacho',
        'S90/200',
        2012,
        '',
        '2012-09-01',
        35000,
        45,
        '',
      ],
      fechas: ['fecha_puesta_servicio'],
    },
    repuestos: {
      nombre: 'repuestos',
      columnas: [
        'codigo',
        'descripcion',
        'clase',
        'familia',
        'unidad',
        'fabricante',
        'referencia_fabricante',
        'proveedor',
        'referencia_proveedor',
        'precio',
        'stock_minimo',
        'stock_maximo',
        'punto_pedido',
        'critico',
        'notas',
        'parecido_motivo',
      ],
      ejemplo: [
        '6205-2RS',
        'Rodamiento rígido de bolas 6205-2RS',
        'repuesto',
        'ROD',
        'ud',
        'SKF',
        '6205-2RSH',
        'Rodamientos del Sur',
        '',
        '6,40',
        2,
        10,
        4,
        'no',
        '',
      ],
      fechas: [],
    },
    planes: {
      nombre: 'planes de mantenimiento',
      columnas: [
        'maquina',
        'titulo',
        'cada',
        'unidad',
        'instrucciones',
        'especialidad',
        'gama',
        'tipo_inspeccion',
        'proveedor',
        'coste_servicio',
        'ultima_fecha',
        'ultimas_horas',
        'cada_horas',
        'fija',
        'antelacion_dias',
        'margen_dias',
        'origen',
        'evita',
      ],
      ejemplo: [
        'TOR-02',
        'Engrase de guías',
        3,
        'meses',
        'Limpiar y engrasar con grasa NLGI 2',
        'Lubricación',
        '',
        '',
        '',
        '',
        '2026-11-15',
        '',
        '',
        'no',
        7,
        10,
        'fabricante',
        'Desgaste de las guías',
      ],
      fechas: ['ultima_fecha'],
    },
    personas: {
      nombre: 'personas',
      columnas: [
        'nombre',
        'email',
        'rol',
        'especialidad',
        'tipologia',
        'fin_acceso',
        'responsable',
        'telefono',
        'puesto',
        'email_contacto',
        'funciones',
        'coste_hora',
        'horas_semana',
        'notas',
      ],
      ejemplo: [
        'Marta Ruiz',
        'marta@taller.es',
        'Técnico',
        'Mecánica',
        '',
        '',
        '',
        '961 234 567',
        'Oficial de taller',
        '',
        '',
        '18,50',
        40,
        '',
      ],
      fechas: ['fin_acceso'],
    },
  };
  /** Títulos habituales en una hoja hecha a mano → campo. */
  const ALIAS_PLANES: Record<string, string> = {
    codigo: 'maquina',
    codigo_de_maquina: 'maquina',
    activo: 'maquina',
    equipo: 'maquina',
    plan: 'titulo',
    tarea: 'titulo',
    trabajo: 'titulo',
    nombre: 'titulo',
    frecuencia: 'cada',
    periodicidad: 'cada',
    cada_cuanto: 'cada',
    descripcion: 'instrucciones',
    que_hay_que_hacer: 'instrucciones',
    inspeccion: 'tipo_inspeccion',
    ultima_vez: 'ultima_fecha',
    horas_de_la_ultima_vez: 'ultimas_horas',
    fecha_fija: 'fija',
    antelacion: 'antelacion_dias',
    margen: 'margen_dias',
  };
  const ALIAS_PERSONAS: Record<string, string> = {
    nombre_y_apellidos: 'nombre',
    persona: 'nombre',
    correo: 'email',
    correo_electronico: 'email',
    e_mail: 'email',
    perfil: 'rol',
    oficio: 'especialidad',
    tipo: 'tipologia',
    fin_de_acceso: 'fin_acceso',
    hasta: 'fin_acceso',
    movil: 'telefono',
    cargo: 'puesto',
    email_de_contacto: 'email_contacto',
    coste_por_hora: 'coste_hora',
    horas_por_semana: 'horas_semana',
  };
  const ALIAS: Record<string, string> = {
    codigo_de_maquina: 'codigo',
    maquina: 'nombre',
    descripcion_de_la_maquina: 'nombre',
    ano: 'anio',
    ano_de_fabricacion: 'anio',
    clase_de_equipo: 'clase',
    numero_de_serie: 'numero_serie',
    n_serie: 'numero_serie',
    puesta_en_servicio: 'fecha_puesta_servicio',
    valor_de_reposicion: 'valor_reposicion',
    ciclo_ideal: 'ciclo_ideal_s',
    de_quien_es: 'titularidad',
    fecha_de_compra: 'fecha_compra',
    coste_de_compra: 'coste_compra',
    referencia: 'referencia_fabricante',
    ref_fabricante: 'referencia_fabricante',
    ref_proveedor: 'referencia_proveedor',
    minimo: 'stock_minimo',
    maximo: 'stock_maximo',
  };
  const ALIAS_DE = { activos: ALIAS, repuestos: ALIAS, planes: ALIAS_PLANES, personas: ALIAS_PERSONAS };
  const PERMISO = {
    activos: 'activos.editar',
    repuestos: 'almacen.gestionar',
    planes: 'preventivo.gestionar',
    personas: 'usuarios.gestionar',
  } as const;
  const puede = (t: Tipo) => sesion.puede(PERMISO[t]) && (t !== 'planes' || sesion.tieneModulo('preventivo'));
  const todos: Tipo[] = ['activos', 'repuestos', 'planes', 'personas'];
  const pedido = todos.find((t) => t === page.url.searchParams.get('que') && puede(t));
  let tipo = $state<Tipo>(pedido ?? todos.find(puede) ?? 'activos');
  /** La hoja tal como se ha leído: la primera fila son los títulos. */
  let crudas = $state<Celda[][]>([]);
  let archivo = $state('');
  /**
   * Migrar desde otro programa: una correspondencia guardada dice qué columna suya es qué campo de aquí. Con ella, la
   * hoja va al servidor con sus títulos (sin los alias de aquí) y el servidor la traduce antes de validar.
   */
  type Correspondencia = Respuesta<'/api/importar/correspondencias'>[number];
  let correspondencias = $state<Correspondencia[]>([]);
  let correspondenciaId = $state<number | null>(null);
  let editando = $state<Correspondencia | 'nueva' | null>(null);
  const disponibles = $derived(correspondencias.filter((k) => k.tipo === tipo));
  const elegida = $derived(disponibles.find((k) => k.id === correspondenciaId) ?? null);
  /** Las columnas de fecha: las de la plantilla y, con correspondencia, las del archivo que van a una fecha. */
  const fechas = $derived([
    ...PLANTILLAS[tipo].fechas,
    ...Object.entries(elegida?.columnas ?? {})
      .filter(([, campo]) => PLANTILLAS[tipo].fechas.includes(campo))
      .map(([columna]) => columna),
  ]);
  const filas = $derived(aObjetos(crudas, elegida ? {} : ALIAS_DE[tipo], fechas));
  const titulos = $derived((crudas[0] ?? []).map((t) => String(t ?? '').trim()).filter(Boolean));
  async function leerCorrespondencias() {
    correspondencias = await api('GET', '/api/importar/correspondencias').catch(() => []);
  }
  void leerCorrespondencias();
  function elegir(id: number | null) {
    correspondenciaId = id;
    if (crudas.length)
      void form.run(async () => {
        resultado = await enviar(true);
      });
  }
  async function retirar() {
    if (!elegida) return;
    try {
      await api('POST', '/api/importar/correspondencias/{id}/retirar', { params: { id: elegida.id } });
      avisos.ok(`Retirada «${elegida.nombre}»`);
      await leerCorrespondencias();
      elegir(null);
    } catch (err) {
      avisos.error(mensajeDeError(err));
    }
  }
  let resultado = $state<Awaited<ReturnType<typeof enviar>> | null>(null);
  const form = new EstadoForm();

  /** Las fichas que ya están cambian con lo que trae escrito su fila. */
  let cambiar = $state(false);
  const SE_CAMBIAN: Tipo[] = ['activos', 'repuestos'];
  const repasar = () => {
    if (crudas.length)
      void form.run(async () => {
        resultado = await enviar(true);
      });
  };

  function enviar(validar: boolean) {
    const body = { filas, validar, archivo, ...(elegida ? { correspondencia_id: elegida.id } : {}) };
    if (tipo === 'planes') return api('POST', '/api/importar/planes', { body });
    if (tipo === 'personas') return api('POST', '/api/importar/personas', { body });
    return tipo === 'activos'
      ? api('POST', '/api/importar/activos', { body: { ...body, cambiar } })
      : api('POST', '/api/importar/repuestos', { body: { ...body, cambiar } });
  }

  function leer(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    void form.run(async () => {
      const leidas: Celda[][] = /\.xlsx$/i.test(f.name)
        ? await leerXlsx(await f.arrayBuffer())
        : leerCsv(textoDeCsv(await f.arrayBuffer()));
      crudas = leidas;
      archivo = f.name;
      resultado = filas.length ? await enviar(true) : null;
      if (!filas.length) form.error = 'La hoja no tiene filas debajo de los títulos';
    });
  }
  function cargar() {
    void form.run(async () => {
      resultado = await enviar(false);
      if (resultado.creadas || resultado.cambiadas) {
        conciliada = resultado.creadas ? { ...resultado.conciliacion!, archivo, personas: tipo === 'personas' } : null;
        version++;
        avisos.ok(
          [
            resultado.creadas && `Creados: ${resultado.creadas} ${PLANTILLAS[tipo].nombre}`,
            resultado.cambiadas && `${tipo === 'activos' ? 'Cambiadas' : 'Cambiados'}: ${resultado.cambiadas}`,
          ]
            .filter(Boolean)
            .join('. '),
        );
        crudas = [];
        archivo = '';
      }
    });
  }
  function plantilla() {
    const p = PLANTILLAS[tipo];
    descargarCsv(`plantilla-${p.nombre}.csv`, p.columnas, [p.ejemplo]);
  }
  /** Los que hay, con los títulos de la plantilla: se cambian las celdas que hagan falta y se vuelve a subir. */
  function descargarLosQueHay() {
    void form.run(async () => {
      const filasHoy =
        tipo === 'activos'
          ? (await api('GET', '/api/activos')).filter((a) => a.estado !== 'baja').map(filaDeMaquina)
          : (await api('GET', '/api/almacen/repuestos')).filter((r) => r.activo).map(filaDeRepuesto);
      const titulos = PLANTILLAS[tipo].columnas.filter((t) => !t.endsWith('_motivo'));
      descargarCsv(
        `${PLANTILLAS[tipo].nombre}.csv`,
        titulos,
        filasHoy.map((f) => titulos.map((t) => f[t] ?? null)),
      );
    });
  }
  const columnas = $derived(filas.length ? Object.keys(filas[0]!) : []);
  let filtro = $state<'todas' | 'errores' | 'bien'>('todas');
  const cambiarTipo = (t: Tipo) => (
    (tipo = t),
    (crudas = []),
    (resultado = null),
    (archivo = ''),
    (correspondenciaId = null),
    (editando = null),
    (cambiar = false)
  );
  const TIPOS = $derived(
    [
      { valor: 'activos', nombre: 'Máquinas', icono: 'activos' },
      { valor: 'repuestos', nombre: 'Repuestos', icono: 'repuestos' },
      { valor: 'planes', nombre: 'Planes de mantenimiento', icono: 'planes' },
      { valor: 'personas', nombre: 'Personas', icono: 'user' },
    ].filter((t) => puede(t.valor as Tipo)) as {
      valor: Tipo;
      nombre: string;
      icono: 'activos' | 'repuestos' | 'planes' | 'user';
    }[],
  );
  const NOMBRES: Record<Tipo, string> = {
    activos: 'Máquinas',
    repuestos: 'Repuestos',
    planes: 'Planes',
    personas: 'Personas',
  };
  /** En qué paso va: 1 elegir qué, 2 subir, 3 revisar, 4 cargado. */
  const paso = $derived(resultado && filas.length ? 3 : resultado?.creadas || resultado?.cambiadas ? 4 : 2);
  function descargarErrores() {
    const errores = resultado?.errores ?? [];
    descargarCsv(
      `errores-${PLANTILLAS[tipo].nombre}.csv`,
      ['fila', ...columnas, 'error'],
      errores.map((x) => [x.fila, ...columnas.map((c) => (filas[x.fila - 2]?.[c] ?? '') as string), x.error]),
    );
  }
  /** Qué clase de problema tiene cada fila, para el informe previo. */
  const CLASES = { dato: 'Dato no válido', duplicado: 'Duplicado', referencia: 'No existe' } as const;
  let conciliada = $state<{
    esperadas: number;
    encontradas: number;
    faltan: string[];
    archivo: string;
    personas: boolean;
  } | null>(null);
  let version = $state(0);
  const historial = $derived.by(() => {
    void version;
    return api('GET', '/api/importar/historial').catch(() => []);
  });
  const queCambia = $derived(new Map((resultado?.cambios ?? []).map((x) => [x.fila, x.campos.join(', ')])));
  const conClase = $derived(new Map((resultado?.errores ?? []).map((x) => [x.fila, CLASES[x.tipo]])));
  const conError = $derived(new Map((resultado?.errores ?? []).map((x) => [x.fila, x.error])));
</script>

<CabeceraMaestros actual="importar">
  {#snippet herramientas()}
    {#if TIPOS.length > 1}
      <SelectorVista etiqueta="Qué cargar" opciones={TIPOS} valor={tipo} cambiar={cambiarTipo} />
    {/if}
  {/snippet}
</CabeceraMaestros>

<ol class="pasos-linea" aria-label="Pasos">
  {#each ['Qué cargar', 'Subir el archivo', 'Revisar', 'Cargar'] as nombre, i (nombre)}
    <li class:hecho={i + 1 < paso || paso === 4} class:actual={i + 1 === paso && paso !== 4}>
      <span class="numero">
        {#if i + 1 < paso || paso === 4}<Icono nombre="check" tamano={14} />{:else}{i + 1}{/if}
      </span>
      {nombre}
    </li>
  {/each}
</ol>

<div class="fila correspondencia">
  <label>
    Columnas y valores
    <select
      value={correspondenciaId ?? ''}
      onchange={(e) => elegir(e.currentTarget.value ? Number(e.currentTarget.value) : null)}
    >
      <option value="">Los de la plantilla</option>
      {#each disponibles as k (k.id)}
        <option value={k.id}>Los de «{k.nombre}»{k.origen ? ` (${k.origen})` : ''}</option>
      {/each}
    </select>
  </label>
  {#if SE_CAMBIAN.includes(tipo)}
    <Interruptor
      texto={tipo === 'activos' ? 'Cambiar también las que ya están' : 'Cambiar también los que ya están'}
      bind:marcado={cambiar}
      cambiar={repasar}
    />
  {/if}
  <button class="btn" type="button" onclick={() => (editando = 'nueva')}>Migrar desde otro programa</button>
  {#if elegida}
    <button class="btn" type="button" onclick={() => (editando = elegida)}>Cambiarla</button>
    <button class="btn sutil" type="button" onclick={retirar}>Retirarla</button>
  {/if}
</div>
{#if editando}
  {#key editando}
    <EditorCorrespondencia
      {tipo}
      campos={PLANTILLAS[tipo].columnas}
      {titulos}
      existente={editando === 'nueva' ? null : editando}
      guardada={async (id) => {
        editando = null;
        await leerCorrespondencias();
        elegir(id);
      }}
      cerrar={() => (editando = null)}
    />
  {/key}
{/if}

{#if !filas.length}
  <div class="subir">
    <Icono nombre="file-spreadsheet" tamano={28} />
    <div>
      <p><strong>Sube una hoja de {PLANTILLAS[tipo].nombre} (.xlsx o .csv)</strong></p>
      <p class="muted">
        Con estos títulos en la primera fila: <code>{PLANTILLAS[tipo].columnas.join(', ')}</code>.
        {#if tipo === 'activos'}
          La clase de equipo es obligatoria. Ella y la ubicación tienen que existir ya (la ubicación vale con su nombre
          o con la ruta, «Nave 1 › Torneado»).
          {#if cambiar}
            La que ya está se busca por su código y cambia lo que traiga escrito su fila: una celda vacía no borra nada.
          {/if}
        {:else if tipo === 'planes'}
          Una fila por plan. La máquina va por su código o su nombre y tiene que existir ya, igual que la gama, la
          especialidad, la inspección y el proveedor. Cada cuánto toca se escribe con número y unidad (3 y meses) o
          junto: «3 meses», «semanal», «500 horas». Sin última vez, cuenta desde hoy.
        {:else if tipo === 'personas'}
          Una fila por persona. El rol es obligatorio: administrador, responsable, técnico, operador o consulta. La
          especialidad, la tipología y quien responde de ella tienen que existir ya. No pongas contraseñas en la hoja:
          se dan después, desde Personal.
        {:else}
          La familia y el proveedor tienen que existir ya (por nombre o por código). En «critico» vale sí / no. Si uno
          se parece a otro que ya está, di en «parecido_motivo» en qué se diferencia. La clase es repuesto, consumible,
          herramienta, instrumento o epi.
          {#if cambiar}
            El que ya está se busca por su código y cambia lo que traiga escrito su fila: una celda vacía no borra nada.
            El precio no se cambia aquí, porque lo calculan las entradas.
          {/if}
        {/if}
      </p>
      <div class="fila">
        <label class="btn primario">
          <Icono nombre="upload" tamano={15} />{form.ocupado ? 'Leyendo…' : 'Elegir archivo'}
          <input type="file" accept=".xlsx,.csv,text/csv" hidden onchange={leer} disabled={form.ocupado} />
        </label>
        <button class="btn" type="button" onclick={plantilla}>
          <Icono nombre="download" tamano={15} />Plantilla de {PLANTILLAS[tipo].nombre}
        </button>
        {#if cambiar && SE_CAMBIAN.includes(tipo)}
          <button class="btn" type="button" onclick={descargarLosQueHay} disabled={form.ocupado}>
            <Icono nombre="download" tamano={15} />{tipo === 'activos' ? 'Las que hay' : 'Los que hay'}, para cambiar
          </button>
        {/if}
      </div>
    </div>
  </div>
{/if}
{#if form.error}<p class="error" role="alert">{form.error}</p>{/if}

{#if conciliada && !filas.length}
  <div class="panel" role="status">
    {#if conciliada.faltan.length}
      <p class="error">
        De «{conciliada.archivo}» se esperaban {conciliada.esperadas} y solo se encuentran {conciliada.encontradas}.
        Faltan: {conciliada.faltan.join(', ')}.
      </p>
    {:else}
      <p>
        <Icono nombre="check" tamano={15} /> Conciliado: lo de «{conciliada.archivo}» está creado ({conciliada.esperadas}
        de {conciliada.esperadas}).
      </p>
    {/if}
    {#if conciliada.personas}
      <p>
        Todavía no pueden entrar. <a href={resolve('/usuarios')}>Dales su contraseña desde Personal</a>.
      </p>
    {/if}
  </div>
{/if}

{#if resultado && filas.length}
  {@const malas = resultado.errores.length}
  {@const visibles = filas
    .map((f, i) => ({ f, n: i + 2 }))
    .filter((x) => filtro === 'todas' || (filtro === 'errores') === conError.has(x.n))}
  <div class="archivo">
    <Icono nombre="file-spreadsheet" tamano={24} />
    <div class="nombre-archivo">
      <strong>{archivo}</strong>
      <span class="muted">{TIPOS.find((t) => t.valor === tipo)?.nombre ?? ''} · {filas.length} filas</span>
    </div>
    <label class="btn">
      <Icono nombre="refresh-cw" tamano={15} />Cambiar archivo
      <input type="file" accept=".xlsx,.csv,text/csv" hidden onchange={leer} disabled={form.ocupado} />
    </label>
    <button class="btn" type="button" onclick={plantilla}>
      <Icono nombre="download" tamano={15} />Plantilla de {PLANTILLAS[tipo].nombre}
    </button>
  </div>

  <p class="resumen">
    <span><b>{resultado.total}</b> filas</span>
    <span class="bien"><b>{resultado.validas}</b> correctas</span>
    {#if cambiar && SE_CAMBIAN.includes(tipo)}
      <span><b>{resultado.nuevas}</b> nuevas</span>
      <span><b>{resultado.cambios.length}</b> cambian</span>
    {/if}
    {#if malas}<span class="alerta"><b>{malas}</b> con errores</span>{/if}
    {#if resultado.resumen.datos}<span>{resultado.resumen.datos} con datos no válidos</span>{/if}
    {#if resultado.resumen.duplicados}<span>{resultado.resumen.duplicados} duplicadas</span>{/if}
    {#if resultado.resumen.referencias}<span>{resultado.resumen.referencias} con valores que no existen</span>{/if}
    {#if resultado.correspondencia?.sin_usar.length}
      <span class="muted">Columnas que no se usan: {resultado.correspondencia.sin_usar.join(', ')}</span>
    {/if}
    <span class="muted">{malas ? 'Hasta que no se corrijan, no se carga ninguna.' : 'Todo listo para cargar.'}</span>
  </p>

  <SelectorVista
    etiqueta="Qué filas ver"
    opciones={[
      { valor: 'todas', nombre: `Todas ${resultado.total}`, icono: 'list' },
      { valor: 'errores', nombre: `Con errores ${malas}`, icono: 'circle-alert' },
      { valor: 'bien', nombre: `Correctas ${resultado.validas}`, icono: 'check' },
    ]}
    valor={filtro}
    cambiar={(v) => (filtro = v)}
  />

  <div class="tabla-ancha revisar">
    <table>
      <thead>
        <tr>
          <th>Fila</th><th>{cambiar ? 'Qué pasa' : 'Qué falla'}</th>{#each columnas as c (c)}<th>{c}</th>{/each}
        </tr>
      </thead>
      <tbody>
        {#each visibles as x (x.n)}
          <tr class:mal={conError.has(x.n)}>
            <td class="muted">{x.n}</td>
            <td class="rojo">
              {#if conError.has(x.n)}<span class="error-fila">
                  <Icono nombre="circle-alert" tamano={14} /><b>{conClase.get(x.n)}:</b>
                  {conError.get(x.n)}
                </span>{:else if queCambia.has(x.n)}<span class="error-fila cambia">
                  Cambia: {queCambia.get(x.n)}
                </span>{/if}
            </td>
            {#each columnas as c (c)}<td>{x.f[c] ?? ''}</td>{/each}
          </tr>
        {:else}
          <tr><td colspan={columnas.length + 2} class="muted">Ninguna.</td></tr>
        {/each}
      </tbody>
    </table>
  </div>

  <div class="fila pie">
    <button class="btn primario" type="button" disabled={form.ocupado || malas > 0} onclick={cargar}>
      <Icono nombre="upload" tamano={15} />Cargar {resultado.validas + malas}
      {PLANTILLAS[tipo].nombre}
    </button>
    {#if malas}
      <span class="muted">
        {malas === 1 ? 'Corrige esa fila' : `Corrige esas ${malas} filas`} en el Excel y vuelve a subirlo, o
      </span>
      <button class="btn" type="button" onclick={descargarErrores}>
        <Icono nombre="download" tamano={15} />Descargar los errores
      </button>
    {/if}
  </div>
{/if}

{#await historial then lista}
  {#if lista.length}
    <h2>Cargas hechas</h2>
    <div class="tabla-ancha">
      <table>
        <thead>
          <tr>
            <th>Fecha</th><th>Qué</th><th>Archivo</th><th>Filas</th><th>Creadas</th><th>Cambiadas</th><th>
              Conciliación
            </th><th>Quién</th>
          </tr>
        </thead>
        <tbody>
          {#each lista as i (i.id)}
            <tr>
              <td class="muted">{fechaHora(i.creada)}</td>
              <td>{NOMBRES[i.tipo]}</td>
              <td>
                {i.archivo || '—'}{#if i.correspondencia}<span class="muted"> · con «{i.correspondencia}»</span>{/if}
              </td>
              <td>{i.filas}</td>
              <td>{i.creadas}</td>
              <td>{i.cambiadas || '—'}</td>
              <td class:rojo={i.encontradas !== i.creadas}>
                {i.encontradas === null ? 'Sin hacer' : `${i.encontradas} de ${i.creadas} encontradas`}
              </td>
              <td>{i.creada_por ?? '—'}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
{/await}

<style>
  .pasos-linea {
    list-style: none;
    padding: 0 0 16px;
    margin: 0 0 18px;
    display: flex;
    gap: 14px;
    flex-wrap: wrap;
    border-bottom: 1px solid var(--border);
  }
  .pasos-linea li {
    display: flex;
    align-items: center;
    gap: 9px;
    color: var(--muted);
  }
  .pasos-linea li:not(:last-child)::after {
    content: '';
    width: 80px;
    height: 1px;
    background: var(--border);
    margin-left: 6px;
  }
  .numero {
    width: 26px;
    height: 26px;
    border-radius: 50%;
    border: 1.5px solid var(--border);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 13px;
    font-weight: 600;
  }
  .hecho .numero {
    background: var(--ok);
    border-color: var(--ok);
    color: #fff;
  }
  .actual {
    color: var(--text);
    font-weight: 600;
  }
  .actual .numero {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }
  .subir {
    display: flex;
    gap: 16px;
    align-items: flex-start;
    border: 1.5px dashed var(--border);
    border-radius: 10px;
    padding: 20px 22px;
    background: var(--hoja);
    color: var(--muted);
  }
  .subir p {
    margin: 0 0 8px;
    color: var(--text);
  }
  .subir p.muted {
    color: var(--muted);
    max-width: 80ch;
  }
  .archivo {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    padding: 0 0 14px;
    margin-bottom: 14px;
    border-bottom: 1px solid var(--border);
    color: var(--ok);
  }
  .nombre-archivo {
    display: grid;
    flex: 1;
    color: var(--text);
  }
  .nombre-archivo .muted {
    font-size: 13px;
  }
  .resumen .bien,
  .resumen .bien b {
    color: var(--ok);
  }
  .revisar {
    margin-top: 12px;
  }
  .error-fila {
    display: block;
    min-width: 220px;
  }
  .cambia {
    color: var(--text);
  }
  .pie {
    margin-top: 14px;
    gap: 10px;
    align-items: center;
  }
  code {
    font-size: 13px;
    word-break: break-word;
  }
  tr.mal td {
    background: color-mix(in srgb, var(--danger) 8%, transparent);
  }
  .panel {
    margin: 12px 0 20px;
  }
  .correspondencia {
    gap: 10px;
    align-items: flex-end;
    margin-bottom: 14px;
  }
  .rojo {
    color: var(--danger);
  }
</style>
