<script lang="ts">
  import Icono from '#lib/features/marco/Icono.svelte';
  import { api } from '#lib/api/client.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { ESTADOS_SOPORTE } from './etiquetas.ts';

  /**
   * Para el personal de soporte: pedir acceso a una organización por su código. Hasta que alguien que la administra
   * lo autoriza no se ve nada; después, solo se consulta, durante las horas autorizadas.
   */
  let { alCambiar }: { alCambiar: () => void } = $props();
  let codigo = $state('');
  let motivo = $state('');
  let horas = $state(4);
  let lista = $state(api('GET', '/api/soporte/solicitudes'));
  const form = new EstadoForm();

  function pedir(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/soporte/solicitudes', { body: { codigo: codigo.trim(), motivo: motivo.trim(), horas } });
      avisos.ok('Solicitud enviada a quien administra la organización');
      codigo = '';
      motivo = '';
      lista = api('GET', '/api/soporte/solicitudes');
    });
  }
</script>

<section class="formulario">
  <h2>Acceso de soporte</h2>
  <form class="fila" onsubmit={pedir}>
    <label class="campo">
      <span><Icono nombre="hash" tamano={16} />Código de la organización</span><input
        data-solo="codigo"
        placeholder="Obligatorio"
        required
        bind:value={codigo}
      />
    </label>
    <label class="campo">
      <span><Icono nombre="message-square" tamano={16} />Motivo</span><input
        placeholder="Obligatorio"
        required
        maxlength="500"
        bind:value={motivo}
      />
    </label>
    <label class="campo">
      <span><Icono nombre="timer" tamano={16} />Horas</span><input
        placeholder="Añadir"
        type="number"
        min="1"
        max="72"
        bind:value={horas}
      />
    </label>
    <button class="btn primario" disabled={form.ocupado}>Pedir acceso</button>
  </form>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <Cargando promesa={lista}>
    {#snippet children(sols)}
      <ul>
        {#each sols as s (s.id)}
          <li>
            {s.organizacion}: {ESTADOS_SOPORTE[s.estado]}
            {#if s.vigente && s.hasta}
              hasta {fechaHora(s.hasta)}
              <button class="btn sutil" type="button" onclick={alCambiar}>Entrar</button>
            {/if}
            <span class="muted">· {s.motivo}</span>
          </li>
        {:else}
          <li class="muted">Todavía no has pedido ningún acceso.</li>
        {/each}
      </ul>
    {/snippet}
  </Cargando>
</section>
