<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { PRIORIDADES, TIPOS } from '#lib/features/ordenes/etiquetas.ts';
  import { calendario } from '#lib/features/plan/calendario.ts';
  import { faltaEnPalabras, lunesDe } from '#lib/features/plan/cambio.ts';
  import { ESTADOS_VISITA } from '#lib/features/servicios/vista.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { descargarCsv, descargarTexto, fecha, fechaLocal, numero, sumarDias } from '#lib/ui/formato.ts';

  /** La semana para llevársela: en papel, en una hoja de cálculo o al calendario del móvil. */
  type Plan = Respuesta<'/api/plan'>;
  type Orden = Plan['ordenes'][number];
  const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  const desde = lunesDe(page.url.searchParams.get('dia') || fechaLocal());
  const hasta = sumarDias(desde, 6);
  const plan = api('GET', '/api/plan', { query: { desde, hasta } });
  const hecha = new Date();
  const zona = Intl.DateTimeFormat().resolvedOptions().timeZone;
  let persona = $state(0);
  let conPendientes = $state(false);

  const enSemana = (o: Orden) =>
    o.asignado_id !== null && !!o.fecha_programada && o.fecha_programada >= desde && o.fecha_programada <= hasta;
  const puestas = (p: Plan) =>
    p.ordenes
      .filter((o) => enSemana(o) && (!persona || o.asignado_id === persona))
      .sort((a, b) => a.fecha_programada!.localeCompare(b.fecha_programada!));
  const pendientes = (p: Plan) => (conPendientes ? p.ordenes.filter((o) => !enSemana(o)) : []);
  const quien = (p: Plan, id: number | null) => p.personas.find((x) => x.id === id)?.nombre ?? '';
  const gente = (p: Plan) => p.personas.filter((x) => puestas(p).some((o) => o.asignado_id === x.id));
  const horas = (l: Orden[]) => l.reduce((s, o) => s + (o.horas_estimadas ?? 0), 0);
  const diaDe = (d: string) => `${DIAS[(new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7]} ${fecha(d).slice(0, 5)}`;
  const ver = (id: number) => resolve('/ordenes/[id]', { id: String(id) });

  function aHoja(p: Plan) {
    const fila = (o: Orden) => [
      o.fecha_programada ? fecha(o.fecha_programada) : '',
      quien(p, o.asignado_id),
      o.id,
      o.activo_codigo,
      o.titulo,
      TIPOS[o.tipo],
      PRIORIDADES[o.prioridad] ?? o.prioridad,
      o.horas_estimadas,
      o.limite ? fecha(o.limite) : '',
      Math.max(0, Math.round((Date.parse(fechaLocal()) - Date.parse(o.creada.slice(0, 10))) / 86_400_000)),
      faltaEnPalabras(o.falta, o.material_llega),
    ];
    descargarCsv(
      `plan-${desde}.csv`,
      [
        ...['Día', 'Persona', 'Orden', 'Máquina', 'Trabajo', 'Tipo', 'Prioridad', 'Horas previstas', 'Plazo'],
        ...['Días abierta', 'Le falta'],
      ],
      [
        ...[...puestas(p), ...pendientes(p)].map(fila),
        [],
        ['Semana', `${fecha(desde)} a ${fecha(hasta)}`, p.acordadas.includes(desde) ? 'Acordada' : 'Sin acordar'],
        ['Persona', persona ? quien(p, persona) : 'Todas'],
        ['Hecha el', hecha.toLocaleString('es-ES'), zona],
      ],
    );
  }
  const alCalendario = (p: Plan) =>
    descargarTexto(
      `plan-${desde}.ics`,
      calendario(
        'Mantenimiento',
        puestas(p).map((o) => ({
          id: `orden-${o.id}@${location.host}`,
          dia: o.fecha_programada!,
          titulo: `${o.activo_codigo}: ${o.titulo}`,
          detalle: [
            `Orden ${o.id}`,
            persona ? '' : quien(p, o.asignado_id),
            o.horas_estimadas ? `${numero(o.horas_estimadas, 1)} h previstas` : '',
            faltaEnPalabras(o.falta, o.material_llega),
          ]
            .filter(Boolean)
            .join('. '),
          enlace: location.origin + ver(o.id),
        })),
      ),
      'text/calendar;charset=utf-8',
    );
</script>

<nav class="migas no-imprimir" aria-label="Dónde estás">
  <a href="{resolve('/plan')}?dia={desde}"><Icono nombre="arrow-left" tamano={15} />Planificación</a>
</nav>
<Cargando promesa={plan}>
  {#snippet children(p)}
    {@const lista = puestas(p)}
    {@const sueltas = pendientes(p)}
    <div class="cabecera">
      <h1>Semana del {fecha(desde)} al {fecha(hasta)}</h1>
      <div class="herramientas no-imprimir">
        <select aria-label="Persona" bind:value={persona}>
          <option value={0}>Todas las personas</option>
          {#each p.personas as x (x.id)}<option value={x.id}>{x.nombre}</option>{/each}
        </select>
        <button class="btn" type="button" disabled={!lista.length} onclick={() => alCalendario(p)}>
          <Icono nombre="calendar" tamano={15} />Al calendario
        </button>
        <button class="btn" type="button" onclick={() => aHoja(p)}>
          <Icono nombre="file-spreadsheet" tamano={15} />Hoja de cálculo
        </button>
        <button class="btn primario" type="button" onclick={() => window.print()}>
          <Icono nombre="printer" tamano={15} />Imprimir o PDF
        </button>
      </div>
    </div>
    <p class="muted">
      {persona ? `${quien(p, persona)} · ` : ''}{p.acordadas.includes(desde)
        ? 'Semana acordada'
        : 'Semana sin acordar: puede cambiar'} · Hecha el {hecha.toLocaleString('es-ES', {
        dateStyle: 'short',
        timeStyle: 'short',
      })}
    </p>
    <label class="no-imprimir">
      <input type="checkbox" bind:checked={conPendientes} /> Con lo que falta por programar
    </label>

    {#snippet tabla(l: Orden[], conDia: boolean)}
      <div class="tabla-ancha">
        <table>
          <thead>
            <tr>
              {#if conDia}<th>Día</th>{/if}<th>Orden</th><th>Trabajo</th><th class="num">Horas</th><th>Plazo</th>
              <th>Le falta</th><th class="hecho">Hecho</th>
            </tr>
          </thead>
          <tbody>
            {#each l as o, i (o.id)}
              <tr>
                {#if conDia}
                  <td>{l[i - 1]?.fecha_programada === o.fecha_programada ? '' : diaDe(o.fecha_programada!)}</td>
                {/if}
                <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- ver() ya usa resolve -->
                <td><a href={ver(o.id)}>{o.id}</a></td>
                <td>{o.activo_codigo} · {o.titulo}</td>
                <td class="num">{o.horas_estimadas === null ? '—' : numero(o.horas_estimadas, 1)}</td>
                <td>{o.limite ? fecha(o.limite) : '—'}</td>
                <td>{faltaEnPalabras(o.falta, o.material_llega) || '—'}</td>
                <td class="hecho"></td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/snippet}

    {#each gente(p) as x (x.id)}
      {@const suyas = lista.filter((o) => o.asignado_id === x.id)}
      <section>
        <h2>
          {x.nombre}
          <span class="muted">
            {suyas.length}
            {suyas.length === 1 ? 'orden' : 'órdenes'}, {numero(horas(suyas), 1)} h de {numero(
              x.dias.reduce((s, d) => s + d.libres, 0),
              1,
            )} h
          </span>
        </h2>
        {@render tabla(suyas, true)}
      </section>
    {:else}<p class="muted">No hay nada programado esa semana.</p>{/each}

    {#if sueltas.length}
      <section>
        <h2>Falta por programar <span class="muted">{sueltas.length}</span></h2>
        {@render tabla(sueltas, false)}
      </section>
    {/if}
    {#if !persona && (p.visitas.length || p.ventanas.length)}
      <section>
        <h2>Visitas y paradas</h2>
        <ul>
          {#each p.visitas as v (v.id)}
            <li>
              {diaDe(v.dia)} a las {v.hora}: {v.proveedor}, {v.activo_codigo} · {v.titulo} ({ESTADOS_VISITA[
                v.estado
              ].nombre.toLowerCase()})
            </li>
          {/each}
          {#each p.ventanas as v (v.id)}
            <li>
              Se puede parar {v.activo_codigo ?? 'toda la planta'} del {fecha(v.desde.slice(0, 10))} al {fecha(
                v.hasta.slice(0, 10),
              )}{v.motivo ? `: ${v.motivo}` : ''}
            </li>
          {/each}
        </ul>
      </section>
    {/if}
  {/snippet}
</Cargando>

<style>
  section {
    margin-top: 24px;
    break-inside: avoid-page;
  }
  .hecho {
    display: none;
  }
  @media print {
    .hecho {
      display: table-cell;
      width: 60px;
    }
  }
</style>
