<script lang="ts">
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import { MODALIDADES } from '#lib/features/preventivo/etiquetas.ts';
  import EntreAverias from '#lib/features/correctivo/EntreAverias.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import CabeceraColumna from '#lib/ui/CabeceraColumna.svelte';
  import FiltrosColumnas from '#lib/ui/FiltrosColumnas.svelte';
  import { ListaColumnas } from '#lib/ui/columnas.svelte.ts';
  import { descargarCsv, euros, fecha, numero } from '#lib/ui/formato.ts';

  /**
   * Historial de averías: las órdenes correctivas terminadas o cerradas con su codificación (ISO 14224:2016: modo,
   * mecanismo, causa y método de detección), parada, coste y el tiempo de uso desde la avería anterior de la misma
   * máquina. Se filtra por máquina, tipo de equipo, elemento, modo, causa, fechas y texto, y se exporta a CSV.
   */
  const q = page.url.searchParams;
  const num = (v: string | null) => (v && /^\d+$/.test(v) ? Number(v) : 0);
  let activo_id = $state(num(q.get('activo_id')));
  let clase_id = $state(num(q.get('clase_id')));
  let elemento_id = $state(num(q.get('elemento_id')));
  let modo = $state(q.get('modo') ?? '');
  let causa = $state(q.get('causa') ?? '');
  let desde = $state(q.get('desde') ?? '');
  let hasta = $state(q.get('hasta') ?? '');
  let texto = $state('');
  let buscar = $state('');
  let repetitivas = $state(q.get('repetitivas') === '1');

  const activos = api('GET', '/api/activos');
  const correctivo = api('GET', '/api/correctivo');
  const taxonomia = api('GET', '/api/taxonomia');
  const averias = $derived(
    api('GET', '/api/averias', {
      query: {
        activo_id: activo_id || undefined,
        clase_id: clase_id || undefined,
        elemento_id: elemento_id || undefined,
        modo: modo || undefined,
        causa: causa || undefined,
        desde: desde || undefined,
        hasta: hasta || undefined,
        q: buscar || undefined,
        repetitivas: repetitivas ? '1' : undefined,
      },
    }),
  );

  function limpiar() {
    activo_id = clase_id = elemento_id = 0;
    modo = causa = desde = hasta = texto = buscar = '';
    repetitivas = false;
  }

  type Fila = Awaited<typeof averias>['filas'][number];
  function exportar(filas: Fila[]) {
    descargarCsv(
      'historial-averias.csv',
      [
        'OT',
        'Fecha',
        'Máquina',
        'Nombre',
        'Título',
        'Modalidad',
        'Tipo de equipo',
        'Elemento',
        'Modo de fallo',
        'Mecanismo',
        'Causa',
        'Detección',
        'Horas de parada',
        'Horas de trabajo',
        'TBF (h de uso)',
        'Coste (€)',
        'Proveedor',
        'Repetitiva',
        'Trabajo realizado',
      ],
      filas.map((f) => [
        f.id,
        (f.fin ?? f.creada).slice(0, 10),
        f.activo_codigo,
        f.activo_nombre,
        f.titulo,
        MODALIDADES[f.modalidad] ?? f.modalidad,
        f.clase,
        f.elemento,
        f.modo_nombre,
        f.mecanismo_nombre,
        f.causa_nombre,
        f.deteccion_nombre,
        f.horas_parada,
        f.horas_trabajo,
        f.tbf_horas,
        f.coste_total,
        f.proveedor,
        f.repetitiva ? 'sí' : 'no',
        f.trabajo_realizado,
      ]),
    );
  }
  // Solo se ordena: los filtros están arriba y las cifras y el CSV salen de ellos.
  const columnas = new ListaColumnas<Fila>('averias', {
    ot: { nombre: 'OT', tipo: 'numero', valor: (f) => f.id, sinFiltro: true },
    fecha: { nombre: 'Fecha', tipo: 'fecha', valor: (f) => f.fin ?? f.creada, sinFiltro: true },
    maquina: { nombre: 'Máquina', valor: (f) => f.activo_codigo, sinFiltro: true },
    averia: { nombre: 'Avería', valor: (f) => f.titulo, sinFiltro: true },
    elemento: { nombre: 'Elemento', valor: (f) => f.elemento, sinFiltro: true },
    modo: { nombre: 'Modo · causa', valor: (f) => f.modo_nombre, sinFiltro: true },
    parada: { nombre: 'Parada', tipo: 'numero', valor: (f) => f.horas_parada, sinFiltro: true },
    tbf: { nombre: 'TBF', tipo: 'numero', valor: (f) => f.tbf_horas, sinFiltro: true },
    coste: { nombre: 'Coste', tipo: 'numero', valor: (f) => f.coste_total, sinFiltro: true },
  });
  const h = (v: number | null) => (v === null ? '—' : `${numero(v, 1)} h`);
</script>

<p><a href={resolve('/correctivo')}>← Avisos de avería</a></p>
<h1>Historial de averías</h1>

{#await correctivo then p}
  {@const u = p.ultimos_12_meses}
  <p class="resumen" aria-label="Últimos 12 meses">
    <span>Últimos 12 meses:</span>
    <span><b>{u.averias}</b> averías</span>
    <span><b>{u.inmediatas}</b> de correctivo inmediato · <b>{u.diferidas}</b> diferido</span>
    <span><b>{h(u.horas_hasta_empezar)}</b> de media hasta empezar</span>
    <span><b>{numero(u.horas_parada, 1)} h</b> de parada</span>
    <span><b>{h(u.parada_media_horas)}</b> de parada media</span>
    <span><b>{euros(u.coste)}</b> de coste</span>
  </p>
{/await}

<div class="filtros rejilla">
  <label class="campo">
    <span>Máquina</span>
    <select bind:value={activo_id}>
      <option value={0}>Todas</option>
      {#await activos then lista}
        {#each lista as a (a.id)}<option value={a.id}>{a.codigo} · {a.nombre}</option>{/each}
      {/await}
    </select>
  </label>
  {#await taxonomia then t}
    <label class="campo">
      <span>Tipo de equipo</span>
      <select bind:value={clase_id} onchange={() => (elemento_id = 0)}>
        <option value={0}>Todos</option>
        {#each t.clases as c (c.id)}<option value={c.id}>{c.nombre}</option>{/each}
      </select>
    </label>
    <label class="campo">
      <span>Elemento</span>
      <select bind:value={elemento_id}>
        <option value={0}>Todos</option>
        {#each t.clases.filter((c) => !clase_id || c.id === clase_id) as c (c.id)}
          {#each c.subunidades as s (s.id)}
            <optgroup label="{c.nombre} › {s.nombre}">
              {#each s.elementos as e (e.id)}<option value={e.id}>{e.nombre}</option>{/each}
            </optgroup>
          {/each}
        {/each}
      </select>
    </label>
    <label class="campo">
      <span>Modo de fallo</span>
      <select bind:value={modo}>
        <option value="">Todos</option>
        {#each t.modos as m (m.codigo)}<option value={m.codigo}>{m.nombre}</option>{/each}
      </select>
    </label>
    <label class="campo">
      <span>Causa</span>
      <select bind:value={causa}>
        <option value="">Todas</option>
        {#each t.causas as c (c.codigo)}<option value={c.codigo}>{c.grupo} · {c.nombre}</option>{/each}
      </select>
    </label>
  {/await}
  <label class="campo"><span>Desde</span><CampoFecha bind:value={desde} /></label>
  <label class="campo"><span>Hasta</span><CampoFecha bind:value={hasta} /></label>
  <form
    class="campo"
    onsubmit={(e) => {
      e.preventDefault();
      buscar = texto.trim();
    }}
  >
    <label for="buscar-averia">Texto (título, descripción o trabajo)</label>
    <input id="buscar-averia" type="search" bind:value={texto} />
  </form>
</div>
<p class="fila">
  <label class="fila">
    <input type="checkbox" bind:checked={repetitivas} /> Solo las que se repiten (menos de 90 días)
  </label>
  <button class="btn sutil" type="button" onclick={limpiar}>Quitar filtros</button>
</p>

<Cargando promesa={averias}>
  {#snippet children(r)}
    {@const s = r.resumen}
    <div class="cifras">
      <div><span class="grande">{s.averias}</span> averías</div>
      <div class:alerta={s.repetitivas > 0}><span class="grande">{s.repetitivas}</span> repetitivas</div>
      <div><span class="grande">{numero(s.horas_parada, 1)} h</span> de parada</div>
      <div><span class="grande">{h(s.parada_media_horas)}</span> de parada media (MTTR)</div>
      <div><span class="grande">{h(s.tbf_medio_horas)}</span> de uso entre averías (MTBF)</div>
      <div><span class="grande">{euros(s.coste_total)}</span> de coste</div>
    </div>
    <EntreAverias filas={r.filas} mtbf={s.tbf_medio_horas} porElemento={elemento_id > 0} />
    <p class="fila">
      <button class="btn" type="button" disabled={!r.filas.length} onclick={() => exportar(columnas.ordenar(r.filas))}>
        Exportar a CSV
      </button>
    </p>
    <FiltrosColumnas lista={columnas} filas={r.filas} />
    <div class="tabla-ancha">
      <table>
        <thead>
          <tr>
            <th aria-sort={columnas.sentido('ot')}><CabeceraColumna lista={columnas} columna="ot" /></th><th
              aria-sort={columnas.sentido('fecha')}
            >
              <CabeceraColumna lista={columnas} columna="fecha" />
            </th><th aria-sort={columnas.sentido('maquina')}>
              <CabeceraColumna lista={columnas} columna="maquina" />
            </th><th aria-sort={columnas.sentido('averia')}>
              <CabeceraColumna lista={columnas} columna="averia" />
            </th><th aria-sort={columnas.sentido('elemento')}>
              <CabeceraColumna lista={columnas} columna="elemento" />
            </th><th aria-sort={columnas.sentido('modo')}><CabeceraColumna lista={columnas} columna="modo" /></th>
            <th class="num" aria-sort={columnas.sentido('parada')}>
              <CabeceraColumna lista={columnas} columna="parada" />
            </th><th class="num" aria-sort={columnas.sentido('tbf')}>
              <CabeceraColumna lista={columnas} columna="tbf" />
            </th><th class="num" aria-sort={columnas.sentido('coste')}>
              <CabeceraColumna lista={columnas} columna="coste" />
            </th>
          </tr>
        </thead>
        <tbody>
          {#each columnas.ordenar(r.filas) as f (f.id)}
            <tr>
              <td><a href={resolve('/ordenes/[id]', { id: String(f.id) })}>{f.id}</a></td>
              <td>{fecha(f.fin ?? f.creada)}</td>
              <td><a href={resolve('/activos/[id]', { id: String(f.activo_id) })}>{f.activo_codigo}</a></td>
              <td>
                {f.titulo}
                {#if f.repetitiva}<span class="chapa alerta">Se repite</span>{/if}
                {#if f.modalidad === 'inmediato'}<span class="muted"> · inmediato</span>{/if}
              </td>
              <td>{f.elemento ?? '—'}</td>
              <td>{f.modo_nombre ?? '—'}{f.causa_nombre ? ` · ${f.causa_nombre}` : ''}</td>
              <td class="num">{h(f.horas_parada)}</td>
              <td class="num">{h(f.tbf_horas)}</td>
              <td class="num">{euros(f.coste_total)}</td>
            </tr>
          {:else}
            <tr><td colspan="9" class="muted">No hay averías con estos filtros.</td></tr>
          {/each}
        </tbody>
      </table>
    </div>
    <p class="muted nota">
      TBF: horas de uso de la máquina desde su avería anterior; si se elige un elemento, desde la avería anterior de ese
      elemento. MTBF y MTTR, como medias de esta lista, siguen la UNE-EN 15341:2019+A1:2022 y la codificación de la ISO
      14224:2016. Correctivo inmediato: se repara en cuanto se detecta para evitar consecuencias inaceptables; diferido:
      se aplaza según las reglas dadas (UNE-EN 13306:2018, 7.7 y 7.8).
    </p>
  {/snippet}
</Cargando>

<style>
  .filtros {
    margin-bottom: 4px;
  }
  .nota {
    font-size: 13px;
  }
</style>
