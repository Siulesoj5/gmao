<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaHora, fechaLocal, sumarDias } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { delDia, RATOS, type Rato } from './aplazar.ts';

  /** Dejar un aviso para más tarde: hasta cuándo y por qué. */
  const { id, hecho, cancelar }: { id: number; hecho: () => void; cancelar: () => void } = $props();
  let rato = $state<Rato>('manana');
  let dia = $state(sumarDias(fechaLocal(), 7));
  let motivo = $state('');
  const form = new EstadoForm();

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const hasta = (rato === 'dia' ? delDia(dia) : RATOS[rato].hasta(new Date())).toISOString();
      await api('PUT', '/api/notificaciones/{id}/aplazar', { params: { id }, body: { hasta, motivo: motivo.trim() } });
      avisos.ok(`Te lo vuelvo a avisar el ${fechaHora(hasta.slice(0, 19).replace('T', ' '))}`);
      hecho();
    });
  }
</script>

<form class="formulario" onsubmit={guardar}>
  <label class="campo">
    <span>Volver a avisarme</span>
    <select bind:value={rato}>
      {#each Object.entries(RATOS) as [k, r] (k)}<option value={k}>{r.nombre}</option>{/each}
      <option value="dia">Otro día</option>
    </select>
  </label>
  {#if rato === 'dia'}
    <div class="campo">
      <span>Qué día</span>
      <CampoFecha bind:value={dia} aria-label="Qué día" />
    </div>
  {/if}
  <label class="campo">
    <span>Por qué</span>
    <input bind:value={motivo} required maxlength="200" />
  </label>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>Guardar</button>
    <button class="btn sutil" type="button" onclick={cancelar}>Cancelar</button>
  </div>
</form>

<style>
  form {
    grid-template-columns: minmax(0, 1fr);
    padding: 8px;
  }
  /* En la campana hay poco ancho: el nombre va encima del campo. */
  form .campo {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
  }
</style>
