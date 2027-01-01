<script lang="ts">
  import { api, type Respuesta } from '#lib/api/client.ts';
  import CabeceraIndicadores from '#lib/features/indicadores/CabeceraIndicadores.svelte';
  import Ficha from '#lib/features/indicadores/FichaIndicador.svelte';
  import { CUMPLE, cifra } from '#lib/features/indicadores/catalogo.ts';
  import { NIVELES, type Nivel } from '#lib/features/indicadores/propios.ts';
  import { PERIODOS, rangoPeriodo, type Periodo } from '#lib/features/indicadores/panel.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fecha, fechaLocal } from '#lib/ui/formato.ts';
  import { Recordado } from '#lib/ui/recordar.svelte.ts';

  /** Todos los indicadores: cuánto valen, si llegan a su objetivo y, al abrirlos, cómo se calculan y de qué salen. */
  type Lista = Respuesta<'/api/indicadores/catalogo'>['lista'];
  const hoy = fechaLocal();
  const periodo = new Recordado<Periodo>('indicadores.periodo', '12m', Object.keys(PERIODOS) as Periodo[]);
  let desde = $state(rangoPeriodo('12m', hoy).desde);
  let hasta = $state(hoy);
  /** Qué se mira: vacío, todo; «a» y su número, una máquina; «u», un sitio con lo que hay dentro. */
  let donde = $state('');
  const activo_id = $derived(donde.startsWith('a') ? Number(donde.slice(1)) : undefined);
  const ubicacion_id = $derived(donde.startsWith('u') ? Number(donde.slice(1)) : undefined);
  let version = $state(0);
  let abierto = $state('');
  const rango = $derived(periodo.valor === 'otro' ? { desde, hasta } : rangoPeriodo(periodo.valor, hoy));
  const query = $derived({ ...rango, activo_id, ubicacion_id });
  const datos = $derived((void version, api('GET', '/api/indicadores/catalogo', { query })));
  const activos = api('GET', '/api/activos');
  const sitios = api('GET', '/api/ubicaciones').catch(() => []);
  let busca = $state('');
  let nivel = $state<'' | Nivel>('');
  /** Lo que se escribe, sin tildes ni mayúsculas: se busca en el nombre y en cómo se calcula. */
  const llano = (x: string) => x.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const filtrar = (l: Lista) =>
    l.filter((x) => (!nivel || x.nivel === nivel) && llano(`${x.nombre} ${x.formula}`).includes(llano(busca.trim())));
  const familias = (l: Lista) => [...new Set(l.map((x) => x.familia))];
</script>

<CabeceraIndicadores actual="catalogo">
  {#snippet herramientas()}
    <select
      aria-label="Periodo"
      value={periodo.valor}
      onchange={(e) => periodo.poner(e.currentTarget.value as Periodo)}
    >
      {#each Object.entries(PERIODOS) as [v, n] (v)}<option value={v}>{n}</option>{/each}
    </select>
    {#if periodo.valor === 'otro'}
      <CampoFecha aria-label="Desde" bind:value={desde} />
      <CampoFecha aria-label="Hasta" bind:value={hasta} />
    {/if}
    <select aria-label="Máquina o sitio" bind:value={donde}>
      <option value="">Todas las máquinas</option>
      {#await sitios then l}
        {#if l.length}
          <optgroup label="Sitios">
            {#each l.filter((x) => x.activo) as x (x.id)}<option value="u{x.id}">{x.ruta}</option>{/each}
          </optgroup>
        {/if}
      {/await}
      {#await activos then l}
        <optgroup label="Máquinas">
          {#each l as a (a.id)}<option value="a{a.id}">{a.codigo} · {a.nombre}</option>{/each}
        </optgroup>
      {/await}
    </select>
  {/snippet}
</CabeceraIndicadores>

<Cargando promesa={datos}>
  {#snippet children(d)}
    <p class="muted">
      Del {fecha(d.desde)} al {fecha(d.hasta)}. Pulsa en un indicador para ver cómo se calcula y de qué sale.
    </p>
    <div class="fila">
      <input type="search" placeholder="Buscar un indicador" aria-label="Buscar un indicador" bind:value={busca} />
      <select aria-label="Para quién es" bind:value={nivel}>
        <option value="">Para todos</option>
        {#each Object.entries(NIVELES) as [v, n] (v)}<option value={v as Nivel}>{n}</option>{/each}
      </select>
    </div>
    {@const lista = filtrar(d.lista)}
    {#if !lista.length}<p class="muted">No hay ninguno así.</p>{/if}
    {#each familias(lista) as f (f)}
      <h2>{f}</h2>
      {#each lista.filter((x) => x.familia === f) as x (x.codigo)}
        <div class="linea">
          <button
            type="button"
            class="cabeza"
            aria-expanded={abierto === x.codigo}
            onclick={() => (abierto = abierto === x.codigo ? '' : x.codigo)}
          >
            <span class="nombre">{x.nombre}</span>
            <span class="valor" class:muted={x.valor === null}>
              {x.valor === null ? 'No se puede calcular' : cifra(x.valor, x)}
            </span>
            <span class="notas">
              {#if x.cumple}<span class="chapa {CUMPLE[x.cumple].tono}">{CUMPLE[x.cumple].nombre}</span>{/if}
              {#if x.estado === 'parcial'}<span class="chapa gris">Faltan datos</span>{/if}
              {#if x.anterior !== null}<span class="muted">Antes: {cifra(x.anterior, x)}</span>{/if}
            </span>
          </button>
          {#if abierto === x.codigo}
            <!-- Con otros datos se empieza de nuevo: lo escrito para una máquina no puede acabar en otra. -->
            {#key d}
              <Ficha {x} {query} puede={d.puede_cambiar} alCambiar={() => version++} />
            {/key}
          {/if}
        </div>
      {/each}
    {/each}
  {/snippet}
</Cargando>

<style>
  .linea {
    border-bottom: 1px solid var(--border);
  }
  .cabeza {
    display: grid;
    grid-template-columns: minmax(0, 5fr) minmax(0, 3fr) minmax(0, 5fr);
    gap: 4px 16px;
    align-items: center;
    width: 100%;
    padding: 12px 4px;
    background: none;
    border: 0;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .cabeza:hover {
    background: var(--hover);
  }
  .valor {
    font-weight: 650;
    font-variant-numeric: tabular-nums;
  }
  .valor.muted {
    font-weight: 400;
  }
  .notas {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 12px;
    align-items: center;
  }
  @media (max-width: 640px) {
    .cabeza {
      grid-template-columns: minmax(0, 1fr) auto;
    }
    .notas {
      grid-column: 1 / -1;
    }
  }
</style>
