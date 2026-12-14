<script lang="ts">
  import { resolve } from '$app/paths';

  /** Un número grande que se puede pulsar para ir a la lista de lo que cuenta (con su filtro). Sin recuadro. */
  let {
    valor,
    nombre,
    ruta,
    filtro = '',
    alerta = false,
  }: { valor: number; nombre: string; ruta: '/ordenes' | '/preventivo'; filtro?: string; alerta?: boolean } = $props();
</script>

<a class="cifra" class:alerta={alerta && valor > 0} class:cero={valor === 0} href="{resolve(ruta)}{filtro}">
  <span class="valor">{valor}</span>
  <span class="nombre">{nombre}</span>
</a>

<style>
  .cifra {
    display: grid;
    gap: 2px;
    color: var(--text);
    text-decoration: none;
    padding-left: 14px;
    border-left: 3px solid var(--accent);
  }
  .cifra:hover .nombre {
    text-decoration: underline;
  }
  .valor {
    font-size: 40px;
    line-height: 1.1;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.02em;
  }
  .nombre {
    color: var(--muted);
    font-size: 14px;
  }
  .cero {
    border-left-color: var(--border);
  }
  .cero .valor {
    color: var(--muted);
  }
  .alerta {
    border-left-color: var(--danger);
  }
  .alerta .valor {
    color: var(--danger);
  }
</style>
