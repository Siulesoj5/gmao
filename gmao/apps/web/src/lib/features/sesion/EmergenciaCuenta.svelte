<script lang="ts">
  import { api, mensajeDeError } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import type { Sesion } from './sesion.svelte.ts';

  /** Para las personas designadas: activar el acceso de emergencia de esta organización o terminarlo. */
  let { sesion }: { sesion: Sesion } = $props();
  let version = $state(0);
  const estado = $derived.by(() => {
    void version;
    return api('GET', '/api/emergencia');
  });
  let motivo = $state('');
  let horas = $state(4);
  const form = new EstadoForm();

  function activar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/emergencia', { body: { motivo: motivo.trim(), horas } });
      avisos.ok('Acceso de emergencia activado');
      motivo = '';
      version++;
      await sesion.cargar();
    });
  }

  async function terminar(id: number) {
    try {
      await api('POST', '/api/emergencia/{id}/terminar', { params: { id } });
      avisos.ok('Acceso de emergencia terminado');
      version++;
      await sesion.cargar();
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }
</script>

<Cargando promesa={estado}>
  {#snippet children(s)}
    {#if s.acceso?.estado === 'en_curso'}
      {@const a = s.acceso}
      <p>Activo hasta el {fechaHora(a.hasta)}. <span class="muted">Motivo: {a.motivo}</span></p>
      <div><button class="btn" type="button" onclick={() => terminar(a.id)}>Terminar ahora</button></div>
    {:else if s.acceso}
      <p class="muted">
        El último acabó el {fechaHora(s.acceso.hasta)} y falta que lo revise quien administra la organización. Hasta entonces
        no puedes activar otro.
      </p>
    {:else}
      <p class="muted">
        Úsalo solo si no hay nadie que administre y el trabajo no puede esperar. Te deja hacer todo el trabajo de la
        organización, sin tocar cuentas ni permisos. Se avisa a quien administra, queda registrado lo que cambies y otra
        persona lo revisa después.
      </p>
      <form class="formulario" onsubmit={activar}>
        <label class="campo">
          <span><Icono nombre="message-square" tamano={16} />Motivo</span>
          <input placeholder="Obligatorio" required maxlength="300" bind:value={motivo} />
        </label>
        <label class="campo">
          <span><Icono nombre="timer" tamano={16} />Horas</span>
          <input type="number" min="0.5" max={s.horas_maximas} step="0.5" required bind:value={horas} />
        </label>
        {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
        <div><button class="btn primario" disabled={form.ocupado}>Activar</button></div>
      </form>
    {/if}
  {/snippet}
</Cargando>
