<script lang="ts">
  import Icono from '#lib/features/marco/Icono.svelte';
  import { api } from '#lib/api/client.ts';
  import TareasAutomaticas from '#lib/features/organizaciones/TareasAutomaticas.svelte';
  import CabeceraAdministracion from '#lib/features/organizaciones/CabeceraAdministracion.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Ajustes del programa (solo administradores). */
  const ajustes = api('GET', '/api/ajustes');
  let nombre_taller = $state('');
  let codigo_fuente = $state('');
  const form = new EstadoForm();
  const rellenar = (a: { nombre_taller: string; codigo_fuente: string }) => {
    nombre_taller = a.nombre_taller;
    codigo_fuente = a.codigo_fuente;
  };
  /** Lo último guardado, para poder deshacer. */
  let antes: { nombre_taller: string; codigo_fuente: string } | null = null;
  void ajustes.then((a) => {
    rellenar(a);
    antes = { nombre_taller: a.nombre_taller, codigo_fuente: a.codigo_fuente };
  });

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const body = { nombre_taller: nombre_taller.trim(), codigo_fuente: codigo_fuente.trim() };
      const previo = antes;
      await api('PUT', '/api/ajustes', { body });
      antes = body;
      if (previo)
        avisos.hecho(
          'Guardado',
          () => api('PUT', '/api/ajustes', { body: previo }),
          () => {
            rellenar(previo);
            antes = previo;
          },
        );
    });
  }
</script>

<CabeceraAdministracion actual="configuracion" />
<p class="muted">Lo que vale para toda la instalación. Los módulos y ajustes de cada organización están en su ficha.</p>
<Cargando promesa={ajustes}>
  <form class="formulario" onsubmit={guardar}>
    <label class="campo">
      <span><Icono nombre="building-2" tamano={16} />Nombre del taller</span><input
        placeholder="Añadir"
        maxlength="120"
        bind:value={nombre_taller}
      />
    </label>
    <label class="campo">
      <span><Icono nombre="link" tamano={16} />Enlace al código fuente</span>
      <input type="url" placeholder="https://…" bind:value={codigo_fuente} /><small class="muted">
        Licencia AGPL: quien usa el programa tiene derecho a verlo.
      </small>
    </label>
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <div><button class="btn primario" disabled={form.ocupado}>Guardar</button></div>
  </form>
</Cargando>
<TareasAutomaticas />
