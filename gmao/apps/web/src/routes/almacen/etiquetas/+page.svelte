<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import { trazadoQr } from '#lib/features/activos/qr.ts';
  import { type Etiqueta, repetir } from '#lib/features/almacen/codigos.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';

  /**
   * Etiquetas con QR para pegar en las cajas de los repuestos o en las estanterías. Solo llevan el código, el nombre y la
   * dirección: las existencias se ven al leerla, y solo quien puede entrar.
   */
  const pedido = Number(page.url.searchParams.get('repuesto')) || 0;
  let de = $state<'repuestos' | 'huecos'>('repuestos');
  let busca = $state('');
  let copias = $state<Record<string, number>>(pedido ? { [`r${pedido}`]: 1 } : {});
  const datos = Promise.all([api('GET', '/api/almacen/repuestos'), api('GET', '/api/almacen/huecos')]).then(
    ([repuestos, huecos]) => ({
      repuestos: repuestos
        .filter((r) => r.activo || r.id === pedido)
        .map((r): Etiqueta => ({
          ...{ clave: `r${r.id}`, codigo: r.codigo, nombre: r.descripcion },
          ruta: resolve('/almacen/[id]', { id: String(r.id) }),
        })),
      huecos: huecos.map((h): Etiqueta => ({
        ...{ clave: `h${h.almacen_id}-${h.hueco}`, codigo: h.hueco, nombre: h.almacen },
        ruta: `${resolve('/almacen/hueco')}?almacen=${h.almacen_id}&hueco=${encodeURIComponent(h.hueco)}`,
      })),
    }),
  );
  const TOPE = 100;
</script>

<div class="no-imprimir">
  <h1>Etiquetas</h1>
  <p class="muted">Elige cuáles y cuántas de cada una. Al leerlas con el móvil se abre su ficha.</p>
</div>
<Cargando promesa={datos}>
  {#snippet children(d)}
    {@const q = busca.trim().toLowerCase()}
    {@const salen = d[de].filter((e) => `${e.codigo} ${e.nombre}`.toLowerCase().includes(q))}
    {@const hoja = repetir([...d.repuestos, ...d.huecos], copias)}
    <div class="no-imprimir">
      <div class="fila filtros">
        <select aria-label="De qué" bind:value={de}>
          <option value="repuestos">Repuestos ({d.repuestos.length})</option>
          <option value="huecos">Huecos ({d.huecos.length})</option>
        </select>
        <input type="search" aria-label="Buscar" placeholder="Buscar" bind:value={busca} />
        <button
          class="btn"
          type="button"
          disabled={!salen.length}
          onclick={() => (copias = { ...copias, ...Object.fromEntries(salen.slice(0, 300).map((e) => [e.clave, 1])) })}
        >
          Una de cada
        </button>
        <button class="btn sutil" type="button" disabled={!hoja.length} onclick={() => (copias = {})}>Ninguna</button>
      </div>
      <ul class="lista">
        {#each salen.slice(0, TOPE) as e (e.clave)}
          <li>
            <label>
              <span><b>{e.codigo}</b> <span class="muted">{e.nombre}</span></span>
              <input
                type="number"
                min="0"
                max="50"
                aria-label="Cuántas de {e.codigo}"
                value={copias[e.clave] ?? 0}
                onchange={(ev) => (copias = { ...copias, [e.clave]: Number(ev.currentTarget.value) || 0 })}
              />
            </label>
          </li>
        {:else}
          <li class="muted">{de === 'huecos' ? 'Ningún repuesto tiene puesto su hueco.' : 'No hay ninguno.'}</li>
        {/each}
      </ul>
      {#if salen.length > TOPE}<p class="muted">Salen los {TOPE} primeros. Busca para ver los demás.</p>{/if}
      <p class="fila">
        <button class="btn primario" type="button" disabled={!hoja.length} onclick={() => print()}>
          <Icono nombre="printer" tamano={15} />Imprimir {hoja.length || ''}
        </button>
      </p>
    </div>
    <div class="hoja etiquetas-almacen">
      {#each hoja as e (e.clave)}
        {@const qr = trazadoQr(location.origin + e.ruta)}
        <article>
          <svg viewBox="0 0 {qr.lado} {qr.lado}" shape-rendering="crispEdges" role="img" aria-label="QR de {e.codigo}">
            <rect width={qr.lado} height={qr.lado} fill="#fff" />
            <path d={qr.d} fill="#000" />
          </svg>
          <div>
            <b>{e.codigo}</b>
            <span>{e.nombre}</span>
          </div>
        </article>
      {/each}
    </div>
  {/snippet}
</Cargando>

<style>
  .filtros {
    flex-wrap: wrap;
  }
  .filtros input {
    flex: 1 1 180px;
    min-width: 0;
  }
  .lista {
    list-style: none;
    margin: 12px 0;
    padding: 0;
    max-height: 320px;
    overflow: auto;
    border: 1px solid var(--border);
    border-radius: 8px;
  }
  .lista li {
    padding: 6px 12px;
    border-bottom: 1px solid var(--border);
  }
  .lista label {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
  }
  .lista input {
    width: 116px;
    flex: none;
  }
  .hoja {
    display: flex;
    flex-wrap: wrap;
    gap: 3mm;
  }
  article {
    display: flex;
    align-items: center;
    gap: 2mm;
    width: 62mm;
    height: 29mm;
    padding: 1.5mm;
    overflow: hidden;
    background: #fff;
    color: #111;
    border: 1px dashed #999;
    border-radius: 4px;
  }
  svg {
    width: 25mm;
    height: 25mm;
    flex: none;
  }
  article div {
    display: grid;
    gap: 1mm;
    min-width: 0;
  }
  article b {
    color: #111;
    font-size: 14px;
    overflow-wrap: anywhere;
  }
  article span {
    color: #111;
    font-size: 10.5px;
    line-height: 1.25;
    max-height: 3.8em;
    overflow: hidden;
  }
  @page etiquetas {
    margin: 10mm;
    @bottom-right {
      content: none;
    }
  }
  @media print {
    :global(main:has(.etiquetas-almacen)) {
      zoom: 1 !important;
    }
    :global(body:has(.etiquetas-almacen)) {
      page: etiquetas;
    }
    :global(body:has(.etiquetas-almacen) .pie-impreso) {
      display: none;
    }
    article {
      break-inside: avoid;
    }
  }
</style>
