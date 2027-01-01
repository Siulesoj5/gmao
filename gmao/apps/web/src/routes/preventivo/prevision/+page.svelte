<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { nombreMes } from '#lib/features/preventivo/planes.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { descargarCsv, fecha, numero } from '#lib/ui/formato.ts';

  /** Lo que va a tocar en los próximos meses: horas de trabajo, repuestos que harán falta y cada plan mes a mes. */
  type Prevision = Respuesta<'/api/planes/prevision'>;
  const sesion = leerSesion();
  let meses = $state(6);
  const carga = $derived(api('GET', '/api/planes/prevision', { query: { meses } }));
  let oficios = $state.raw<Record<string, string>>({});
  void api('GET', '/api/maestros/{lista}', { params: { lista: 'especialidades' } })
    .then((l) => (oficios = Object.fromEntries(l.filas.map((o) => [o.codigo, o.nombre]))))
    .catch(() => {});
  const oficio = (codigo: string) => (codigo ? (oficios[codigo] ?? codigo) : 'Cualquiera');
  const maximo = (p: Prevision) => Math.max(1, ...p.meses.map((m) => Math.max(m.horas, m.capacidad)));
  const total = (n: readonly number[]) => n.reduce((s, x) => s + x, 0);

  const bajarPlanes = (p: Prevision) =>
    descargarCsv(
      `prevision-planes-${p.hoy}.csv`,
      ['Plan', 'Máquina', 'Especialidad', 'Horas cada vez', 'Próxima', ...p.meses.map((m) => m.mes), 'Veces', 'Horas'],
      p.planes.map((x) => [
        ...[x.titulo, x.activo_codigo, oficio(x.especialidad), x.horas, fecha(x.primera), ...x.veces, total(x.veces)],
        x.horas === null ? null : total(x.veces) * x.horas,
      ]),
    );
  const bajarRepuestos = (p: Prevision) =>
    descargarCsv(
      `prevision-repuestos-${p.hoy}.csv`,
      [
        'Repuesto',
        'Descripción',
        'Unidad',
        'Hace falta',
        'Libre',
        'En camino',
        'Faltan',
        'Falta el',
        'Pedir antes del',
      ],
      (p.repuestos ?? []).map((r) => [
        ...[r.codigo, r.descripcion, r.unidad, r.necesario, r.disponible, r.en_camino, r.faltan],
        ...[r.falta_el && fecha(r.falta_el), r.pedir_antes && fecha(r.pedir_antes)],
      ]),
    );
</script>

<header class="cabeza">
  <h1>Previsión</h1>
  <label class="fila">
    <span class="muted">Próximos</span>
    <select bind:value={meses}>
      {#each [3, 6, 12] as m (m)}<option value={m}>{m} meses</option>{/each}
    </select>
  </label>
</header>
<p class="muted">
  Lo que van a pedir los planes en uso si cada vez se hace el día que toca. No crea órdenes.
  {#if sesion.puede('costes.ver') && sesion.tieneModulo('costes')}
    <a href={resolve('/preventivo/prevision/costes')}>Lo que costarán los planes</a>
  {/if}
</p>

<Cargando promesa={carga}>
  {#snippet children(p: Prevision)}
    {@const tope = maximo(p)}
    {@const sinHoras = p.planes.filter((x) => x.horas === null)}
    <h2>Horas de trabajo</h2>
    {#if p.planes.length}
      <div class="tabla-ancha">
        <table>
          <thead>
            <tr>
              <th>Mes</th><th>Veces</th><th>Horas</th><th class="barra" aria-label="Horas frente a las del equipo"></th>
              <th>Horas del equipo</th>
            </tr>
          </thead>
          <tbody>
            {#each p.meses as m (m.mes)}
              <tr>
                <td>{nombreMes(m.mes)}</td>
                <td>{m.veces}</td>
                <td>{numero(m.horas)} h</td>
                <td class="barra">
                  <span class="pista" style:width="{(m.capacidad / tope) * 100}%"></span>
                  <span class="horas" class:de-mas={m.horas > m.capacidad} style:width="{(m.horas / tope) * 100}%"
                  ></span>
                </td>
                <td>
                  {m.capacidad ? `${numero(m.capacidad)} h` : 'Sin técnicos'}
                  {#if m.capacidad && m.horas > m.capacidad}<span class="chapa alerta">No da abasto</span>{/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      {#if sinHoras.length}
        <p class="aviso-suave">
          <Icono nombre="circle-alert" tamano={16} />
          {sinHoras.length === 1 ? 'Un plan no suma horas' : `${sinHoras.length} planes no suman horas`} porque no
          {sinHoras.length === 1 ? 'tiene' : 'tienen'} una gama que diga cuánto se tarda.
        </p>
      {/if}
    {:else}<p class="muted">No toca nada en estos meses.</p>{/if}
    {#if p.sin_uso.length}
      <p class="aviso-suave">
        <Icono nombre="circle-alert" tamano={16} />
        <span>
          No se sabe cuándo tocarán, porque nadie ha apuntado el uso de la máquina en los últimos tres meses:
          {#each p.sin_uso as x, i (x.id)}{i ? ', ' : ' '}<a
              href={resolve('/preventivo/planes/[id]', { id: String(x.id) })}
            >
              {x.titulo} ({x.activo_codigo})
            </a>{/each}.
        </span>
      </p>
    {/if}

    {#if p.especialidades.length > 1}
      <h2>Por especialidad</h2>
      <div class="tabla-ancha">
        <table>
          <thead>
            <tr>
              <th>Especialidad</th>{#each p.meses as m (m.mes)}<th>{nombreMes(m.mes, true)}</th>{/each}<th>Total</th>
            </tr>
          </thead>
          <tbody>
            {#each p.especialidades as e (e.especialidad)}
              <tr>
                <td>{oficio(e.especialidad)}</td>
                {#each e.horas as h, i (i)}<td>{h ? `${numero(h)} h` : ''}</td>{/each}
                <td><strong>{numero(total(e.horas))} h</strong></td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}

    {#if p.repuestos}
      <div class="con-boton">
        <h2>Repuestos</h2>
        {#if p.repuestos.length}
          <button class="btn sutil" type="button" onclick={() => bajarRepuestos(p)}>
            <Icono nombre="download" tamano={15} />Descargar
          </button>
        {/if}
      </div>
      {#if p.repuestos.length}
        <div class="tabla-ancha">
          <table>
            <thead><tr><th>Repuesto</th><th>Hace falta</th><th>Libre</th><th>En camino</th><th>¿Llega?</th></tr></thead>
            <tbody>
              {#each p.repuestos as r (r.id)}
                <tr>
                  <td>
                    <a href={resolve('/almacen/[id]', { id: String(r.id) })}>{r.codigo}</a>
                    <span class="sub">{r.descripcion}</span>
                  </td>
                  <td>{numero(r.necesario)} {r.unidad}</td>
                  <td>{numero(r.disponible)}</td>
                  <td>{r.en_camino ? numero(r.en_camino) : ''}</td>
                  <td>
                    {#if r.falta_el}
                      <span class="chapa alerta">Faltan {numero(r.faltan)}</span>
                      <span class="sub">
                        desde el {fecha(r.falta_el)}{#if r.pedir_antes}, {r.pedir_antes <= p.hoy
                            ? 'hay que pedirlo ya'
                            : `pídelo antes del ${fecha(r.pedir_antes)}`}{/if}
                      </span>
                    {:else}<span class="chapa bien">Sí</span>{/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}<p class="muted">Ninguno. Los repuestos salen de la gama de cada plan.</p>{/if}
    {/if}

    {#if p.planes.length}
      <div class="con-boton">
        <h2>Plan a plan</h2>
        <button class="btn sutil" type="button" onclick={() => bajarPlanes(p)}>
          <Icono nombre="download" tamano={15} />Descargar
        </button>
      </div>
      <div class="tabla-ancha">
        <table>
          <thead>
            <tr>
              <th>Plan</th><th>Próxima</th>{#each p.meses as m (m.mes)}<th>{nombreMes(m.mes, true)}</th>{/each}
            </tr>
          </thead>
          <tbody>
            {#each p.planes as x (x.id)}
              <tr>
                <td>
                  <a href={resolve('/preventivo/planes/[id]', { id: String(x.id) })}>{x.titulo}</a>
                  <span class="sub">{x.activo_codigo}{x.horas === null ? '' : ` · ${numero(x.horas)} h cada vez`}</span>
                </td>
                <td>{fecha(x.primera)}</td>
                {#each x.veces as n, i (i)}<td>{n || ''}</td>{/each}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  {/snippet}
</Cargando>

<style>
  .cabeza,
  .con-boton {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 16px;
  }
  .con-boton h2 {
    flex: 1;
  }
  .barra {
    position: relative;
    width: 30%;
    min-width: 120px;
  }
  .barra span {
    position: absolute;
    left: 8px;
    top: 50%;
    height: 12px;
    max-width: calc(100% - 16px);
    border-radius: 4px;
    transform: translateY(-50%);
  }
  .pista {
    background: var(--border);
  }
  .horas {
    background: var(--accent);
  }
  .horas.de-mas {
    background: var(--danger);
  }
  .aviso-suave {
    display: flex;
    gap: 8px;
    align-items: flex-start;
    color: var(--muted);
  }
  .aviso-suave :global(svg) {
    flex: none;
    margin-top: 4px;
  }
  td {
    white-space: nowrap;
  }
  @media (max-width: 720px) {
    .barra {
      display: none;
    }
  }
</style>
