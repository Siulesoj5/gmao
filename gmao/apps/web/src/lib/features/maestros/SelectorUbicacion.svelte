<script lang="ts">
  import Icono from '#lib/features/marco/Icono.svelte';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { conAlta } from '#lib/ui/desplegable.ts';
  import { creadorPara } from './alta-rapida.svelte.ts';

  /**
   * Desplegable de ubicaciones (con su ruta completa). Así nadie escribe la ubicación a mano y no salen mil versiones
   * del mismo sitio. Las dadas de baja no se ofrecen, salvo la que ya tenga la máquina. La que falta se añade desde el
   * propio desplegable.
   */
  let {
    valor = $bindable(0),
    etiqueta = 'Ubicación',
    vacio = 'Sin ubicación',
    fijo = false,
  }: { valor?: number; etiqueta?: string; vacio?: string; fijo?: boolean } = $props();
  const sesion = leerSesion();
  let lista = $state.raw<Respuesta<'/api/ubicaciones'>>([]);
  const cargar = async () => {
    lista = await api('GET', '/api/ubicaciones').catch(() => lista);
  };
  void cargar();
  const alta = $derived(
    fijo
      ? undefined
      : conAlta(() =>
          creadorPara(
            sesion,
            { tipo: 'ubicacion' },
            async (x) => {
              await cargar();
              valor = x.id;
            },
            cargar,
          ),
        ),
  );
</script>

<label class="campo">
  <span><Icono nombre="map-pin" tamano={16} />{etiqueta}</span>
  <select bind:value={valor} {@attach alta}>
    <option value={0}>{vacio}</option>
    {#each lista.filter((u) => u.activo || u.id === valor) as u (u.id)}<option value={u.id}>{u.ruta}</option>{/each}
  </select>
</label>
