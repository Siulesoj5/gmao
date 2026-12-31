<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import type { Norma } from './vista.ts';

  /** Preparar una versión. Parte de la que se está preparando o, si no hay, de la que vale. */
  let { norma, alGuardar, alCerrar }: { norma: Norma; alGuardar: () => void; alCerrar: () => void } = $props();
  // Quien usa esto lo monta de nuevo cada vez.
  // svelte-ignore state_referenced_locally
  const [id, abierta, antes] = [
    norma.id,
    norma.versiones.find((v) => v.aprobada === null),
    norma.versiones.find((v) => v.id === norma.vale),
  ];
  let edicion = $state(abierta?.edicion ?? '');
  let enlace = $state((abierta ?? antes)?.enlace ?? '');
  let apartados = $state((abierta ?? antes)?.apartados ?? '');
  let cambios = $state(abierta?.cambios ?? '');
  let impacto = $state(abierta?.impacto ?? '');
  let desde = $state(abierta?.desde ?? '');
  const form = new EstadoForm();
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('PUT', '/api/normas/{id}/version', {
        params: { id },
        body: {
          ...{ edicion: edicion.trim(), enlace: enlace.trim(), apartados: apartados.trim(), desde },
          ...{ cambios: cambios.trim(), impacto: impacto.trim() },
        },
      });
      avisos.ok('Guardado. No vale hasta que se apruebe');
      alGuardar();
    });
  }
</script>

<form class="formulario" onsubmit={guardar}>
  <label class="campo">
    Edición o fecha del texto <input required maxlength="120" placeholder="Edición de 2010" bind:value={edicion} />
  </label>
  <label class="campo">
    Enlace a la fuente oficial
    <input type="url" maxlength="500" placeholder="https://www.boe.es/…" bind:value={enlace} />
  </label>
  <label class="campo">
    Apartados que nos tocan <input maxlength="500" placeholder="Artículo 4 y anexos I a III" bind:value={apartados} />
  </label>
  <label class="campo">Se aplica desde <CampoFecha required bind:value={desde} /></label>
  <label class="campo">
    Qué cambia <textarea maxlength="2000" rows="3" bind:value={cambios}></textarea>
  </label>
  <label class="campo">
    Qué hay que hacer
    <textarea maxlength="2000" rows="3" placeholder="Si no hay que hacer nada, dilo aquí" bind:value={impacto}
    ></textarea>
  </label>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>Guardar</button>
    <button class="btn" type="button" onclick={alCerrar}>Cancelar</button>
  </div>
</form>

<style>
  form {
    max-width: 640px;
  }
  .fila {
    display: flex;
    gap: 10px;
  }
</style>
