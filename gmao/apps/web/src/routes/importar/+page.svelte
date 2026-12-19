<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import { aObjetos, type Celda, leerCsv, leerXlsx } from '#lib/features/importar/hoja.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { descargarCsv } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Cargar muchas máquinas o repuestos de una vez desde Excel (.xlsx) o CSV. Primero se comprueba todo y se enseñan
   * los errores fila a fila; solo si no hay ninguno se crean (o todas o ninguna). Las columnas de desplegable
   * (ubicación, clase, familia, proveedor) tienen que existir ya: así la carga no inventa ubicaciones nuevas.
   */
  const sesion = leerSesion();
  type Tipo = 'activos' | 'repuestos';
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
      ],
      ejemplo: [
        '6205-2RS',
        'Rodamiento rígido de bolas 6205-2RS',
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
  };
  /** Títulos habituales en una hoja hecha a mano → campo. */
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
    referencia: 'referencia_fabricante',
    ref_fabricante: 'referencia_fabricante',
    ref_proveedor: 'referencia_proveedor',
    minimo: 'stock_minimo',
    maximo: 'stock_maximo',
  };
  const puede = (t: Tipo) => sesion.puede(t === 'activos' ? 'activos.editar' : 'almacen.gestionar');
  let tipo = $state<Tipo>(puede('activos') ? 'activos' : 'repuestos');
  let filas = $state<Record<string, Celda>[]>([]);
  let archivo = $state('');
  let resultado = $state<Awaited<ReturnType<typeof enviar>> | null>(null);
  const form = new EstadoForm();

  function enviar(validar: boolean) {
    const body = { filas, validar };
    return tipo === 'activos'
      ? api('POST', '/api/importar/activos', { body })
      : api('POST', '/api/importar/repuestos', { body });
  }

  function leer(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    void form.run(async () => {
      const crudas: Celda[][] = /\.xlsx$/i.test(f.name)
        ? await leerXlsx(await f.arrayBuffer())
        : leerCsv(await f.text());
      filas = aObjetos(crudas, ALIAS, PLANTILLAS[tipo].fechas);
      archivo = f.name;
      resultado = filas.length ? await enviar(true) : null;
      if (!filas.length) form.error = 'La hoja no tiene filas debajo de los títulos';
    });
  }
  function cargar() {
    void form.run(async () => {
      resultado = await enviar(false);
      if (resultado.creadas) {
        avisos.ok(`Creados ${resultado.creadas} ${PLANTILLAS[tipo].nombre}`);
        filas = [];
        archivo = '';
      }
    });
  }
  function plantilla() {
    const p = PLANTILLAS[tipo];
    descargarCsv(`plantilla-${p.nombre}.csv`, p.columnas, [p.ejemplo]);
  }
  const columnas = $derived(filas.length ? Object.keys(filas[0]!) : []);
  const conError = $derived(new Map((resultado?.errores ?? []).map((x) => [x.fila, x.error])));
</script>

<h1>Cargar desde Excel</h1>
<div class="pestanas" role="group" aria-label="Qué cargar">
  {#if puede('activos')}
    <button
      type="button"
      aria-pressed={tipo === 'activos'}
      onclick={() => ((tipo = 'activos'), (filas = []), (resultado = null))}
    >
      Máquinas
    </button>
  {/if}
  {#if puede('repuestos')}
    <button
      type="button"
      aria-pressed={tipo === 'repuestos'}
      onclick={() => ((tipo = 'repuestos'), (filas = []), (resultado = null))}
    >
      Repuestos
    </button>
  {/if}
</div>

<ol class="pasos">
  <li>
    Descarga la <button class="enlace" type="button" onclick={plantilla}>plantilla de {PLANTILLAS[tipo].nombre}</button>
    o usa tu hoja con estos títulos en la primera fila: <code>{PLANTILLAS[tipo].columnas.join(', ')}</code>.
  </li>
  <li>
    {#if tipo === 'activos'}
      La ubicación y la clase de equipo tienen que existir ya (escríbelas como en Tablas maestras y Codificación de
      averías; la ubicación vale con su nombre o con la ruta, «Nave 1 › Torneado»).
    {:else}
      La familia y el proveedor tienen que existir ya (por nombre o por código). En «critico» vale sí / no.
    {/if}
  </li>
  <li>
    <label class="btn primario">
      {form.ocupado ? 'Leyendo…' : 'Elegir archivo (.xlsx o .csv)'}
      <input type="file" accept=".xlsx,.csv,text/csv" hidden onchange={leer} disabled={form.ocupado} />
    </label>
    {#if archivo}<span class="muted">{archivo}: {filas.length} filas</span>{/if}
  </li>
</ol>
{#if form.error}<p class="error" role="alert">{form.error}</p>{/if}

{#if resultado && filas.length}
  {#if resultado.errores.length}
    <p class="error" role="alert">
      {resultado.errores.length} de {resultado.total} filas tienen errores. Corrígelas en la hoja y vuelve a elegirla: no
      se ha creado nada.
    </p>
  {:else}
    <p class="chapa bien">Las {resultado.validas} filas están bien.</p>
    <p>
      <button class="btn primario" type="button" disabled={form.ocupado} onclick={cargar}>
        Crear {resultado.validas}
        {PLANTILLAS[tipo].nombre}
      </button>
    </p>
  {/if}
  <div class="tabla-ancha">
    <table>
      <thead>
        <tr>
          <th>Fila</th>{#each columnas as c (c)}<th>{c}</th>{/each}<th>Error</th>
        </tr>
      </thead>
      <tbody>
        {#each filas as f, i (i)}
          <tr class:mal={conError.has(i + 2)}>
            <td>{i + 2}</td>
            {#each columnas as c (c)}<td>{f[c] ?? ''}</td>{/each}
            <td class="rojo">{conError.get(i + 2) ?? ''}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{/if}

<style>
  .pasos {
    display: grid;
    gap: 10px;
    padding-left: 20px;
  }
  .enlace {
    background: none;
    border: 0;
    padding: 0;
    color: var(--link);
    text-decoration: underline;
    cursor: pointer;
    font: inherit;
  }
  code {
    font-size: 13px;
    word-break: break-word;
  }
  tr.mal td {
    background: color-mix(in srgb, var(--danger) 8%, transparent);
  }
  .rojo {
    color: var(--danger);
  }
</style>
