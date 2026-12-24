<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { trazadoQr } from '#lib/features/activos/qr.ts';
  import Cargando from '#lib/ui/Cargando.svelte';

  /**
   * La etiqueta QR de una máquina, lista para imprimir y pegar al pie de la máquina: el código, el nombre, el QR que
   * abre su ficha rápida (/m/<código>) y la dirección escrita. Con ?imprimir=1 (desde el clic derecho) se imprime sola.
   */
  const id = $derived(Number(page.params.id));
  const activo = $derived(api('GET', '/api/activos/{id}', { params: { id } }));
  const enlace = (codigo: string) => `${location.origin}${resolve('/m/[codigo]', { codigo })}`;
  const sola = page.url.searchParams.get('imprimir') === '1';
  $effect(() => {
    if (sola) void activo.then(() => requestAnimationFrame(() => print()));
  });
</script>

<Cargando promesa={activo}>
  {#snippet children(a)}
    {@const qr = trazadoQr(enlace(a.codigo))}
    <div class="barra no-imprimir">
      <a href={resolve('/activos/[id]', { id: String(a.id) })}>← {a.codigo}</a>
      <button class="btn primario" type="button" onclick={() => print()}>
        <Icono nombre="printer" tamano={15} />Imprimir
      </button>
    </div>
    <article class="etiqueta etiqueta-qr">
      <svg
        viewBox="0 0 {qr.lado} {qr.lado}"
        shape-rendering="crispEdges"
        role="img"
        aria-label="Código QR de {a.codigo}"
      >
        <rect width={qr.lado} height={qr.lado} fill="#fff" />
        <path d={qr.d} fill="#000" />
      </svg>
      <div class="texto">
        <span class="codigo">{a.codigo}</span>
        <span class="nombre">{a.nombre}</span>
        <span class="pista">Escanéalo para avisar de una avería o apuntar las horas de uso</span>
        <span class="url">{enlace(a.codigo)}</span>
      </div>
    </article>
  {/snippet}
</Cargando>

<style>
  @page etiqueta {
    @bottom-right {
      content: none;
    }
  }
  .barra {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin: 0 0 18px;
  }
  .etiqueta {
    display: flex;
    gap: 18px;
    align-items: center;
    width: 90mm;
    padding: 4mm;
    border: 1px dashed var(--linea);
    background: #fff;
    color: #111;
    border-radius: 6px;
  }
  svg {
    width: 34mm;
    height: 34mm;
    flex: none;
  }
  .texto {
    display: grid;
    gap: 3px;
    min-width: 0;
  }
  .etiqueta .codigo {
    color: #111;
    font-size: 20px;
    font-weight: 700;
    letter-spacing: 0.02em;
  }
  .nombre {
    color: #111;
    font-size: 13px;
    font-weight: 550;
  }
  .pista {
    font-size: 10.5px;
    color: #444;
  }
  .url {
    font-size: 9px;
    color: #666;
    word-break: break-all;
  }
  @media print {
    /* La etiqueta sale a su tamaño real (90 mm), sin pie ni número de página. */
    :global(main:has(.etiqueta-qr)) {
      zoom: 1 !important;
    }
    :global(body:has(.etiqueta-qr)) {
      page: etiqueta;
    }
    :global(body:has(.etiqueta-qr) .pie-impreso) {
      display: none;
    }
    .etiqueta {
      break-inside: avoid;
      border-style: solid;
      border-color: #999;
    }
  }
</style>
