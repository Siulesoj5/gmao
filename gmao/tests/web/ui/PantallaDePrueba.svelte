<script lang="ts">
  import Cargando from '#lib/ui/Cargando.svelte';

  // Una pantalla mínima: enseña lo que llega y tiene un campo donde se está escribiendo.
  let { promesa, callado = false }: { promesa: Promise<string>; callado?: boolean } = $props();
</script>

<Cargando {promesa} {callado}>
  {#snippet children(d)}
    <p>Dato: {d}</p>
    <input aria-label="Comentario" />
  {/snippet}
</Cargando>
