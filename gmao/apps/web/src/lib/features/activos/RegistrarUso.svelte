<script lang="ts">
  import Icono from '#lib/features/marco/Icono.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { api } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaLocal, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Apuntar las horas que ha funcionado la máquina. Es el «reloj» de la fiabilidad: sin horas de uso no se puede
   * calcular el MTBF ni saber cuándo toca un preventivo por uso. Se puede apuntar lo de una sesión o, si la máquina
   * tiene cuentahoras, copiar lo que marca y el programa calcula la diferencia (así no se acumulan errores de suma).
   */
  let {
    activoId,
    horasActuales,
    desfase = 0,
    alRegistrar,
  }: { activoId: number; horasActuales: number; desfase?: number; alRegistrar: () => void } = $props();
  /** Lo que tendría que marcar el cuentahoras: no son las horas de la máquina si se lo han cambiado. */
  const marca = $derived(Math.round((horasActuales - desfase) * 100) / 100);
  let modo = $state<'sesion' | 'contador'>('sesion');
  let horas = $state<number | null>(null);
  let lectura = $state<number | null>(null);
  let dia = $state(fechaLocal());
  let trabajo = $state('');
  const form = new EstadoForm();
  const avance = $derived(lectura === null ? null : Math.round((lectura - marca) * 100) / 100);

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const apuntadas = modo === 'sesion' ? (horas ?? 0) : (avance ?? 0);
      await api('POST', '/api/activos/{id}/uso', {
        params: { id: activoId },
        body:
          modo === 'sesion'
            ? { horas: horas ?? 0, fecha: dia, trabajo: trabajo.trim() }
            : { lectura_contador: lectura ?? 0, fecha: dia, trabajo: trabajo.trim() },
      });
      avisos.ok(`Apuntadas ${numero(apuntadas)} h`);
      horas = null;
      lectura = null;
      trabajo = '';
      alRegistrar();
    });
  }
</script>

<form class="formulario" onsubmit={enviar}>
  <h2>Registrar uso</h2>
  <div role="radiogroup" aria-label="Cómo apuntar">
    <label><input type="radio" bind:group={modo} value="sesion" /> Horas de esta sesión</label>
    <label><input type="radio" bind:group={modo} value="contador" /> Lo que marca el cuentahoras</label>
  </div>
  {#if modo === 'sesion'}
    <label class="campo">
      <span><Icono nombre="timer" tamano={16} />Horas de funcionamiento</span>
      <input placeholder="Obligatorio" type="number" min="0.1" max="24" step="0.1" required bind:value={horas} />
    </label>
  {:else}
    <label class="campo">
      <span><Icono nombre="timer" tamano={16} />Lectura del cuentahoras (h)</span>
      <input
        placeholder="Obligatorio"
        type="number"
        max="10000000"
        min={marca}
        step="0.1"
        required
        bind:value={lectura}
      />
    </label>
    <p class="muted">
      La última vez marcaba {numero(marca)} h.
      {#if avance !== null && avance > 0}Se sumarán <strong>{numero(avance)} h</strong>.{/if}
    </p>
  {/if}
  <label class="campo">
    <span><Icono nombre="calendar" tamano={16} />Día</span><CampoFecha max={fechaLocal()} required bind:value={dia} />
  </label>
  <label class="campo">
    <span><Icono nombre="list-checks" tamano={16} />Trabajo o práctica</span><input
      placeholder="Añadir"
      maxlength="200"
      bind:value={trabajo}
    />
  </label>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div><button class="btn primario" disabled={form.ocupado}>Apuntar</button></div>
</form>
