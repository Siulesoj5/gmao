<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import CostesAcumulado from '#lib/features/costes/CostesAcumulado.svelte';
  import CostesMes from '#lib/features/costes/CostesMes.svelte';
  import MesesCerrados from '#lib/features/costes/MesesCerrados.svelte';
  import ClasesHora from '#lib/features/costes/ClasesHora.svelte';
  import PresupuestoAprobado from '#lib/features/costes/PresupuestoAprobado.svelte';
  import RepartoMeses from '#lib/features/costes/RepartoMeses.svelte';
  import SinPresupuesto from '#lib/features/costes/SinPresupuesto.svelte';
  import FinDeAnio from '#lib/features/costes/FinDeAnio.svelte';
  import Imprevistos from '#lib/features/costes/Imprevistos.svelte';
  import GastosSueltos from '#lib/features/costes/GastosSueltos.svelte';
  import {
    fraccionAnio,
    fraccionPrevista,
    GRUPOS_PRESUPUESTO,
    grupoPresupuesto,
    propuesta,
  } from '#lib/features/costes/resumen.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { descargarCsv, eurosRedondos as euros, fechaLocal, numero } from '#lib/ui/formato.ts';
  import Grupo from '#lib/ui/Grupo.svelte';
  import { Plegados, Recordado } from '#lib/ui/recordar.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Costes de mantenimiento frente al presupuesto. Cuentan las órdenes terminadas, en el mes en que se terminaron:
   * mano de obra (partes de horas por el coste por hora de cada persona), repuestos del almacén, otros materiales y
   * servicios externos. El coste de mantenimiento es uno de los indicadores económicos de la UNE-EN 15341:2019 (E3).
   * Se suman los gastos sin orden: cuotas de contratos, facturas sueltas y abonos (lib/features/costes/GastosSueltos).
   */
  const sesion = leerSesion();
  const gestiona = sesion.puede('costes.gestionar');
  const hoy = fechaLocal();
  let anio = $state(Number(hoy.slice(0, 4)));
  /** Qué parte del presupuesto debería llevarse gastada hoy: la del año que ha pasado o la que diga su reparto. */
  const toca = (c: { meses_pct: number[] | null; por_mes: { presupuesto: number }[] }) =>
    c.meses_pct
      ? fraccionPrevista(
          c.por_mes.map((m) => m.presupuesto),
          anio,
          hoy,
        )
      : fraccionAnio(anio, hoy);
  const mesActual = $derived(anio < Number(hoy.slice(0, 4)) ? 13 : Number(hoy.slice(5, 7)));

  const PESTANAS = [
    { valor: 'resumen', nombre: 'Resumen', icono: 'indicadores' },
    { valor: 'maquinas', nombre: 'Por máquina', icono: 'activos' },
    { valor: 'gastos', nombre: 'Gastos sin orden', icono: 'euro' },
    { valor: 'presupuesto', nombre: 'Presupuesto', icono: 'wallet' },
  ] as const;
  type Pestana = (typeof PESTANAS)[number]['valor'];
  const pestana = new Recordado<Pestana>(
    'costes.pestana',
    'resumen',
    PESTANAS.map((p) => p.valor),
  );
  const plegados = new Plegados('costes.maquinas', ['sin']);
  const plegadosZonas = new Plegados('costes.zonas');

  let version = $state(0);
  const costes = $derived.by(() => {
    void version;
    return api('GET', '/api/costes', { query: { anio } });
  });
  /** Solo el año en curso se acaba de gastar. */
  const acabara = $derived.by(() => {
    void version;
    return anio === Number(hoy.slice(0, 4)) ? api('GET', '/api/costes/fin-de-anio') : Promise.resolve(null);
  });
  const resumen = $derived(Promise.all([costes, acabara]));
  const anterior = $derived(api('GET', '/api/costes', { query: { anio: anio - 1 } }));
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
  const pct = (v: number) => `${numero(v * 100, 0)} %`;
  const conSignoPct = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${numero(Math.abs(v) * 100, 0)} %`;
  const conSigno = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${euros(Math.abs(v))}`;

  // ─── Reparto del presupuesto ───
  // Para cada máquina: lo gastado los tres años anteriores (para proponer) y este, y su presupuesto. Las cifras que se
  // escriben se guardan juntas al pulsar «Guardar presupuesto».
  const reparto = $derived.by(() => {
    void version;
    if (!gestiona || pestana.valor !== 'presupuesto') return null;
    const gastos = Promise.all([0, 1, 2, 3].map((k) => api('GET', '/api/costes', { query: { anio: anio - k } })));
    return Promise.all([
      api('GET', '/api/activos'),
      api('GET', '/api/costes/presupuestos', { query: { anio } }),
      api('GET', '/api/costes/presupuestos', { query: { anio: anio - 1 } }),
      api('GET', '/api/costes/presupuestos/aprobacion', { query: { anio } }),
      gastos,
    ]).then(([activos, pres, presAnterior, aprobacion, [este, ...antes]]) => ({
      ...{ activos, pres, presAnterior, aprobacion, gastos: antes, este },
    }));
  });
  let cambios = $state<Record<string, { importe: number | null; notas: string }>>({});
  let cambiandoTotal = $state(false);
  /** Por qué se cambia un presupuesto que ya está aprobado. */
  let motivo = $state('');
  const form = new EstadoForm();
  const clave = (activo: number | null) => String(activo ?? 'planta');
  const nCambios = $derived(Object.keys(cambios).length);

  function poner(activo: number | null, importe: number | null, notas: string) {
    cambios = { ...cambios, [clave(activo)]: { importe, notas } };
  }

  function guardar(
    pres: readonly { id: number; activo_id: number | null; importe: number; notas: string }[],
    aprobado: boolean,
  ) {
    const deAnio = anio;
    void form.run(async () => {
      for (const [k, v] of Object.entries(cambios)) {
        const activo_id = k === 'planta' ? null : Number(k);
        const existente = pres.find((p) => p.activo_id === activo_id);
        if (!aprobado && (v.importe === null || v.importe <= 0)) {
          if (existente) await api('DELETE', '/api/costes/presupuestos/{id}', { params: { id: existente.id } });
        } else {
          await api('PUT', '/api/costes/presupuestos', {
            body: { anio, activo_id, importe: v.importe ?? 0, notas: v.notas.trim(), motivo },
          });
        }
      }
      const tocados = Object.keys(cambios).map((k) => (k === 'planta' ? null : Number(k)));
      if (aprobado) avisos.ok('Presupuesto guardado');
      else
        avisos.hecho(
          'Presupuesto guardado',
          async () => {
            const ahora = await api('GET', '/api/costes/presupuestos', { query: { anio: deAnio } });
            for (const activo_id of tocados) {
              const antes = pres.find((p) => p.activo_id === activo_id);
              const nuevo = ahora.find((p) => p.activo_id === activo_id);
              if (antes) {
                const { importe, notas } = antes;
                await api('PUT', '/api/costes/presupuestos', { body: { anio: deAnio, activo_id, importe, notas } });
              } else if (nuevo) await api('DELETE', '/api/costes/presupuestos/{id}', { params: { id: nuevo.id } });
            }
          },
          () => version++,
        );
      motivo = '';
      cambios = {};
      cambiandoTotal = false;
      version++;
    });
  }

  function cambiarAnio(d: number) {
    anio += d;
    cambios = {};
    cambiandoTotal = false;
  }
</script>

<div class="cabecera">
  <h1>Costes y presupuestos</h1>
  <span class="anio" role="group" aria-label="Año">
    <button class="btn" type="button" aria-label="Año anterior" onclick={() => cambiarAnio(-1)}>
      <Icono nombre="arrow-left" tamano={15} />
    </button>
    <strong>{anio}</strong>
    <button class="btn" type="button" aria-label="Año siguiente" onclick={() => cambiarAnio(1)}>
      <Icono nombre="chevron-right" tamano={15} />
    </button>
  </span>
  <div class="herramientas">
    <Cargando promesa={costes} callado>
      {#snippet children(c)}
        <button
          class="btn"
          type="button"
          onclick={() =>
            descargarCsv(
              `costes-${anio}.csv`,
              ['Mes', 'Mano de obra', 'Repuestos', 'Otros materiales', 'Externo', 'Total', 'Presupuesto'],
              c.por_mes.map((m, i) => [
                NOMBRES[i]!,
                m.mano_obra,
                m.repuestos,
                m.otros_materiales,
                m.externo,
                m.total,
                m.presupuesto,
              ]),
            )}
        >
          <Icono nombre="download" tamano={15} />Exportar
        </button>
      {/snippet}
    </Cargando>
  </div>
</div>

<div class="pestanas" role="group" aria-label="Apartado">
  {#each PESTANAS.filter((p) => gestiona || p.valor !== 'presupuesto') as p (p.valor)}
    <button type="button" aria-pressed={pestana.valor === p.valor} onclick={() => pestana.poner(p.valor)}>
      <Icono nombre={p.icono} tamano={15} />{p.nombre}
    </button>
  {/each}
</div>

{#snippet consumo(total: number, presupuesto: number | null, fraccion: number)}
  {#if presupuesto}
    {@const g = grupoPresupuesto(total, presupuesto, fraccion)}
    <span class="consumo">
      <span><b class={g}>{pct(total / presupuesto)}</b> de {euros(presupuesto)}</span>
      <span class="barra {g}" style:--lleno={Math.min(1, total / presupuesto)} style:--marca={fraccion}></span>
    </span>
  {:else}<span class="muted">sin presupuesto</span>{/if}
{/snippet}

{#if pestana.valor === 'resumen'}
  <Cargando promesa={resumen}>
    {#snippet children([c, fin])}
      {@const prevision = fin?.total ?? null}
      {@const tipos = [
        ['Correctivo', c.por_tipo.correctiva],
        ['Preventivo', c.por_tipo.preventiva],
        ['Mejora', c.por_tipo.mejora],
        ['Sin orden', c.por_tipo.general],
      ] as const}
      {@const maximo = Math.max(1, ...tipos.map(([, t]) => t.total))}
      <div class="cifras">
        <div><span class="grande">{euros(c.real)}</span> gastado en {anio}</div>
        {#if c.presupuesto}
          <div>
            <span class="grande" class:alerta={c.real > c.presupuesto}>{pct(c.real / c.presupuesto)}</span>
            de los {euros(c.presupuesto)} del presupuesto
          </div>
        {:else}
          <div>
            <span class="grande vacia">Sin presupuesto</span>
            {#if gestiona}
              <button class="enlace" type="button" onclick={() => pestana.poner('presupuesto')}>
                Poner el presupuesto del año
              </button>
            {:else}
              para {anio}
            {/if}
          </div>
        {/if}
        {#if c.meses_pct && c.presupuesto && anio === Number(hoy.slice(0, 4))}
          <div>
            <span class="grande" class:alerta={c.real > c.presupuesto * toca(c)}>{euros(c.presupuesto * toca(c))}</span>
            es lo que tocaba llevar gastado hoy
          </div>
        {/if}
        {#if prevision !== null}
          <div>
            <span class="grande" class:alerta={!!c.presupuesto && prevision > c.presupuesto}>{euros(prevision)}</span>
            previsión al cierre{c.presupuesto
              ? ` · ${prevision > c.presupuesto ? '+' : '−'}${numero(Math.abs((prevision - c.presupuesto) / c.presupuesto) * 100, 0)} % del presupuesto`
              : ''}
          </div>
        {/if}
        <Cargando promesa={anterior} callado>
          {#snippet children(a)}
            {#if a.real > 0}
              <div>
                <span class="grande">{conSignoPct(c.real / a.real - 1)}</span>
                frente a {anio - 1} ({euros(a.real)})
              </div>
            {/if}
          {/snippet}
        </Cargando>
      </div>

      {@const decidido = c.comprometido.cuotas + c.comprometido.trabajos + c.comprometido.por_aprobar}
      {#if decidido || c.guardado || c.recuperado || c.por_confirmar || c.inversion || (c.disponible !== null && c.sin_maquina)}
        <section class="hoja">
          <h2 class="doc-seccion"><Icono nombre="wallet" tamano={17} />Lo que queda por gastar</h2>
          <table class="lineas">
            <tbody>
              {#if c.presupuesto}
                <tr>
                  <td>
                    Presupuesto de {anio}
                    {#if c.presupuesto_inicial !== c.presupuesto}
                      <span class="muted">(al aprobarlo eran {euros(c.presupuesto_inicial)})</span>
                    {/if}
                  </td>
                  <td class="num">{euros(c.presupuesto)}</td>
                </tr>
              {/if}
              <tr>
                <td>
                  Gastado
                  {#if c.por_confirmar}
                    <span class="muted">({euros(c.por_confirmar)} son un cálculo, a falta de la factura)</span>
                  {/if}
                  {#if c.inversion}<span class="muted">({euros(c.inversion)} son inversión)</span>{/if}
                </td>
                <td class="num">−{euros(c.real)}</td>
              </tr>
              {#if c.recuperado}
                <tr><td>Ha vuelto en abonos y garantías</td><td class="num">+{euros(c.recuperado)}</td></tr>
              {/if}
              {#if c.comprometido.cuotas}
                <tr>
                  <td>Cuotas de contratos que faltan este año</td><td class="num">−{euros(c.comprometido.cuotas)}</td>
                </tr>
              {/if}
              {#if c.comprometido.trabajos}
                <tr>
                  <td>Trabajos encargados a proveedores sin terminar</td>
                  <td class="num">−{euros(c.comprometido.trabajos)}</td>
                </tr>
              {/if}
              {#if c.guardado}
                <tr><td>Guardado para imprevistos</td><td class="num">−{euros(c.guardado)}</td></tr>
              {/if}
              {#if c.disponible !== null}
                <tr>
                  <td><b>{c.disponible < 0 ? 'Falta' : 'Queda libre'}</b></td>
                  <td class="num" class:alerta={c.disponible < 0}><b>{euros(Math.abs(c.disponible))}</b></td>
                </tr>
              {/if}
              {#if c.comprometido.por_aprobar}
                <tr>
                  <td class="muted">Encargos que esperan aprobación, sin restar todavía</td>
                  <td class="num muted">{euros(c.comprometido.por_aprobar)}</td>
                </tr>
              {/if}
            </tbody>
          </table>
        </section>
      {/if}
      {#if fin}<FinDeAnio d={fin} />{/if}
      <Imprevistos {anio} {gestiona} alCambiar={() => version++} />
      {#if c.faltan_datos.length}
        <details class="hoja faltan">
          <summary>
            {c.faltan_datos.length === 1
              ? 'A una orden terminada le falta un dato'
              : `A ${c.faltan_datos.length} órdenes terminadas les faltan datos`}, así que el gasto real es mayor
          </summary>
          <ul>
            {#each c.faltan_datos as o (o.id)}
              <li>
                <a href={resolve('/ordenes/[id]', { id: String(o.id) })}>{o.titulo}</a>
                <span class="muted">
                  {o.activo_codigo} · {[
                    o.sin_tarifa ? 'no se sabe lo que cuesta la hora de quien la hizo' : '',
                    o.sin_factura ? 'falta lo que cobró el proveedor' : '',
                  ]
                    .filter(Boolean)
                    .join(' y ')}
                </span>
              </li>
            {/each}
          </ul>
        </details>
      {/if}

      <section class="hoja graficas">
        {#await anterior}
          <CostesAcumulado
            {anio}
            meses={c.por_mes.map((m) => m.total)}
            presupuesto={c.presupuesto}
            porMes={c.meses_pct ? c.por_mes.map((m) => m.presupuesto) : null}
            {prevision}
            {mesActual}
          />
        {:then a}
          <CostesAcumulado
            {anio}
            meses={c.por_mes.map((m) => m.total)}
            anteriores={a.real > 0 ? a.por_mes.map((m) => m.total) : null}
            presupuesto={c.presupuesto}
            porMes={c.meses_pct ? c.por_mes.map((m) => m.presupuesto) : null}
            {prevision}
            {mesActual}
          />
        {/await}
        <div class="cada-mes">
          <CostesMes meses={c.por_mes} {mesActual} titulo="Cada mes" alto={130} />
        </div>
      </section>

      <div class="dos">
        <section class="hoja">
          <h2 class="doc-seccion"><Icono nombre="blocks" tamano={17} />Por tipo de mantenimiento</h2>
          <table class="lineas tipos">
            <tbody>
              {#each tipos as [n, t] (n)}
                <tr
                  title="Mano de obra {euros(t.mano_obra)} · repuestos y materiales {euros(
                    t.repuestos + t.otros_materiales,
                  )} · servicios externos {euros(t.externo)}"
                >
                  <td class="tipo">{n}</td>
                  <td>
                    <span class="apilada" style:width="{(t.total / maximo) * 100}%">
                      <i class="s1" style:flex-grow={t.mano_obra}></i>
                      <i class="s3" style:flex-grow={t.repuestos + t.otros_materiales}></i>
                      <i class="s2" style:flex-grow={t.externo}></i>
                    </span>
                  </td>
                  <td class="num">{euros(t.total)}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </section>
        <section class="hoja">
          <h2 class="doc-seccion">
            <Icono nombre="activos" tamano={17} />Las cinco máquinas que más cuestan
            <button class="enlace" type="button" onclick={() => pestana.poner('maquinas')}>Ver todas</button>
          </h2>
          <table class="lineas">
            <tbody>
              {#each [...c.por_maquina].sort((a, b) => b.total - a.total).slice(0, 5) as m (m.activo_id)}
                <tr>
                  <td>
                    <a class="maquina" href={resolve('/activos/[id]', { id: String(m.activo_id) })}>
                      {m.codigo} · {m.nombre}
                    </a>
                  </td>
                  <td class="num" class:alerta={m.presupuesto !== null && m.total > m.presupuesto}>
                    {euros(m.total)}
                  </td>
                </tr>
              {:else}
                <tr><td class="muted">Ningún gasto este año.</td></tr>
              {/each}
            </tbody>
          </table>
        </section>
      </div>
      <SinPresupuesto {anio} {gestiona} />
      <MesesCerrados costes={c} nombres={NOMBRES} {mesActual} {gestiona} alCambiar={() => version++} />
      <p class="muted nota">
        Cuentan las órdenes terminadas, en el mes en que se terminaron, y los gastos sin orden, en el de su fecha. El
        presupuesto de cada mes es {c.meses_pct ? 'el que dice su reparto' : 'el anual entre 12'}.
      </p>
    {/snippet}
  </Cargando>
{:else if pestana.valor === 'gastos'}
  <GastosSueltos {anio} {gestiona} alCambiar={() => version++} />
{:else if pestana.valor === 'maquinas'}
  <Cargando promesa={costes}>
    {#snippet children(c)}
      {@const fraccion = toca(c)}
      {@const grupos = GRUPOS_PRESUPUESTO.map((g) => ({
        ...g,
        maquinas: c.por_maquina
          .filter((m) => grupoPresupuesto(m.total, m.presupuesto, fraccion) === g.clave)
          .sort((a, b) => b.total - a.total),
      }))}
      {@const pasan = grupos[0]?.maquinas.length ?? 0}
      <p class="resumen">
        <span><b>{c.por_maquina.length}</b> máquinas con gasto</span>
        <span class:alerta={pasan > 0}><b>{pasan}</b> se pasan del presupuesto</span>
        <span>
          <b>{pct(fraccion)}</b>
          {c.meses_pct ? 'del presupuesto tocaría llevar' : 'del año transcurrido'} · la marca de cada barra indica hasta
          dónde debería ir
        </span>
      </p>
      {#each grupos as g (g.clave)}
        {#if g.maquinas.length}
          <Grupo
            nombre={g.nombre}
            n={g.maquinas.length}
            plegado={plegados.plegado(g.clave)}
            alternar={() => plegados.alternar(g.clave)}
          >
            {#snippet cabeza()}<span class="chapa {g.tono}">{g.nombre}</span>{/snippet}
            <div class="tabla-ancha">
              <table class="fija">
                <colgroup>
                  <col /><col style:width="120px" /><col style:width="120px" /><col style:width="110px" /><col
                    style:width="110px"
                  /><col style:width="230px" /><col style:width="110px" />
                </colgroup>
                <thead>
                  <tr>
                    <th>Máquina</th><th class="num">Mano de obra</th><th class="num">Repuestos</th>
                    <th class="num">Externo</th><th class="num">Total</th><th>Presupuesto consumido</th>
                    <th class="num">Desviación</th>
                  </tr>
                </thead>
                <tbody>
                  {#each g.maquinas as m (m.activo_id)}
                    <tr>
                      <td class="nombre-celda">
                        <a href={resolve('/activos/[id]', { id: String(m.activo_id) })}>{m.nombre}</a>
                        <span class="codigo">{m.codigo}</span>
                      </td>
                      <td class="num">{euros(m.mano_obra)}</td>
                      <td class="num">{euros(m.repuestos + m.otros_materiales)}</td>
                      <td class="num">{euros(m.externo)}</td>
                      <td class="num"><b>{euros(m.total)}</b></td>
                      <td>{@render consumo(m.total, m.presupuesto, fraccion)}</td>
                      <td class="num" class:alerta={m.presupuesto !== null && m.total > m.presupuesto}>
                        {m.presupuesto === null ? '—' : conSigno(m.total - m.presupuesto)}
                      </td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
          </Grupo>
        {/if}
      {:else}
        <p class="muted vacio">Ningún gasto este año.</p>
      {/each}
      {#if !c.por_maquina.length}<p class="muted vacio">Ningún gasto en {anio}.</p>{/if}
      {#if c.por_centro.some((x) => x.codigo !== null)}
        <h2>Por centro de coste</h2>
        <table class="centros">
          <thead><tr><th>Centro</th><th class="num">Gastado</th></tr></thead>
          <tbody>
            {#each c.por_centro as x (x.codigo)}
              <tr><td>{x.nombre ?? 'Sin centro de coste'}</td><td class="num">{euros(x.total)}</td></tr>
            {/each}
          </tbody>
        </table>
      {/if}
    {/snippet}
  </Cargando>
{:else if reparto}
  <Cargando promesa={reparto}>
    {#snippet children(r)}
      {@const planta = r.pres.find((p) => p.activo_id === null)}
      {@const presDe = (id: number) => r.pres.find((p) => p.activo_id === id)}
      {@const importeDe = (id: number) =>
        cambios[clave(id)] ? cambios[clave(id)]!.importe : (presDe(id)?.importe ?? null)}
      {@const gastoDe = (c: { por_maquina: { activo_id: number; total: number }[] } | undefined, id: number) =>
        c?.por_maquina.find((m) => m.activo_id === id)?.total ?? 0}
      {@const total = cambios.planta ? cambios.planta.importe : (planta?.importe ?? null)}
      {@const zonas = [...new Set(r.activos.map((a) => a.ubicacion || 'Sin ubicación'))].sort()}
      {@const asignado = (zona?: string) =>
        r.activos
          .filter((a) => !zona || (a.ubicacion || 'Sin ubicación') === zona)
          .reduce((s, a) => s + (importeDe(a.id) ?? 0), 0)}
      {@const sumaMaquinas = asignado()}
      {@const COLORES = [
        'var(--serie-1)',
        'var(--serie-2)',
        'var(--violeta)',
        'var(--ok)',
        'var(--warn)',
        'var(--serie-3)',
      ]}
      {@const tope = Math.max(total ?? 0, sumaMaquinas, 1)}

      <PresupuestoAprobado
        datos={r.aprobacion}
        {anio}
        maquinas={r.activos.map((a) => ({
          ...{ id: a.id, codigo: a.codigo, nombre: a.nombre, importe: presDe(a.id)?.importe ?? 0 },
        }))}
        alCambiar={() => version++}
      />
      {#if total || sumaMaquinas}
        {#key r}
          <RepartoMeses
            {anio}
            presupuesto={r.este?.presupuesto ?? 0}
            pct={r.este?.meses_pct ?? null}
            anterior={(r.gastos[0]?.por_mes ?? []).map((m) => m.total)}
            aprobado={!!r.aprobacion.aprobado}
            alCambiar={() => version++}
          />
        {/key}
      {/if}
      <section class="hoja total">
        <div class="total-cabeza">
          {#if cambiandoTotal}
            <label class="importe grande-input">
              <input
                type="number"
                max="10000000000"
                min="0"
                step="100"
                aria-label="Presupuesto total del año"
                value={total ?? ''}
                oninput={(e) => {
                  const v = (e.currentTarget as HTMLInputElement).value;
                  poner(null, v === '' ? null : Number(v), planta?.notas ?? '');
                }}
              />
              <span>€</span>
            </label>
          {:else}
            <span class="cifra">{total ? euros(total) : euros(sumaMaquinas)}</span>
          {/if}
          <span class="muted">
            {total ? `presupuesto de mantenimiento para ${anio}` : `suma de las máquinas (no hay total para ${anio})`}
            · {euros(sumaMaquinas)} repartidos por máquina
          </span>
          <span class="fila acciones">
            <button
              class="btn"
              type="button"
              onclick={() => {
                for (const p of r.presAnterior) poner(p.activo_id, p.importe, p.notas);
              }}
              disabled={!r.presAnterior.length}
            >
              <Icono nombre="copy" tamano={15} />Copiar de {anio - 1}
            </button>
            <button
              class="btn"
              type="button"
              onclick={() => {
                for (const a of r.activos) {
                  const prop = propuesta(r.gastos.map((c) => gastoDe(c, a.id)));
                  if (prop !== null) poner(a.id, prop, presDe(a.id)?.notas ?? '');
                }
              }}
            >
              <Icono nombre="lightbulb" tamano={15} />Proponer según el gasto real
            </button>
            <button class="btn" type="button" onclick={() => (cambiandoTotal = !cambiandoTotal)}>
              <Icono nombre="pencil" tamano={15} />Cambiar total
            </button>
          </span>
        </div>
        <div class="reparto" aria-hidden="true">
          {#each zonas as z, i (z)}
            <i style:width="{(asignado(z) / tope) * 100}%" style:background={COLORES[i % COLORES.length]}></i>
          {/each}
        </div>
        <div class="leyenda">
          {#each zonas as z, i (z)}
            <span><i style:background={COLORES[i % COLORES.length]}></i>{z} <b>{euros(asignado(z))}</b></span>
          {/each}
          {#if total && total > sumaMaquinas}
            <span><i class="libre"></i>Sin repartir <b>{euros(total - sumaMaquinas)}</b></span>
          {:else if total && total < sumaMaquinas}
            <span class="alerta">Las máquinas suman {euros(sumaMaquinas - total)} más que el total</span>
          {/if}
        </div>
      </section>

      {#each zonas as z, i (z)}
        {@const deZona = r.activos.filter((a) => (a.ubicacion || 'Sin ubicación') === z)}
        <Grupo
          nombre={z}
          n={deZona.length}
          plegado={plegadosZonas.plegado(z)}
          alternar={() => plegadosZonas.alternar(z)}
        >
          {#snippet cabeza()}<i class="cuadro" style:background={COLORES[i % COLORES.length]}></i><span
              class="grupo-nombre"
            >
              {z}
            </span>{/snippet}
          {#snippet derecha()}<span class="muted">{euros(asignado(z))} asignados</span>{/snippet}
          <div class="tabla-ancha">
            <table class="fija">
              <colgroup>
                <col /><col style:width="120px" /><col style:width="120px" /><col style:width="150px" /><col
                  style:width="160px"
                /><col style:width="160px" />
              </colgroup>
              <thead>
                <tr>
                  <th>Máquina</th><th class="num">Gastado en {anio - 1}</th><th class="num">Gastado en {anio}</th>
                  <th>Presupuesto {anio}</th><th>Propuesta</th><th>Notas</th>
                </tr>
              </thead>
              <tbody>
                {#each deZona as a (a.id)}
                  {@const prop = propuesta(r.gastos.map((c) => gastoDe(c, a.id)))}
                  {@const anios = r.gastos.filter((c) => gastoDe(c, a.id) > 0).length}
                  {@const notas = cambios[clave(a.id)]?.notas ?? presDe(a.id)?.notas ?? ''}
                  <tr class:cambiada={!!cambios[clave(a.id)]}>
                    <td class="nombre-celda">
                      {a.nombre} <span class="codigo">{a.codigo}</span>
                    </td>
                    <td class="num muted">{euros(gastoDe(r.gastos[0], a.id))}</td>
                    <td class="num">{euros(gastoDe(r.este, a.id))}</td>
                    <td>
                      <label class="importe">
                        <input
                          type="number"
                          max="10000000000"
                          min="0"
                          step="100"
                          aria-label="Presupuesto de {a.codigo}"
                          value={importeDe(a.id) ?? ''}
                          oninput={(e) => {
                            const v = (e.currentTarget as HTMLInputElement).value;
                            poner(a.id, v === '' ? null : Number(v), notas);
                          }}
                        />
                        <span>€</span>
                      </label>
                    </td>
                    <td class="muted propuesta">
                      {#if prop !== null}
                        media de {anios}
                        {anios === 1 ? 'año' : 'años'} · {euros(prop)}
                        <button class="enlace" type="button" onclick={() => poner(a.id, prop, notas)}>usar</button>
                      {:else}—{/if}
                    </td>
                    <td>
                      <input
                        class="notas"
                        maxlength="300"
                        aria-label="Notas de {a.codigo}"
                        value={notas}
                        oninput={(e) => poner(a.id, importeDe(a.id), (e.currentTarget as HTMLInputElement).value)}
                      />
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        </Grupo>
      {/each}

      <div class="pie-guardar">
        {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
        {#if nCambios}
          {#if r.aprobacion.aprobado}
            <input maxlength="300" aria-label="Por qué se cambia" placeholder="Por qué se cambia" bind:value={motivo} />
          {/if}
          <span class="muted">{nCambios} {nCambios === 1 ? 'cambio' : 'cambios'} sin guardar</span>
          <button class="btn" type="button" onclick={() => ((cambios = {}), (cambiandoTotal = false))}>
            Descartar
          </button>
        {/if}
        <button
          class="btn primario"
          type="button"
          disabled={!nCambios || form.ocupado || (!!r.aprobacion.aprobado && !motivo.trim())}
          onclick={() => guardar(r.pres, !!r.aprobacion.aprobado)}
        >
          <Icono nombre="check" tamano={15} />Guardar presupuesto
        </button>
      </div>
      <p class="muted nota">
        La propuesta es la media de lo gastado en los tres años anteriores en los que la máquina tuvo gasto. Si no se
        pone un total para la planta, el presupuesto del año es la suma de los de cada máquina. Un presupuesto vacío se
        quita.
      </p>
    {/snippet}
  </Cargando>
{/if}
{#if pestana.valor === 'presupuesto'}<ClasesHora />{/if}

<style>
  .centros {
    max-width: 520px;
  }
  .faltan summary {
    cursor: pointer;
    color: var(--warn);
  }
  .faltan ul {
    margin: 10px 0 0;
    padding-left: 18px;
  }
  .anio {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .anio strong {
    min-width: 56px;
    text-align: center;
    border: 1px solid var(--border);
    border-radius: 7px;
    padding: 5px 10px;
    background: var(--hoja);
    font-variant-numeric: tabular-nums;
  }
  .cifras .alerta,
  td.alerta,
  b.pasa {
    color: var(--danger);
  }
  b.cerca {
    color: var(--warn);
  }
  .hoja {
    background: var(--hoja);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 16px 20px;
    margin-bottom: 16px;
  }
  .hoja .doc-seccion {
    margin-top: 0;
  }
  .dos {
    display: grid;
    align-items: start;
    grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr);
    gap: 16px;
  }
  @media (max-width: 900px) {
    .dos {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  .doc-seccion .enlace {
    margin-left: auto;
    font-size: 13.5px;
    font-weight: 500;
  }
  .enlace {
    font: inherit;
    border: 0;
    padding: 0;
    background: none;
    color: var(--link);
    cursor: pointer;
    display: block;
  }
  .enlace:hover {
    text-decoration: underline;
  }
  .graficas {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 16px;
  }
  .cada-mes {
    border-top: 1px solid var(--border);
    padding-top: 14px;
  }
  .lineas {
    border: 0;
    background: transparent;
  }
  .lineas td {
    padding-left: 2px;
  }
  .lineas {
    width: 100%;
  }
  .lineas td:first-child {
    white-space: normal;
  }
  .lineas td.num {
    white-space: nowrap;
    padding-left: 12px;
  }
  .doc-seccion .enlace {
    white-space: nowrap;
  }
  .tipos td:nth-child(2) {
    width: 60%;
  }
  .tipo {
    width: 110px;
  }
  .apilada {
    display: flex;
    height: 14px;
    border-radius: 3px;
    overflow: hidden;
    min-width: 4px;
  }
  .apilada i {
    flex-basis: 0;
  }
  i.s1 {
    background: var(--serie-1);
  }
  i.s3 {
    background: var(--serie-3);
  }
  i.s2 {
    background: var(--serie-2);
  }
  .maquina {
    color: var(--text);
  }
  .nota {
    font-size: 13px;
  }
  .vacio {
    text-align: center;
    padding: 32px 0;
  }
  .fija {
    table-layout: fixed;
  }
  .nombre-celda {
    white-space: normal;
  }
  .nombre-celda > a {
    color: var(--text);
    font-weight: 550;
  }
  .codigo {
    color: var(--muted);
    font-size: 12.5px;
    margin-left: 6px;
    white-space: nowrap;
  }
  .grupo-nombre {
    font-weight: 600;
    font-size: 14.5px;
  }
  .consumo {
    display: block;
    font-size: 13.5px;
    color: var(--muted);
  }
  .consumo b {
    color: var(--text);
  }
  .consumo b.pasa {
    color: var(--danger);
  }
  .consumo b.cerca {
    color: var(--warn);
  }
  /* La barra es lo consumido; la raya, la parte del año que ha pasado (hasta dónde debería llegar). */
  .barra {
    display: block;
    position: relative;
    height: 6px;
    margin-top: 4px;
    border-radius: 3px;
    background: var(--panel-2);
    background-image: linear-gradient(var(--color), var(--color));
    background-repeat: no-repeat;
    background-size: calc(var(--lleno) * 100%) 100%;
    --color: var(--ok);
  }
  .barra.pasa {
    --color: var(--danger);
  }
  .barra.cerca {
    --color: var(--warn);
  }
  .barra::after {
    content: '';
    position: absolute;
    top: -3px;
    bottom: -3px;
    left: calc(var(--marca) * 100%);
    width: 2px;
    background: var(--muted);
  }
  .total-cabeza {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 16px;
  }
  .cifra {
    font-size: 30px;
    font-weight: 700;
    letter-spacing: -0.02em;
  }
  .acciones {
    margin-left: auto;
    gap: 8px;
  }
  .reparto {
    display: flex;
    height: 14px;
    border-radius: 4px;
    overflow: hidden;
    background: var(--panel-2);
    margin: 14px 0 10px;
    gap: 2px;
  }
  .leyenda {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 20px;
    font-size: 13.5px;
    color: var(--muted);
  }
  .leyenda span {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .leyenda b {
    color: var(--text);
  }
  .leyenda i,
  .cuadro {
    width: 10px;
    height: 10px;
    border-radius: 2px;
    display: inline-block;
  }
  .leyenda i.libre {
    background: var(--panel-2);
    border: 1px solid var(--border);
  }
  .leyenda .alerta {
    color: var(--danger);
  }
  .importe {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    border: 1px solid var(--border);
    border-radius: 7px;
    padding: 2px 10px;
    background: var(--hoja);
    width: 100%;
  }
  .importe:focus-within {
    border-color: var(--accent);
  }
  .importe input {
    border: 0;
    background: transparent;
    width: 100%;
    padding: 4px 0;
    font: inherit;
    font-variant-numeric: tabular-nums;
  }
  .importe span {
    color: var(--muted);
  }
  .grande-input {
    width: 200px;
    font-size: 22px;
    font-weight: 700;
  }
  .notas {
    width: 100%;
    border: 0;
    border-bottom: 1px solid transparent;
    background: transparent;
    font: inherit;
    font-size: 13.5px;
    color: var(--muted);
    padding: 4px 0;
  }
  .notas:hover,
  .notas:focus {
    border-bottom-color: var(--border);
  }
  .propuesta {
    white-space: nowrap;
    font-size: 13px;
  }
  .enlace {
    border: 0;
    background: none;
    color: var(--link);
    font: inherit;
    font-weight: 550;
    cursor: pointer;
    padding: 0 2px;
  }
  tr.cambiada td:first-child {
    box-shadow: inset 3px 0 0 var(--accent);
  }
  .pie-guardar {
    display: flex;
    justify-content: flex-end;
    align-items: center;
    gap: 10px;
    margin: 6px 0 10px;
  }
  .peq {
    font-size: 12.5px;
  }
</style>
