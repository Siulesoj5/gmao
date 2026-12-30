<script lang="ts">
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import type { Snippet } from 'svelte';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import { porCodigo, ultimoNivel } from '#lib/features/activos/vistas.ts';
  import { comparar } from '#lib/features/inicio/resumen.ts';
  import BarrasMes from '#lib/features/indicadores/BarrasMes.svelte';
  import CabeceraIndicadores from '#lib/features/indicadores/CabeceraIndicadores.svelte';
  import Jackknife from '#lib/features/indicadores/Jackknife.svelte';
  import { jackknife, type Cuadrante } from '#lib/features/indicadores/jackknife.ts';
  import MatrizCriticidad from '#lib/features/indicadores/MatrizCriticidad.svelte';
  import {
    chispa,
    cumple,
    mesesEntre,
    objetivosDe,
    periodoAnterior,
    PERIODOS,
    rangoPeriodo,
    type Periodo,
  } from '#lib/features/indicadores/panel.ts';
  import Pareto from '#lib/features/indicadores/Pareto.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import type { NombreIcono } from '#lib/features/marco/iconos.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { descargarCsv, fechaLocal, numero } from '#lib/ui/formato.ts';
  import Grupo from '#lib/ui/Grupo.svelte';
  import { Plegados, Recordado } from '#lib/ui/recordar.svelte.ts';
  import SelectorVista from '#lib/ui/SelectorVista.svelte';

  /**
   * Indicadores e informes: los indicadores del periodo (MTBF, MTTR y disponibilidad de la UNE-EN 13306; proporción
   * de preventivo de la UNE-EN 15341) con su tendencia mes a mes, y el análisis de averías con el Pareto, el
   * Jack-knife y las máquinas que hay que vigilar.
   */
  type Dimension = 'activo' | 'clase' | 'elemento' | 'modo' | 'mecanismo' | 'causa';
  type Medida = 'numero' | 'horas_parada' | 'coste';
  const DIMENSIONES = [
    { valor: 'activo', nombre: 'Máquina', icono: 'activos' },
    { valor: 'clase', nombre: 'Clase', icono: 'boxes' },
    { valor: 'elemento', nombre: 'Elemento', icono: 'package' },
    { valor: 'modo', nombre: 'Modo de fallo', icono: 'zap' },
    { valor: 'mecanismo', nombre: 'Mecanismo', icono: 'wrench' },
    { valor: 'causa', nombre: 'Causa', icono: 'search' },
  ] as const satisfies readonly { valor: Dimension; nombre: string; icono: NombreIcono }[];
  const MEDIDAS = [
    { valor: 'numero', nombre: 'Averías', icono: 'hash', unidad: 'averías' },
    { valor: 'horas_parada', nombre: 'Horas de parada', icono: 'clock', unidad: 'h' },
    { valor: 'coste', nombre: 'Coste', icono: 'euro', unidad: '€' },
  ] as const satisfies readonly { valor: Medida; nombre: string; icono: NombreIcono; unidad: string }[];
  const ZONA: Record<Cuadrante, { nombre: string; tono: string }> = {
    'agudo-cronico': { nombre: 'Agudo y crónico', tono: 'alerta' },
    agudo: { nombre: 'Agudo', tono: 'violeta' },
    cronico: { nombre: 'Crónico', tono: 'aviso' },
    controlado: { nombre: 'Bajo control', tono: 'gris' },
  };

  const pestana = $derived(page.url.searchParams.get('pestana') === 'analisis' ? 'analisis' : 'indicadores');
  const hoy = fechaLocal();
  const periodo = new Recordado<Periodo>('indicadores.periodo', '12m', Object.keys(PERIODOS) as Periodo[]);
  let otroDesde = $state(rangoPeriodo('12m', hoy).desde);
  let otroHasta = $state(hoy);
  let activo_id = $state(0);
  const dimension = new Recordado<Dimension>(
    'indicadores.dimension',
    'activo',
    DIMENSIONES.map((d) => d.valor),
  );
  const medida = new Recordado<Medida>(
    'indicadores.medida',
    'numero',
    MEDIDAS.map((m) => m.valor),
  );
  const plegados = new Plegados('indicadores');

  const rango = $derived(
    periodo.valor === 'otro' ? { desde: otroDesde, hasta: otroHasta } : rangoPeriodo(periodo.valor, hoy),
  );
  const filtro = $derived({ ...rango, activo_id: activo_id || undefined });
  const activos = api('GET', '/api/activos');

  const resumen = $derived(
    pestana === 'indicadores'
      ? Promise.all([
          api('GET', '/api/indicadores/resumen', { query: filtro }),
          api('GET', '/api/indicadores/resumen', { query: { ...periodoAnterior(rango), activo_id: filtro.activo_id } }),
          api('GET', '/api/indicadores/objetivos', { query: { dia: rango.hasta } }).then(objetivosDe),
        ])
      : null,
  );
  const meses = $derived(mesesEntre(rango.desde, rango.hasta));
  const evolucion = $derived(
    pestana === 'indicadores'
      ? Promise.all(
          meses.map((m) =>
            api('GET', '/api/indicadores/resumen', {
              query: { desde: m.desde, hasta: m.hasta, activo_id: filtro.activo_id },
            }).then((r) => ({ ...m, r })),
          ),
        )
      : null,
  );

  const datosIndicadores = $derived(resumen && evolucion ? Promise.all([resumen, evolucion]) : null);

  // Cada respuesta va con la agrupación y la medida que se pidieron: mientras llega la siguiente, las gráficas que
  // siguen a la vista conservan sus propios títulos y unidades.
  async function analizar(dim: Dimension, medidaPedida: Medida, f: typeof filtro) {
    const pedir = (m: Medida) =>
      api('GET', '/api/indicadores/pareto', { query: { ...f, dimension: dim, medida: m } }).then((x) => x.barras);
    const [pareto, averias, parada] = await Promise.all([pedir(medidaPedida), pedir('numero'), pedir('horas_parada')]);
    return {
      dim: DIMENSIONES.find((x) => x.valor === dim)!,
      med: MEDIDAS.find((x) => x.valor === medidaPedida)!,
      pareto,
      averias,
      parada,
    };
  }
  const analisis = $derived(pestana === 'analisis' ? analizar(dimension.valor, medida.valor, filtro) : null);
  const matriz = $derived(
    pestana === 'analisis' && !activo_id
      ? Promise.all([
          activos,
          api('GET', '/api/indicadores/pareto', { query: { ...rango, dimension: 'activo', medida: 'numero' } }),
        ]).then(([lista, p]) => {
          const n = porCodigo(p.barras);
          return lista.map((a) => ({
            id: a.id,
            codigo: a.codigo,
            criticidad: a.criticidad,
            averias: n.get(a.codigo) ?? 0,
          }));
        })
      : null,
  );
  const nombreCorto = (dim: Dimension) => (c: string) =>
    dim === 'activo' ? c.split(' · ')[0]! : dim === 'elemento' ? ultimoNivel(c) : c.split(' · ').at(-1)!;
  const frente = 'que antes';

  interface Fila {
    clave: string;
    r: {
      mtbf: number | null;
      mttr: number | null;
      disponibilidad: number | null;
      porcentaje_preventivo: number | null;
      fallos: number;
      horas_parada: number;
    };
  }
  function exportar(lista: readonly Fila[]) {
    descargarCsv(
      `indicadores-${rango.desde}-${rango.hasta}.csv`,
      ['Mes', 'MTBF (h)', 'MTTR (h)', 'Disponibilidad (%)', 'Preventivo (%)', 'Averías', 'Horas de parada'],
      lista.map((m) => [
        m.clave,
        m.r.mtbf,
        m.r.mttr,
        m.r.disponibilidad,
        m.r.porcentaje_preventivo,
        m.r.fallos,
        m.r.horas_parada,
      ]),
    );
  }
</script>

<CabeceraIndicadores actual={pestana}>
  {#snippet herramientas()}
    <select
      aria-label="Periodo"
      value={periodo.valor}
      onchange={(e) => periodo.poner(e.currentTarget.value as Periodo)}
    >
      {#each Object.entries(PERIODOS) as [v, n] (v)}<option value={v}>{n}</option>{/each}
    </select>
    {#if periodo.valor === 'otro'}
      <CampoFecha aria-label="Desde" bind:value={otroDesde} />
      <CampoFecha aria-label="Hasta" bind:value={otroHasta} />
    {/if}
    <select aria-label="Máquina" bind:value={activo_id}>
      <option value={0}>Todas las máquinas</option>
      {#await activos then lista}
        {#each lista as a (a.id)}<option value={a.id}>{a.codigo} · {a.nombre}</option>{/each}
      {/await}
    </select>
    {#if evolucion}
      <Cargando promesa={evolucion} callado>
        {#snippet children(lista)}
          <button class="btn" type="button" onclick={() => exportar(lista)}>
            <Icono nombre="download" tamano={15} />Exportar
          </button>
        {/snippet}
      </Cargando>
    {/if}
  {/snippet}
</CabeceraIndicadores>

{#snippet tarjeta(nombre: string, norma: string, valor: string, nota: string, tono: string, linea: string)}
  <div>
    <span class="kpi-cabeza"><span>{nombre}</span><span class="muted">{norma}</span></span>
    <span class="grande">{valor}</span>
    <span class="nota {tono}">{nota}</span>
    {#if linea}
      <svg class="chispa {tono}" viewBox="-2 -2 124 34" aria-hidden="true"><path d={linea} /></svg>
    {/if}
  </div>
{/snippet}

{#snippet grafica(icono: NombreIcono, titulo: string, sub: string, cuerpo: Snippet)}
  <figure class="tarjeta-grafica">
    <figcaption>
      <span class="titulo"><Icono nombre={icono} tamano={17} />{titulo}</span>
      <span class="muted">{sub}</span>
    </figcaption>
    {@render cuerpo()}
  </figure>
{/snippet}

{#if pestana === 'indicadores' && datosIndicadores}
  <Cargando promesa={datosIndicadores}>
    {#snippet children(datos)}
      {@const r = datos[0][0]}
      {@const ra = datos[0][1]}
      {@const objetivos = datos[0][2]}
      {@const conObjetivo = (k: string) =>
        objetivos[k] === undefined ? 'sin objetivo' : `objetivo ${numero(objetivos[k])} %`}
      {@const lista = datos[1]}
      {@const serie = (f: (m: (typeof lista)[number]) => number | null) => chispa(lista.map(f), 120, 30)}
      {@const cMtbf = comparar(r.mtbf, ra.mtbf, true, 'h', frente)}
      {@const cMttr = comparar(r.mttr, ra.mttr, false, 'h', frente)}
      {@const cFallos = comparar(r.fallos, ra.fallos, false, '', frente)}
      {@const okDisp = cumple(r.disponibilidad, objetivos.disponibilidad, true)}
      {@const okPrev = cumple(r.porcentaje_preventivo, objetivos.preventivo, true)}
      {@const tono = (c: { tono: string } | null) =>
        c ? (c.tono === 'mejor' ? 'bien' : c.tono === 'peor' ? 'mal' : '') : ''}
      {@const tonoOk = (ok: boolean | null) => (ok === null ? '' : ok ? 'bien' : 'mal')}
      {@const h = (v: number | null, u: string, d = 1) => (v === null ? '—' : `${numero(v, d)} ${u}`)}
      <div class="kpis">
        {@render tarjeta(
          'MTBF',
          'UNE-EN 13306',
          h(r.mtbf, 'h', 0),
          cMtbf?.texto ?? (r.mtbf === null ? 'faltan datos para calcularlo' : 'antes no había datos'),
          tono(cMtbf),
          serie((m) => m.r.mtbf),
        )}
        {@render tarjeta(
          'MTTR',
          'UNE-EN 13306',
          h(r.mttr, 'h'),
          cMttr?.texto ?? (r.mttr === null ? 'faltan datos para calcularlo' : 'antes no había datos'),
          tono(cMttr),
          serie((m) => m.r.mttr),
        )}
        {@render tarjeta(
          'Disponibilidad',
          'UNE-EN 13306',
          h(r.disponibilidad, '%', 2),
          conObjetivo('disponibilidad'),
          tonoOk(okDisp),
          serie((m) => m.r.disponibilidad),
        )}
        {@render tarjeta(
          'Preventivo',
          'UNE-EN 15341',
          h(r.porcentaje_preventivo, '%', 0),
          conObjetivo('preventivo'),
          tonoOk(okPrev),
          serie((m) => m.r.porcentaje_preventivo),
        )}
        {@render tarjeta(
          'Averías',
          'correctivas terminadas',
          String(r.fallos),
          cFallos?.texto ?? '',
          tono(cFallos),
          serie((m) => m.r.fallos),
        )}
      </div>
      <p class="muted pie-kpis">
        {numero(r.horas_funcionamiento, 0)} horas de funcionamiento registradas y {numero(r.horas_parada, 1)} de parada por
        avería en el periodo.{r.fallos === 0 ? ' Sin averías, el MTBF y el MTTR no se pueden calcular.' : ''}
      </p>

      {@const dispMin = Math.floor(
        Math.min(objetivos.disponibilidad ?? 100, ...lista.map((m) => m.r.disponibilidad ?? 100)) - 2,
      )}
      <div class="graficas">
        {#snippet gDisp()}
          <BarrasMes
            meses={lista.map((m) => ({ clave: m.clave, etiqueta: m.etiqueta, valor: m.r.disponibilidad }))}
            unidad="%"
            objetivo={objetivos.disponibilidad}
            minimo={Math.max(0, dispMin)}
          />
        {/snippet}
        {#snippet gFallos()}
          <BarrasMes
            meses={lista.map((m) => ({ clave: m.clave, etiqueta: m.etiqueta, valor: m.r.fallos }))}
            color="var(--danger)"
          />
        {/snippet}
        {#snippet gMttr()}
          <BarrasMes
            meses={lista.map((m) => ({ clave: m.clave, etiqueta: m.etiqueta, valor: m.r.mttr }))}
            unidad="h"
            color="#7c3aed"
            objetivo={objetivos.mttr}
          />
        {/snippet}
        {#snippet gPrev()}
          <BarrasMes
            meses={lista.map((m) => ({ clave: m.clave, etiqueta: m.etiqueta, valor: m.r.porcentaje_preventivo }))}
            unidad="%"
            color="#0e7490"
            objetivo={objetivos.preventivo}
          />
        {/snippet}
        {@render grafica('activity', 'Disponibilidad', '%', gDisp)}
        {@render grafica('averias', 'Averías', 'correctivas terminadas', gFallos)}
        {@render grafica('timer', 'MTTR', 'horas', gMttr)}
        {@render grafica('calendar-check', 'Preventivo', '% de las horas de mantenimiento', gPrev)}
      </div>
    {/snippet}
  </Cargando>
{:else if analisis}
  <div class="controles">
    <span class="muted">Agrupar por</span>
    <SelectorVista
      etiqueta="Agrupar por"
      opciones={DIMENSIONES}
      valor={dimension.valor}
      cambiar={(v) => dimension.poner(v)}
    />
    <span class="muted">Medir</span>
    <SelectorVista etiqueta="Medir" opciones={MEDIDAS} valor={medida.valor} cambiar={(v) => medida.poner(v)} />
  </div>
  <Cargando promesa={analisis}>
    {#snippet children({ dim, med, pareto, averias, parada })}
      {@const jk = jackknife(averias, parada)}
      {@const vigilar = jk.puntos.filter((x) => x.cuadrante !== 'controlado').sort((a, b) => b.parada - a.parada)}
      <div class="graficas">
        <div class="tarjeta-grafica">
          <Pareto
            barras={pareto}
            unidad={med.unidad}
            titulo="Pareto: {med.nombre.toLowerCase()} por {dim.nombre.toLowerCase()}"
          />
        </div>
        <div class="tarjeta-grafica">
          <Jackknife
            numero={averias}
            {parada}
            nombre={nombreCorto(dim.valor)}
            titulo="Jack-knife: cuántas veces y cuánto duran"
          />
        </div>
      </div>

      <Grupo
        nombre="A vigilar"
        n={vigilar.length}
        plegado={plegados.plegado('vigilar')}
        alternar={() => plegados.alternar('vigilar')}
      >
        {#snippet cabeza()}<span class="nombre-grupo">
            {dim.valor === 'activo' ? 'Máquinas' : 'Categorías'} a vigilar
          </span>{/snippet}
        {#snippet derecha()}fuera de la zona bajo control del Jack-knife{/snippet}
        {#if vigilar.length}
          <div class="tabla-ancha">
            <table class="fija">
              <colgroup>
                <col /><col style:width="110px" /><col style:width="110px" /><col style:width="140px" /><col
                  style:width="190px"
                />
              </colgroup>
              <thead>
                <tr>
                  <th>{dim.nombre}</th><th class="num">Averías</th><th class="num"> MTTR </th><th class="num">
                    Horas de parada
                  </th><th>Zona del Jack-knife</th>
                </tr>
              </thead>
              <tbody>
                {#each vigilar as x (x.clave)}
                  <tr>
                    <td class="recorta" title={x.clave}>{x.clave}</td>
                    <td class="num">{x.n}</td>
                    <td class="num">{numero(x.mttr, 1)} h</td>
                    <td class="num">{numero(x.parada, 1)} h</td>
                    <td><span class="chapa {ZONA[x.cuadrante].tono}">{ZONA[x.cuadrante].nombre}</span></td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {:else}
          <p class="muted vacio">Nada fuera de lo normal en este periodo.</p>
        {/if}
      </Grupo>
    {/snippet}
  </Cargando>

  {#if matriz}
    <Cargando promesa={matriz}>
      {#snippet children(m)}
        <Grupo
          nombre="Criticidad y averías"
          plegado={plegados.plegado('matriz')}
          alternar={() => plegados.alternar('matriz')}
        >
          <div class="tarjeta-grafica"><MatrizCriticidad maquinas={m} /></div>
        </Grupo>
      {/snippet}
    </Cargando>
  {/if}
{/if}

<style>
  .kpis {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--hoja);
    margin: 0 0 6px;
  }
  .kpis > div {
    display: grid;
    gap: 4px;
    padding: 14px 18px;
    border-left: 1px solid var(--border);
    min-width: 0;
  }
  .kpis > div:first-child {
    border-left: 0;
  }
  .kpi-cabeza {
    display: flex;
    justify-content: space-between;
    gap: 6px;
    font-size: 13.5px;
    white-space: nowrap;
  }
  .kpi-cabeza .muted {
    overflow: hidden;
    text-overflow: ellipsis;
    font-size: 12.5px;
  }
  .grande {
    font-size: 28px;
    font-weight: 650;
    letter-spacing: -0.02em;
  }
  .nota {
    font-size: 13px;
    color: var(--muted);
  }
  .nota.bien {
    color: var(--ok);
  }
  .nota.mal {
    color: var(--danger);
  }
  .chispa {
    width: 120px;
    height: 32px;
    margin-top: 4px;
  }
  .chispa path {
    fill: none;
    stroke: var(--muted);
    stroke-width: 2;
    stroke-linejoin: round;
  }
  .chispa.bien path {
    stroke: var(--ok);
  }
  .chispa.mal path {
    stroke: var(--danger);
  }
  .pie-kpis {
    font-size: 13px;
    margin: 0 0 16px;
  }
  .graficas {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(420px, 100%), 1fr));
    gap: 18px;
    margin-bottom: 20px;
  }
  .tarjeta-grafica {
    margin: 0;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--hoja);
    padding: 14px 18px;
    min-width: 0;
  }
  .tarjeta-grafica figcaption {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;
    font-size: 13.5px;
  }
  .titulo {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-weight: 650;
    font-size: 15px;
  }
  .controles {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 10px;
    margin-bottom: 16px;
  }
  .controles .muted:not(:first-child) {
    margin-left: 14px;
  }
  .nombre-grupo {
    font-weight: 600;
    font-size: 14.5px;
  }
  .fija {
    table-layout: fixed;
    width: 100%;
  }
  .recorta {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .vacio {
    margin-left: 28px;
  }
  @media (max-width: 1100px) {
    .kpis {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .kpis > div {
      border-left: 0;
      border-top: 1px solid var(--border);
    }
  }
</style>
