<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import { cuentasMes, limitesMes, mesAnterior, variacion, type PorTipo } from '#lib/features/informe/mes.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { euros, fecha, fechaLocal, numero, sumarDias } from '#lib/ui/formato.ts';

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
    ]).then(([r, ra, ordenes, pareto, oee, costes, planes, acciones]) => {
      const limite = sumarDias(actual.hasta, 60);
      return {
        r,
        ra,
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

<div class="fila cabeza">
  <h1>Informe de mantenimiento · {nombreMes(mes)}</h1>
  <span class="fila no-imprimir">
    <label class="campo en-linea">
      <span>Mes</span>
      <input type="month" bind:value={mes} max={hoy.slice(0, 7)} required />
    </label>
    <button class="btn primario" type="button" onclick={() => window.print()}>Imprimir o guardar en PDF</button>
  </span>
</div>
<p class="muted">Del {fecha(limitesMes(mes).desde)} al {fecha(limitesMes(mes).hasta)}. Hecho el {fecha(hoy)}.</p>

<Cargando promesa={datos}>
  {#snippet children(d)}
    <section>
      <h2>Indicadores</h2>
      <table>
        <thead>
          <tr>
            <th>Indicador</th><th class="num">Este mes</th><th class="num">Mes anterior</th><th class="num">
              Diferencia
            </th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Averías</td>
            <td class="num">{d.r.fallos}</td>
            <td class="num">{d.ra.fallos}</td>
            <td class="num">{variacion(d.r.fallos, d.ra.fallos, 0)}</td>
          </tr>
          <tr>
            <td>Horas de parada por avería</td>
            <td class="num">{numero(d.r.horas_parada, 1)} h</td>
            <td class="num">{numero(d.ra.horas_parada, 1)} h</td>
            <td class="num">{variacion(d.r.horas_parada, d.ra.horas_parada)}</td>
          </tr>
          <tr>
            <td>MTBF (tiempo medio entre fallos)</td>
            <td class="num">{numero(d.r.mtbf, 1)} h</td>
            <td class="num">{numero(d.ra.mtbf, 1)} h</td>
            <td class="num">{variacion(d.r.mtbf, d.ra.mtbf)}</td>
          </tr>
          <tr>
            <td>MTTR (tiempo medio de reparación)</td>
            <td class="num">{numero(d.r.mttr, 1)} h</td>
            <td class="num">{numero(d.ra.mttr, 1)} h</td>
            <td class="num">{variacion(d.r.mttr, d.ra.mttr)}</td>
          </tr>
          <tr>
            <td>Disponibilidad</td>
            <td class="num">{pct(d.r.disponibilidad)}</td>
            <td class="num">{pct(d.ra.disponibilidad)}</td>
            <td class="num">{variacion(d.r.disponibilidad, d.ra.disponibilidad)}</td>
          </tr>
          <tr>
            <td>Proporción de preventivo</td>
            <td class="num">{pct(d.r.porcentaje_preventivo)}</td>
            <td class="num">{pct(d.ra.porcentaje_preventivo)}</td>
            <td class="num">{variacion(d.r.porcentaje_preventivo, d.ra.porcentaje_preventivo)}</td>
          </tr>
          <tr>
            <td>OEE de la planta</td>
            <td class="num">{pctOee(d.oee.oee)}</td>
            <td class="num muted" colspan="2">
              {d.oee.disponibilidad === null
                ? 'Sin partes de producción este mes'
                : `Disponibilidad ${pctOee(d.oee.disponibilidad)} · rendimiento ${pctOee(d.oee.rendimiento)} · calidad ${pctOee(d.oee.calidad)}`}
            </td>
          </tr>
        </tbody>
      </table>
      <p class="muted nota">
        MTBF, MTTR y disponibilidad según la UNE-EN 13306:2018; proporción de preventivo, UNE-EN 15341:2019; OEE
        (disponibilidad × rendimiento × calidad), ISO 22400-2:2014. Sin partes de producción no hay OEE.
      </p>
    </section>

    <section>
      <h2>Órdenes</h2>
      <table>
        <thead>
          <tr>
            <th></th>
            {#each TIPOS as t (t.clave)}<th class="num">{t.nombre}</th>{/each}
          </tr>
        </thead>
        <tbody>
          {#each [{ n: 'Abiertas en el mes', v: d.cuentas.recibidas }, { n: 'Terminadas en el mes', v: d.cuentas.terminadas }, { n: 'Pendientes a fin de mes', v: d.cuentas.pendientes }] as fila (fila.n)}
            <tr>
              <td>{fila.n}</td>
              {#each TIPOS as t (t.clave)}<td class="num">{fila.v[t.clave]}</td>{/each}
            </tr>
          {/each}
        </tbody>
      </table>
      <p>
        Preventivas del mes ya hechas: <strong>{pct(d.cuentas.cumplimientoPreventivo)}</strong>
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
                  <td>{a.responsable ?? '—'}</td>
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

<style>
  .cabeza {
    justify-content: space-between;
    flex-wrap: wrap;
  }
  .en-linea {
    flex-direction: row;
    align-items: center;
    gap: 8px;
  }
  section {
    margin-top: 24px;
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
