<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import { ESTADOS, fechaCorta, PRIORIDADES, tonoEstado, TIPOS, type Estado } from '#lib/features/ordenes/etiquetas.ts';
  import NuevaOrden from '#lib/features/ordenes/NuevaOrden.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';

  const sesion = leerSesion();
  const veTodas = sesion.puede('ordenes.ver_todas');
  // Los enlaces del inicio llegan con el filtro puesto: ?estado=aviso, ?mias=1, ?nueva=1.
  const q = page.url.searchParams;
  const estadoInicial = q.get('estado');
  let filtro = $state<'abiertas' | Estado | ''>(
    estadoInicial === 'todas'
      ? ''
      : estadoInicial && (estadoInicial in ESTADOS || estadoInicial === 'abiertas')
        ? (estadoInicial as 'abiertas' | Estado)
        : 'abiertas',
  );
  let mias = $state(!veTodas || q.get('mias') === '1');
  let nueva = $state(q.get('nueva') === '1');
  // Más filtros, para encontrar una orden concreta sin recorrer toda la lista.
  const tipoInicial = q.get('tipo');
  let tipo = $state<keyof typeof TIPOS | ''>(
    tipoInicial && tipoInicial in TIPOS ? (tipoInicial as keyof typeof TIPOS) : '',
  );
  let activo_id = $state(Number(q.get('activo_id')) || 0);
  let asignado_id = $state(Number(q.get('asignado_id')) || 0);
  let texto = $state(q.get('q') ?? '');
  // El texto se busca cuando se deja de escribir un momento, no con cada letra.
  let buscado = $state((q.get('q') ?? '').trim());
  $effect(() => {
    const t = texto.trim();
    const espera = setTimeout(() => (buscado = t), 350);
    return () => clearTimeout(espera);
  });
  const consulta = $derived({
    estado: filtro || undefined,
    mias: mias ? ('1' as const) : undefined,
    tipo: tipo || undefined,
    activo_id: activo_id || undefined,
    asignado_id: asignado_id || undefined,
    q: buscado || undefined,
  });
  const ordenes = $derived(api('GET', '/api/ordenes', { query: consulta }));
  // Los filtros quedan en la dirección: al abrir una orden y volver atrás siguen puestos, y se puede compartir.
  $effect(() => {
    const partes = Object.entries({ ...consulta, estado: filtro || 'todas' })
      .filter(([, v]) => v)
      .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`);
    const busqueda = `?${partes.join('&')}`;
    // Se sustituye la entrada del historial (no se añade otra), sin mover el foco ni el scroll.
    if (busqueda !== page.url.search)
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- es la misma página: solo cambia la consulta.
      void goto(`${resolve('/ordenes')}${busqueda}`, { replace: true, reset: false });
  });
  const activos = api('GET', '/api/activos');
  const personas = sesion.puede('ordenes.planificar') ? api('GET', '/api/asignables') : Promise.resolve([]);
  const hayFiltros = $derived(!!(tipo || activo_id || asignado_id || buscado || filtro !== 'abiertas'));
  function quitarFiltros() {
    filtro = 'abiertas';
    tipo = '';
    activo_id = 0;
    asignado_id = 0;
    texto = '';
  }
</script>

<div class="fila cabeza">
  <h1>Órdenes de trabajo</h1>
  {#if sesion.puede('ordenes.avisar')}
    <button class="btn primario" type="button" onclick={() => (nueva = !nueva)}>
      {sesion.puede('ordenes.planificar') ? 'Nueva orden' : 'Avisar de una avería'}
    </button>
  {/if}
</div>

{#if nueva}
  {#await activos then lista}
    <NuevaOrden
      planifica={sesion.puede('ordenes.planificar')}
      activos={lista}
      alCrear={(id) => goto(resolve('/ordenes/[id]', { id: String(id) }))}
    />
  {/await}
{/if}

<div class="fila filtros">
  <label class="campo">
    <span>Estado</span>
    <select bind:value={filtro}>
      <option value="abiertas">Abiertas</option>
      <option value="">Todas</option>
      {#each Object.entries(ESTADOS) as [valor, nombre] (valor)}<option value={valor}>{nombre}</option>{/each}
    </select>
  </label>
  <label class="campo">
    <span>Tipo</span>
    <select bind:value={tipo}>
      <option value="">Todos</option>
      {#each Object.entries(TIPOS) as [valor, nombre] (valor)}<option value={valor}>{nombre}</option>{/each}
    </select>
  </label>
  {#await activos then lista}
    <label class="campo">
      <span>Máquina</span>
      <select bind:value={activo_id}>
        <option value={0}>Todas</option>
        {#each lista as a (a.id)}<option value={a.id}>{a.codigo} · {a.nombre}</option>{/each}
      </select>
    </label>
  {/await}
  {#await personas then lista}
    {#if lista.length}
      <label class="campo">
        <span>Asignada a</span>
        <select bind:value={asignado_id}>
          <option value={0}>Cualquiera</option>
          {#each lista as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
        </select>
      </label>
    {/if}
  {/await}
  <label class="campo">
    <span>Buscar</span>
    <input type="search" bind:value={texto} placeholder="Palabra del título o la descripción" maxlength="100" />
  </label>
  {#if veTodas}
    <label class="fila"><input type="checkbox" bind:checked={mias} /> Solo las mías</label>
  {/if}
  {#if hayFiltros}
    <button class="btn sutil" type="button" onclick={quitarFiltros}>Quitar filtros</button>
  {/if}
</div>

<Cargando promesa={ordenes}>
  {#snippet children(lista)}
    {#if lista.length === 0}
      <p class="muted">No hay órdenes con este filtro.</p>
    {:else}
      <p class="muted">
        {lista.length === 500 ? 'Se enseñan las 500 primeras: afina el filtro.' : `${lista.length} órdenes`}
      </p>
      <div class="tabla-ancha">
        <table>
          <thead>
            <tr>
              <th>N.º</th><th>Máquina</th><th>Qué pasa</th><th class="ancho">Tipo</th><th class="ancho">
                Prioridad
              </th><th>Estado</th><th> Asignada a </th><th>Creada</th>
            </tr>
          </thead>
          <tbody>
            {#each lista as o (o.id)}
              <tr>
                <td><a href={resolve('/ordenes/[id]', { id: String(o.id) })}>{o.id}</a></td>
                <td>{o.activo_codigo}</td>
                <td><a href={resolve('/ordenes/[id]', { id: String(o.id) })}>{o.titulo}</a></td>
                <td class="ancho">{TIPOS[o.tipo]}</td>
                <td class="ancho">{PRIORIDADES[o.prioridad]}</td>
                <td><span class="chapa {tonoEstado(o.estado)}">{ESTADOS[o.estado]}</span></td>
                <td>{o.asignado ?? '—'}</td>
                <td>{fechaCorta(o.creada)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  {/snippet}
</Cargando>

<style>
  .cabeza {
    justify-content: space-between;
  }
  /* En el móvil sobran el tipo y la prioridad: se ven al abrir la orden. */
  @media (max-width: 720px) {
    .ancho {
      display: none;
    }
  }
  .filtros {
    margin: 16px 0;
    flex-wrap: wrap;
    align-items: end;
  }
</style>
