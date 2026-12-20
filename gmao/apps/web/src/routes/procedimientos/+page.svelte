<script lang="ts">
  import Gamas from '#lib/features/preventivo/Gamas.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';

  /**
   * Procedimientos de trabajo: las gamas de mantenimiento, con su checklist, las horas previstas y los repuestos. Son
   * las mismas que usan los planes preventivos; aquí se consultan y se editan sin pasar por ellos.
   */
  const sesion = leerSesion();
</script>

<h1>Gamas de trabajo</h1>
<p class="muted">
  Cada gama es el procedimiento de un trabajo: los pasos que hay que comprobar o medir, las horas previstas y los
  repuestos que lleva.
</p>
<Gamas gestiona={sesion.puede('preventivo.gestionar')} />
