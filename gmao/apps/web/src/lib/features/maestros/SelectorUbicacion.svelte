<script lang="ts">
  import { api } from '#lib/api/client.ts';

  /**
   * Desplegable de ubicaciones (con su ruta completa). Así nadie escribe la ubicación a mano y no salen mil versiones
   * del mismo sitio. Las dadas de baja no se ofrecen, salvo la que ya tenga la máquina.
   */
  let { valor = $bindable(0), etiqueta = 'Ubicación' }: { valor?: number; etiqueta?: string } = $props();
  const ubicaciones = api('GET', '/api/ubicaciones');
</script>

<label class="campo">
  <span>{etiqueta}</span>
  <select bind:value={valor}>
    <option value={0}>Sin ubicación</option>
    {#await ubicaciones then lista}
      {#each lista.filter((u) => u.activo || u.id === valor) as u (u.id)}<option value={u.id}>{u.ruta}</option>{/each}
    {/await}
  </select>
</label>
