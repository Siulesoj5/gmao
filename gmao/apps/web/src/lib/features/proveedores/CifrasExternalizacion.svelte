<script lang="ts">
  import { euros } from '#lib/ui/formato.ts';
  import { type Cifras, FILAS } from './externalizacion.ts';

  /** Un proveedor al lado del personal propio, de los demás y, si la hay, de la revisión anterior. */
  let { cifras, antes = null }: { cifras: Cifras; antes?: Cifras | null } = $props();
  const columnas = $derived([
    { nombre: 'Este proveedor', g: cifras.suyo },
    ...(antes ? [{ nombre: 'La otra vez', g: antes.suyo }] : []),
    { nombre: 'Nosotros', g: cifras.propio },
    { nombre: 'Otros proveedores', g: cifras.otros },
  ]);
  // Una fila sin ningún dato (por ejemplo, los costes para quien no los ve) no se enseña.
  const filas = $derived(FILAS.filter((f) => columnas.some((c) => f.dato(c.g) !== null)));
</script>

<div class="tabla-ancha">
  <table>
    <thead>
      <tr>
        <th></th>{#each columnas as c (c.nombre)}<th>{c.nombre}</th>{/each}
      </tr>
    </thead>
    <tbody>
      {#each filas as f (f.nombre)}
        <tr>
          <td>{f.nombre}</td>
          {#each columnas as c (c.nombre)}
            {@const n = f.dato(c.g)}
            <td>
              {#if n === null}<span class="muted">Sin datos</span>{:else}{f.escribir(n)}{/if}
            </td>
          {/each}
        </tr>
      {/each}
    </tbody>
  </table>
</div>
<p class="muted">
  Se comparan trabajos del mismo tipo en máquinas de la misma clase. Ha trabajado en {cifras.maquinas === 1
    ? 'una máquina'
    : `${cifras.maquinas} máquinas`}; de criticidad A, {cifras.criticas || 'ninguna'}.{#if cifras.cuotas}
    Lo que cuesta lleva dentro {euros(cifras.cuotas)} de cuotas de contratos.{/if}
</p>

<style>
  td:first-child {
    min-width: 110px;
    white-space: normal;
  }
  @media (max-width: 600px) {
    th,
    td {
      padding-inline: 8px;
      white-space: normal;
    }
  }
</style>
