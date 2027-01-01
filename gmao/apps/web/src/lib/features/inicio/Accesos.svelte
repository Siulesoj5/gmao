<script lang="ts">
  import { resolve } from '$app/paths';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';

  /** Botones a lo que más se usa. Solo salen los que la persona puede usar; avisar de una avería ya está arriba. */
  const sesion = leerSesion();
</script>

<nav aria-label="Accesos rápidos">
  {#if sesion.puede('ordenes.avisar') || sesion.puede('ordenes.ver_todas')}
    <a class="btn" href={resolve('/ordenes')}><Icono nombre="ordenes" tamano={16} />Órdenes</a>
  {/if}
  {#if sesion.puede('activos.ver')}
    <a class="btn" href={resolve('/activos')}><Icono nombre="activos" tamano={16} />Máquinas</a>
  {/if}
  {#if sesion.puede('ordenes.planificar') && sesion.tieneModulo('plan')}
    <a class="btn" href={resolve('/plan')}><Icono nombre="planificacion" tamano={16} />Plan semanal</a>
  {/if}
  {#if sesion.puede('preventivo.medir') && sesion.tieneModulo('rondas')}
    <a class="btn" href={resolve('/rondas')}><Icono nombre="activity" tamano={16} />Rondas</a>
  {/if}
  {#if sesion.puede('almacen.ver') && sesion.tieneModulo('almacen')}
    <a class="btn" href={resolve('/almacen')}><Icono nombre="repuestos" tamano={16} />Almacén</a>
  {/if}
  {#if sesion.puede('documentos.ver')}
    <a class="btn" href={resolve('/documentos')}><Icono nombre="file-text" tamano={16} />Documentos</a>
  {/if}
</nav>

<style>
  nav {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 16px 0 24px;
  }
</style>
