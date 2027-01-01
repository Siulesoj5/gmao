<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import { AHORA, type Cifra, CIFRAS, type Cuadro } from '#lib/features/almacen/cuadro.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { descargarCsv, euros, fecha, numero, sumarDias } from '#lib/ui/formato.ts';

  /** Las cifras del almacén, de todo o de una parte, comparadas con el mismo tiempo justo antes. */
  let meses = $state(12);
  let almacen_id = $state('');
  let titular = $state<'' | 'propio' | 'consigna' | 'terceros'>('');
  let familia = $state('');
  let proveedor_id = $state('');
  let critico = $state<'' | '0' | '1'>('');
  let clase = $state<'' | 'A' | 'B' | 'C'>('');
  const datos = $derived(
    api('GET', '/api/almacen/cuadro', {
      query: {
        meses,
        ...(almacen_id ? { almacen_id: Number(almacen_id) } : {}),
        ...(proveedor_id ? { proveedor_id: Number(proveedor_id) } : {}),
        ...(titular ? { titular } : {}),
        ...(familia ? { familia } : {}),
        ...(critico ? { critico } : {}),
        ...(clase ? { clase } : {}),
      },
    }),
  );
  // Las listas se quedan mientras se vuelve a calcular.
  let listas = $state.raw<Cuadro | null>(null);
  $effect(() => {
    void datos.then((d) => (listas = d)).catch(() => null);
  });
  const filtrado = $derived(Boolean(almacen_id || titular || familia || proveedor_id || critico || clase));
  const quitar = () => ([almacen_id, titular, familia, proveedor_id, critico, clase] = ['', '', '', '', '', '']);
  const valor = (x: Cifra, n: number | null) => {
    if (n === null) return 'Sin datos';
    const u = CIFRAS[x.clave].unidad;
    return u === '€' ? euros(n) : `${numero(n)}${u && ` ${u}`}`;
  };
  function cambio(x: Cifra): { texto: string; tono: string } | null {
    if (x.valor === null || x.antes === null) return null;
    if (x.valor === x.antes) return { texto: 'igual que antes', tono: '' };
    const sube = x.valor > x.antes;
    const { mejor } = CIFRAS[x.clave];
    return {
      texto: `antes ${valor(x, x.antes)}`,
      tono: mejor ? ((mejor === 'sube') === sube ? 'bien' : 'alerta') : '',
    };
  }
  const descargar = (d: Cuadro) =>
    descargarCsv(
      'almacen.csv',
      ['Cifra', 'Valor', 'Periodo anterior', 'Unidad', 'Calculado con', 'Cómo se calcula'],
      d.cifras.map((x) => {
        const k = CIFRAS[x.clave];
        return [k.nombre, x.valor, x.antes, k.unidad, x.base === null ? '' : `${x.base} ${k.base ?? ''}`, k.como];
      }),
    );
</script>

{#snippet tarjetas(l: Cifra[])}
  <div class="cifras">
    {#each l as x (x.clave)}
      {@const k = CIFRAS[x.clave]}
      {@const v = cambio(x)}
      <article>
        <h3>{k.nombre}</h3>
        <strong class:vacia={x.valor === null}>{valor(x, x.valor)}</strong>
        {#if v}<span class={v.tono}>{v.texto}</span>{/if}
        {#if x.base !== null && k.base}<span class="muted">de {numero(x.base)} {k.base}</span>{/if}
        <small class="muted">{k.como}</small>
      </article>
    {/each}
  </div>
{/snippet}

<div class="cabecera">
  <h1>Cómo va el almacén</h1>
  {#if listas}
    <div class="herramientas">
      <button class="btn" type="button" onclick={() => listas && descargar(listas)}>Descargar</button>
    </div>
  {/if}
</div>
<div class="filtros">
  <select aria-label="Tiempo que se mira" bind:value={meses}>
    {#each [1, 3, 6, 12, 24] as m (m)}<option value={m}>{m === 1 ? 'Último mes' : `Últimos ${m} meses`}</option>{/each}
  </select>
  <select aria-label="Almacén" bind:value={almacen_id}>
    <option value="">Todos los almacenes</option>
    {#each listas?.almacenes ?? [] as x (x.id)}<option value={x.id}>{x.nombre}</option>{/each}
  </select>
  <select aria-label="De quién es" bind:value={titular}>
    <option value="">Propio y en consigna</option><option value="propio">Propio</option>
    <option value="consigna">En consigna</option><option value="terceros">De otros</option>
  </select>
  <select aria-label="Familia" bind:value={familia}>
    <option value="">Todas las familias</option>
    {#each listas?.familias ?? [] as x (x.id)}<option value={x.id}>{x.nombre}</option>{/each}
  </select>
  <select aria-label="Proveedor" bind:value={proveedor_id}>
    <option value="">Todos los proveedores</option>
    {#each listas?.proveedores ?? [] as x (x.id)}<option value={x.id}>{x.nombre}</option>{/each}
  </select>
  <select aria-label="Críticos" bind:value={critico}>
    <option value="">Críticos o no</option><option value="1">Solo críticos</option><option value="0">
      Sin los críticos
    </option>
  </select>
  {#if listas?.clasificacion}
    <select aria-label="Clase" bind:value={clase}>
      <option value="">Todas las clases</option>
      {#each ['A', 'B', 'C'] as v (v)}<option value={v}>Clase {v} de «{listas.clasificacion}»</option>{/each}
    </select>
  {/if}
  {#if filtrado}<button class="btn sutil" type="button" onclick={quitar}>Quitar los filtros</button>{/if}
</div>
<Cargando promesa={datos}>
  {#snippet children(d)}
    <h2>Ahora</h2>
    {@render tarjetas(d.cifras.filter((x) => AHORA.includes(x.clave)))}
    <h2>Del {fecha(d.desde)} al {fecha(sumarDias(d.hasta, -1))}</h2>
    {@render tarjetas(d.cifras.filter((x) => !AHORA.includes(x.clave)))}
    <p class="muted">
      «Antes» es el mismo número de días justo antes, desde el {fecha(d.antes_desde)}.
      {#if almacen_id || titular}
        Los mínimos y los pedidos son de toda la organización: de una parte de los almacenes no se sabe.
      {/if}
    </p>
  {/snippet}
</Cargando>

<style>
  .filtros {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 12px;
  }
  .filtros select {
    max-width: 100%;
    width: auto;
  }
  .cifras {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    gap: 12px;
    margin-bottom: 20px;
  }
  article {
    display: grid;
    align-content: start;
    gap: 4px;
    padding: 14px 16px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--hoja);
  }
  h3 {
    margin: 0;
    font-size: inherit;
    font-weight: 500;
  }
  strong {
    font-size: 1.5rem;
  }
  .vacia {
    color: var(--muted);
    font-size: 1rem;
  }
  .bien {
    color: var(--ok);
  }
  .alerta {
    color: var(--danger);
  }
</style>
