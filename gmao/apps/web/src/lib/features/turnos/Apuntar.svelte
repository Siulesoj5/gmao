<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import Tramos from '#lib/features/correctivo/Tramos.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaLocal } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { GUARDIAS, type Todo, type Tramo } from './vista.ts';

  /** Poner a una persona su turno, cambiarle las horas de un día o ponerle una guardia. */
  let {
    que,
    datos,
    persona = null,
    alGuardar,
    alCancelar,
  }: {
    que: 'turno' | 'cambio' | 'guardia';
    datos: Todo;
    persona?: number | null;
    alGuardar: () => void;
    alCancelar: () => void;
  } = $props();
  const hoy = fechaLocal();
  // svelte-ignore state_referenced_locally
  let quien = $state(persona);
  let turno_id = $state<number | null>(null);
  let semana = $state(1);
  let desde = $state(hoy);
  let hasta = $state('');
  let tramos = $state<Tramo[]>([]);
  let nota = $state('');
  let tipo = $state<keyof typeof GUARDIAS>('localizable');
  const elegido = $derived(datos.turnos.find((t) => t.id === turno_id));
  const form = new EstadoForm();

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const id = quien!;
      if (que === 'turno')
        await api('PUT', '/api/turnos/personas/{id}', {
          ...{ params: { id }, body: { turno_id, desde, ...(elegido ? { semana } : {}) } },
        });
      else if (que === 'cambio')
        await api('POST', '/api/turnos/cambios', {
          body: { usuario_id: id, dia: desde, tramos: $state.snapshot(tramos), nota: nota.trim() },
        });
      else await api('POST', '/api/turnos/guardias', { body: { usuario_id: id, desde, hasta, tipo } });
      avisos.ok('Apuntado');
      alGuardar();
    });
  }
</script>

<form class="formulario" onsubmit={guardar}>
  <label class="campo">
    Quién
    <select required bind:value={quien}>
      <option value={null}>Elige…</option>
      {#each datos.personas as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
    </select>
  </label>
  {#if que === 'turno'}
    <label class="campo">
      Turno
      <select bind:value={turno_id} onchange={() => (semana = 1)}>
        <option value={null}>Ninguno: sus horas a la semana, de lunes a viernes</option>
        {#each datos.turnos as t (t.id)}<option value={t.id}>{t.nombre}</option>{/each}
      </select>
    </label>
    {#if elegido && elegido.semanas.length > 1}
      <label class="campo">
        Empieza por
        <select bind:value={semana}>
          {#each elegido.semanas as s, i (s)}<option value={i + 1}>la semana {i + 1}</option>{/each}
        </select>
      </label>
    {/if}
  {/if}
  <label class="campo">
    {que === 'cambio' ? 'Qué día' : que === 'turno' ? 'Desde qué día' : 'Primer día'}
    <CampoFecha required min={hoy} bind:value={desde} />
  </label>
  {#if que === 'guardia'}
    <label class="campo">Último día <CampoFecha required min={desde} bind:value={hasta} /></label>
    <label class="campo">
      Cómo
      <select bind:value={tipo}>
        {#each Object.entries(GUARDIAS) as [v, n] (v)}<option value={v}>{n}</option>{/each}
      </select>
    </label>
  {:else if que === 'cambio'}
    <div class="campo">
      Qué horas trabaja ese día
      <Tramos nombre="ese día" vacio="Libra" bind:tramos />
    </div>
    <label class="campo">
      Nota <input maxlength="200" placeholder="Lo cambia con otra persona…" bind:value={nota} />
    </label>
    <p class="muted">Si no está por vacaciones o por una baja, apúntalo en Ausencias.</p>
  {/if}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>Apuntar</button>
    <button class="btn" type="button" onclick={alCancelar}>Cancelar</button>
  </div>
</form>

<style>
  form {
    max-width: 520px;
    margin: 12px 0 24px;
  }
  .fila {
    display: flex;
    gap: 10px;
  }
</style>
