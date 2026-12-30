<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import Etiqueta from '#lib/ui/Etiqueta.svelte';

  /**
   * La etiqueta QR de una máquina, para pegarla al pie: el QR abre su ficha rápida (/m/<código>). Con ?imprimir=1
   * (desde el clic derecho) se imprime sola.
   */
  const id = $derived(Number(page.params.id));
  const activo = $derived(api('GET', '/api/activos/{id}', { params: { id } }));
</script>

<Cargando promesa={activo}>
  {#snippet children(a)}
    <Etiqueta
      codigo={a.codigo}
      nombre={a.nombre}
      pista="Escanéalo para avisar de una avería o apuntar las horas de uso"
      url="{location.origin}{resolve('/m/[codigo]', { codigo: a.codigo })}"
      volver={resolve('/activos/[id]', { id: String(a.id) })}
      imprimir={page.url.searchParams.get('imprimir') === '1'}
    />
  {/snippet}
</Cargando>
