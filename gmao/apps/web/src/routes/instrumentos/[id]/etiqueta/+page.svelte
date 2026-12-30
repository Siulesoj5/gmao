<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import Etiqueta from '#lib/ui/Etiqueta.svelte';

  /**
   * La etiqueta QR de un aparato de medida. No lleva si está calibrado: lo impreso se queda viejo. Eso se ve al
   * escanearla, y solo quien puede entrar.
   */
  const id = $derived(Number(page.params.id));
  const aparato = $derived(api('GET', '/api/instrumentos/{id}', { params: { id } }));
  const ficha = $derived(resolve('/instrumentos/[id]', { id: String(id) }));
</script>

<Cargando promesa={aparato}>
  {#snippet children(a)}
    <Etiqueta
      codigo={a.codigo}
      nombre={a.nombre}
      pista="Escanéalo para ver si se puede medir con él"
      url="{location.origin}{ficha}"
      volver={ficha}
    />
  {/snippet}
</Cargando>
