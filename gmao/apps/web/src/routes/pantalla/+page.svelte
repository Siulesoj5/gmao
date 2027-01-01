<script lang="ts">
  import { codigoDelEnlace } from '#lib/features/inicio/pantalla.ts';
  import PantallaTaller from '#lib/features/inicio/PantallaTaller.svelte';

  /** La pantalla colgada en el taller. Se abre con su enlace, sin la cuenta de nadie. */
  const codigo = codigoDelEnlace(globalThis.location?.hash ?? '');
</script>

<svelte:head><title>Pantalla del taller</title></svelte:head>
<PantallaTaller {codigo} />
