<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import CabeceraIndicadores from '#lib/features/indicadores/CabeceraIndicadores.svelte';
  import { objetivosDe } from '#lib/features/indicadores/panel.ts';
  import {
    cuentasMes,
    fraseResumen,
    limitesMes,
    mesAnterior,
    valorar,
    variacion,
    type PorTipo,
  } from '#lib/features/informe/mes.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { euros, fecha, fechaLocal, numero, sumarDias } from '#lib/ui/formato.ts';
  import { conFicha } from '#lib/features/usuarios/ficha-breve.svelte.ts';

  /**
   * Informe mensual de mantenimiento para la dirección: indicadores de la UNE-EN 13306 y la UNE-EN 15341, órdenes
   * del mes, máquinas con más parada, costes, OEE (ISO 22400-2), inspecciones que caducan y acciones de mejora.
   * Se imprime o se guarda en PDF con el diálogo de impresión del navegador.
   */
  const sesion = leerSesion();
  const verCostes = sesion.puede('costes.ver');
  const verPreventivo = sesion.puede('preventivo.ver');
  const verMejora = sesion.puede('ordenes.ver_todas');

  const hoy = fechaLocal();
  // Por defecto, el mes que acaba de cerrarse.
  let mes = $state(mesAnterior(hoy.slice(0, 7)));
  const NOMBRES = [
    'enero',
    'febrero',
    'marzo',
    'abril',
    'mayo',
    'junio',
    'julio',
    'agosto',
    'septiembre',
    'octubre',
    'noviembre',
    'diciembre',
  ];
  const nombreMes = (m: string) => `${NOMBRES[Number(m.slice(5, 7)) - 1]} de ${m.slice(0, 4)}`;
  const soloMes = (m: string) => NOMBRES[Number(m.slice(5, 7)) - 1]!;
  const mayuscula = (t: string) => `${t[0]!.toUpperCase()}${t.slice(1)}`;
  const mesSiguiente = (m: string) => {
    const [a, n] = m.split('-').map(Number) as [number, number];
    return n === 12 ? `${a + 1}-01` : `${a}-${String(n + 1).padStart(2, '0')}`;
  };
  const org = sesion.yo?.organizacion?.nombre ?? 'GMAO';

  const datos = $derived.by(() => {
    const actual = limitesMes(mes);
    const previo = limitesMes(mesAnterior(mes));
    const anio = Number(mes.slice(0, 4));
    return Promise.all([
      api('GET', '/api/indicadores/resumen', { query: actual }),
      api('GET', '/api/indicadores/resumen', { query: previo }),
      api('GET', '/api/ordenes', { query: actual }),
      api('GET', '/api/indicadores/pareto', { query: { ...actual, dimension: 'activo', medida: 'horas_parada' } }),
      api('GET', '/api/oee', { query: actual }),
      verCostes ? api('GET', '/api/costes', { query: { anio } }) : Promise.resolve(null),
      verPreventivo ? api('GET', '/api/planes') : Promise.resolve([]),
      verMejora ? api('GET', '/api/acciones', { query: { abiertas: '1' } }) : Promise.resolve([]),
      api('GET', '/api/indicadores/objetivos', { query: { dia: actual.hasta } }).then(objetivosDe),
    ]).then(([r, ra, ordenes, pareto, oee, costes, planes, acciones, objetivos]) => {
      const limite = sumarDias(actual.hasta, 60);
      return {
        r,
        ra,
        objetivos,
        cuentas: cuentasMes(ordenes, mes),
        parada: pareto.barras.filter((b) => b.valor > 0).slice(0, 5),
        oee: oee.planta,
        costeMes: costes?.por_mes.find((m) => m.mes === mes) ?? null,
        inspecciones: planes
          .filter((p) => p.tipo_inspeccion && p.proxima_fecha && p.proxima_fecha <= limite)
          .sort((a, b) => (a.proxima_fecha ?? '').localeCompare(b.proxima_fecha ?? '')),
        acciones,
      };
    });
  });

  const pct = (n: number | null) => (n === null ? '—' : `${numero(n, 1)} %`);
  const pctOee = (n: number | null) => (n === null ? '—' : `${numero(n * 100, 1)} %`);
  const TIPOS: { clave: keyof PorTipo; nombre: string }[] = [
    { clave: 'correctiva', nombre: 'Correctivas' },
    { clave: 'preventiva', nombre: 'Preventivas' },
    { clave: 'mejora', nombre: 'Mejoras' },
    { clave: 'total', nombre: 'Total' },
  ];
</script>

<div class="no-imprimir">
  <CabeceraIndicadores actual="informe">
    {#snippet herramientas()}
      <button class="btn" type="button" aria-label="Mes anterior" onclick={() => (mes = mesAnterior(mes))}>
        <Icono nombre="chevron-left" tamano={15} />
      </button>
      <span class="mes" aria-live="polite">{mayuscula(nombreMes(mes).replace(' de ', ' '))}</span>
      <button
        class="btn"
        type="button"
        aria-label="Mes siguiente"
        disabled={mesSiguiente(mes) > hoy.slice(0, 7)}
        onclick={() => (mes = mesSiguiente(mes))}
      >
        <Icono nombre="chevron-right" tamano={15} />
      </button>
      <button class="btn" type="button" onclick={() => window.print()}>
        <Icono nombre="printer" tamano={15} />Imprimir
      </button>
      <button
        class="btn primario"
        type="button"
        title="En el diálogo de impresión, elige «Guardar como PDF»"
        onclick={() => window.print()}
      >
        <Icono nombre="download" tamano={15} />Descargar PDF
      </button>
    {/snippet}
  </CabeceraIndicadores>
</div>

<article class="hoja-informe">
  <header class="portada">
    <div>
      <h1>Informe de mantenimiento</h1>
      <p class="muted">
        {mayuscula(nombreMes(mes))} · del {fecha(limitesMes(mes).desde)} al {fecha(limitesMes(mes).hasta)} · hecho el
        {fecha(hoy)}
      </p>
    </div>
    <strong class="marca">{org}</strong>
  </header>
  <Cargando promesa={datos}>
    {#snippet children(d)}
      {@const mesA = soloMes(mesAnterior(mes))}
      {@const filas = [
        {
          n: 'Disponibilidad',
          a: d.r.disponibilidad,
          b: d.ra.disponibilidad,
          u: '%',
          obj: d.objetivos.disponibilidad ?? null,
          sube: true,
        },
        { n: 'MTBF (tiempo medio entre fallos)', a: d.r.mtbf, b: d.ra.mtbf, u: 'h', obj: null, sube: true },
        {
          n: 'MTTR (tiempo medio de reparación)',
          a: d.r.mttr,
          b: d.ra.mttr,
          u: 'h',
          obj: d.objetivos.mttr ?? null,
          sube: false,
        },
        {
          n: 'Preventivo sobre las horas de mantenimiento',
          a: d.r.porcentaje_preventivo,
          b: d.ra.porcentaje_preventivo,
          u: '%',
          obj: d.objetivos.preventivo ?? null,
          sube: true,
        },
        { n: 'Averías', a: d.r.fallos, b: d.ra.fallos, u: '', obj: null, sube: false },
        { n: 'Horas de parada por avería', a: d.r.horas_parada, b: d.ra.horas_parada, u: 'h', obj: null, sube: false },
      ]}
      <p class="en-resumen"><strong>En resumen:</strong> {fraseResumen(d.r, d.ra, d.objetivos)}</p>

      <section>
        <h2>Indicadores</h2>
        <table>
          <thead>
            <tr>
              <th>Indicador</th><th class="num">{mayuscula(soloMes(mes))}</th><th class="num">{mayuscula(mesA)}</th><th
                class="num"
              >
                Objetivo
              </th><th class="num"></th>
            </tr>
          </thead>
          <tbody>
            {#each filas as f (f.n)}
              {@const v = valorar(f.a, f.b, f.obj, f.sube)}
              <tr>
                <td>{f.n}</td>
                <td class="num">{f.a === null ? '—' : `${numero(f.a, 1)} ${f.u}`}</td>
                <td class="num">{f.b === null ? '—' : `${numero(f.b, 1)} ${f.u}`}</td>
                <td class="num">{f.obj === null ? '—' : `${f.sube ? '≥' : '≤'} ${numero(f.obj)} ${f.u}`}</td>
                <td class="num valoracion" class:bien={v?.bien === true} class:mal={v?.bien === false}>
                  {v?.texto ?? ''}
                </td>
              </tr>
            {/each}
            <tr>
              <td>OEE de la planta</td>
              <td class="num">{pctOee(d.oee.oee)}</td>
              <td class="num muted" colspan="3">
                {d.oee.disponibilidad === null
                  ? 'Sin partes de producción este mes'
                  : `Disponibilidad ${pctOee(d.oee.disponibilidad)} · rendimiento ${pctOee(d.oee.rendimiento)} · calidad ${pctOee(d.oee.calidad)}`}
              </td>
            </tr>
          </tbody>
        </table>
        <p class="muted nota">
          MTBF, MTTR y disponibilidad según la UNE-EN 13306:2018; proporción de preventivo, UNE-EN 15341:2019; OEE
          (disponibilidad × rendimiento × calidad), ISO 22400-2:2014. Los objetivos son los que se fija el taller.
        </p>
      </section>

      <section>
        <h2>Órdenes</h2>
        <table>
          <thead>
            <tr>
              <th>Tipo</th><th class="num">Abiertas en el mes</th><th class="num">Terminadas en el mes</th><th
                class="num"
              >
                Pendientes a fin de mes
              </th>
            </tr>
          </thead>
          <tbody>
            {#each TIPOS as t (t.clave)}
              <tr class:total={t.clave === 'total'}>
                <td>{t.nombre}</td>
                <td class="num">{d.cuentas.recibidas[t.clave]}</td>
                <td class="num">{d.cuentas.terminadas[t.clave]}</td>
                <td class="num">{d.cuentas.pendientes[t.clave]}</td>
              </tr>
            {/each}
          </tbody>
        </table>
        <p class="muted nota">
          Preventivas abiertas en el mes y ya hechas: <strong>{pct(d.cuentas.cumplimientoPreventivo)}</strong>.
        </p>
      </section>

      <section>
        <h2>Máquinas con más horas de parada</h2>
        {#if d.parada.length}
          <table>
            <thead><tr><th>Máquina</th><th class="num">Horas de parada</th><th class="num">% del total</th></tr></thead>
            <tbody>
              {#each d.parada as b (b.clave)}
                <tr>
                  <td>{b.clave}</td><td class="num">{numero(b.valor, 1)} h</td><td class="num">
                    {numero(b.porcentaje, 1)} %
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        {:else}
          <p class="muted">Ninguna máquina estuvo parada por avería este mes.</p>
        {/if}
      </section>

      {#if verCostes}
        <section>
          <h2>Costes</h2>
          {#if d.costeMes}
            {@const c = d.costeMes}
            <table>
              <tbody>
                <tr><td>Mano de obra</td><td class="num">{euros(c.mano_obra)}</td></tr>
                <tr><td>Repuestos del almacén</td><td class="num">{euros(c.repuestos)}</td></tr>
                <tr><td>Otros materiales</td><td class="num">{euros(c.otros_materiales)}</td></tr>
                <tr><td>Servicios externos</td><td class="num">{euros(c.externo)}</td></tr>
                <tr class="total"><td>Total</td><td class="num">{euros(c.total)}</td></tr>
                <tr>
                  <td>Presupuesto del mes</td>
                  <td class="num">{c.presupuesto ? euros(c.presupuesto) : 'Sin presupuesto'}</td>
                </tr>
                {#if c.presupuesto}
                  <tr class:sobre={c.total > c.presupuesto}>
                    <td>Desviación</td>
                    <td class="num">{variacion(((c.total - c.presupuesto) / c.presupuesto) * 100, 0)} %</td>
                  </tr>
                {/if}
              </tbody>
            </table>
          {:else}
            <p class="muted">No hay costes este mes.</p>
          {/if}
        </section>
      {/if}

      {#if verPreventivo}
        <section>
          <h2>Inspecciones obligatorias caducadas o que caducan en 60 días</h2>
          {#if d.inspecciones.length}
            <table>
              <thead><tr><th>Inspección</th><th>Máquina</th><th>Caduca</th><th>Quién la hace</th></tr></thead>
              <tbody>
                {#each d.inspecciones as p (p.id)}
                  <tr class:sobre={(p.proxima_fecha ?? '') < hoy}>
                    <td>{p.tipo_inspeccion_nombre ?? p.titulo}</td>
                    <td>{p.activo_codigo} · {p.activo_nombre}</td>
                    <td>{fecha(p.proxima_fecha)}{(p.proxima_fecha ?? '') < hoy ? ' (caducada)' : ''}</td>
                    <td>{p.proveedor ?? 'Personal propio'}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          {:else}
            <p class="muted">Ninguna.</p>
          {/if}
        </section>
      {/if}

      {#if verMejora}
        <section>
          <h2>Acciones de mejora abiertas</h2>
          {#if d.acciones.length}
            <table>
              <thead><tr><th>Acción</th><th>Responsable</th><th>Fecha límite</th><th>Estado</th></tr></thead>
              <tbody>
                {#each d.acciones as a (a.id)}
                  <tr class:sobre={!!a.fecha_limite && a.fecha_limite < hoy}>
                    <td>{a.titulo}</td>
                    <td><span {...conFicha(a.responsable_id, a.responsable)}>{a.responsable ?? '—'}</span></td>
                    <td>{fecha(a.fecha_limite)}</td>
                    <td>{a.estado === 'en_curso' ? 'En curso' : 'Pendiente'}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          {:else}
            <p class="muted">No hay acciones abiertas.</p>
          {/if}
        </section>
      {/if}

      <section class="firma">
        <p>Revisado por: ______________________________</p>
        <p>Fecha y firma: ______________________________</p>
      </section>
    {/snippet}
  </Cargando>
</article>

<style>
  .mes {
    border: 1px solid var(--border);
    border-radius: 7px;
    background: var(--hoja);
    padding: 5px 14px;
    font-size: 14px;
    min-width: 140px;
    text-align: center;
  }
  .hoja-informe {
    max-width: 920px;
    margin: 4px auto 24px;
    background: var(--hoja);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 40px 52px 48px;
  }
  .portada {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 16px;
  }
  .portada h1 {
    margin: 0;
    font-size: 28px;
  }
  .portada p {
    margin: 6px 0 0;
  }
  .marca {
    font-size: 18px;
    min-width: 0;
    overflow-wrap: anywhere;
    text-align: right;
  }
  .en-resumen {
    background: var(--panel-2);
    border-radius: 8px;
    padding: 12px 16px;
    margin: 22px 0 8px;
    line-height: 1.55;
  }
  section {
    margin-top: 26px;
  }
  section :global(h2),
  h2 {
    font-size: 17px;
    margin: 0 0 6px;
    padding-bottom: 8px;
    border-bottom: 1.5px solid var(--text);
  }
  table {
    width: 100%;
    border: 0;
    border-radius: 0;
    background: transparent;
  }
  td,
  th {
    padding-left: 6px;
    padding-right: 6px;
  }
  /* El detalle del OEE ocupa varias columnas, pero es un dato más: ni centrado ni con más alto que los demás. */
  td.num[colspan] {
    text-align: right;
    padding: 9px 6px;
  }
  tbody tr:last-child td {
    border-bottom: 1px solid var(--border);
  }
  .valoracion {
    font-size: 13.5px;
  }
  .valoracion.bien {
    color: var(--ok);
  }
  .valoracion.mal {
    color: var(--danger);
  }
  @media print {
    .hoja-informe {
      border: 0;
      padding: 0;
      margin: 0;
      max-width: none;
    }
    .portada {
      border-bottom: 2px solid var(--text);
      padding-bottom: 12px;
    }
    .en-resumen {
      border: 1px solid var(--border);
      margin: 18px 0 0;
    }
    /* Un apartado que cabe entero en una página no se parte. */
    section {
      margin-top: 24px;
      break-inside: avoid;
    }
    h2 {
      border-bottom: 0;
      padding-bottom: 0;
      margin-bottom: 4px;
    }
    td,
    td.num[colspan],
    th {
      padding: 6px 8px;
    }
  }
  .nota {
    font-size: 13px;
  }
  .total td {
    font-weight: 700;
  }
  .sobre td {
    color: var(--danger);
  }
  .firma {
    margin-top: 40px;
    display: flex;
    gap: 48px;
    flex-wrap: wrap;
  }
  @media screen {
    .firma {
      display: none;
    }
  }
</style>
