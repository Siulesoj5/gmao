<script lang="ts">
  import { trazadoQr } from '#lib/features/activos/qr.ts';
  import Icono from '#lib/features/marco/Icono.svelte';

  /** Una etiqueta de 90 mm con su QR, lista para imprimir. El QR solo lleva la dirección: para ver algo hay que entrar. */
  let {
    codigo,
    nombre,
    pista,
    url,
    volver,
    imprimir = false,
  }: { codigo: string; nombre: string; pista: string; url: string; volver: string; imprimir?: boolean } = $props();
  const qr = $derived(trazadoQr(url));
  $effect(() => {
    if (imprimir) requestAnimationFrame(() => print());
  });
</script>

<div class="barra no-imprimir">
  <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- la dirección llega ya resuelta -->
  <a href={volver}>← {codigo}</a>
  <button class="btn primario" type="button" onclick={() => print()}>
    <Icono nombre="printer" tamano={15} />Imprimir
  </button>
</div>
<article class="etiqueta etiqueta-qr">
  <svg viewBox="0 0 {qr.lado} {qr.lado}" shape-rendering="crispEdges" role="img" aria-label="Código QR de {codigo}">
    <rect width={qr.lado} height={qr.lado} fill="#fff" />
    <path d={qr.d} fill="#000" />
  </svg>
  <div class="texto">
    <span class="codigo">{codigo}</span>
    <span class="nombre">{nombre}</span>
    <span class="pista">{pista}</span>
    <span class="url">{url}</span>
  </div>
</article>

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
