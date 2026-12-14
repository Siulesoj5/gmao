<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Apuntar las horas que ha funcionado la máquina. Es el «reloj» de la fiabilidad: sin horas de uso no se puede
   * calcular el MTBF ni saber cuándo toca un preventivo por uso.
   */
  let { activoId, alRegistrar }: { activoId: number; alRegistrar: () => void } = $props();
  let horas = $state<number | null>(null);
  let trabajo = $state('');
  const form = new EstadoForm();

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/activos/{id}/uso', {
        params: { id: activoId },
        body: { horas: horas ?? 0, trabajo: trabajo.trim() },
      });
      avisos.ok(`Apuntadas ${horas} h`);
      horas = null;
      trabajo = '';
      alRegistrar();
    });
  }
</script>

<form class="panel uso" onsubmit={enviar}>
  <h2>Registrar uso</h2>
  <label class="campo">
    <span>Horas de funcionamiento</span><input
      type="number"
      min="0.1"
      max="24"
      step="0.1"
      required
      bind:value={horas}
    />
  </label>
  <label class="campo"><span>Trabajo o práctica (opcional)</span><input maxlength="200" bind:value={trabajo} /></label>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div><button class="btn primario" disabled={form.ocupado}>Apuntar</button></div>
</form>

<style>
  .uso {
    display: grid;
    gap: 12px;
  }
  h2 {
    margin: 0;
  }
</style>
