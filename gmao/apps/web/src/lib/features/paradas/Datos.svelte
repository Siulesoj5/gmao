<script lang="ts">
  import { untrack } from 'svelte';
  import { api } from '#lib/api/client.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaLocal } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import type { Parada } from './vista.ts';

  /** Proponer una parada o cambiar sus datos. */
  let {
    parada = null,
    otras = [],
    alGuardar,
    alCancelar,
  }: {
    parada?: Parada | null;
    /** De las que se pueden copiar los trabajos al proponer una. */
    otras?: readonly { id: number; nombre: string }[];
    alGuardar: (id: number) => void;
    alCancelar: () => void;
  } = $props();
  const p = untrack(() => parada);
  let f = $state({
    ...{ nombre: p?.nombre ?? '', objetivo: p?.objetivo ?? '', contingencia: p?.contingencia ?? '' },
    ...{ responsable_id: p?.responsable_id ?? 0, desde: p?.desde ?? fechaLocal(), hasta: p?.hasta ?? fechaLocal() },
    ...{ hora: p?.hora ?? '08:00', horas_dia: p?.horas_dia ?? 8, fines_de_semana: p?.fines_de_semana ?? false },
    ...{ activos: p?.activos.map((a) => a.id) ?? [], copiar_de: 0, motivo: '' },
  });
  const activos = api('GET', '/api/activos').then((l) =>
    l.filter((a) => a.estado !== 'baja' || p?.activos.some((x) => x.id === a.id)),
  );
  const personas = api('GET', '/api/turnos')
    .then((t) => t.personas)
    .catch(() => []);
  const mueve = $derived(p?.estado === 'acordada' && (p.desde !== f.desde || p.hasta !== f.hasta));
  const form = new EstadoForm();

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const x = $state.snapshot(f);
      const body = { ...x, responsable_id: x.responsable_id || null, copiar_de: x.copiar_de || null };
      let id = p?.id;
      if (id === undefined) ({ id } = await api('POST', '/api/paradas', { body }));
      else await api('PUT', '/api/paradas/{id}', { params: { id }, body });
      avisos.ok('Guardado');
      alGuardar(id);
    });
  }
</script>

<form class="formulario" onsubmit={guardar}>
  <label class="campo">Nombre <input required maxlength="160" bind:value={f.nombre} /></label>
  <label class="campo">Para qué se para <textarea rows="2" maxlength="1000" bind:value={f.objetivo}></textarea></label>
  <fieldset>
    <legend>Máquinas que paran</legend>
    {#await activos then lista}
      {#each lista as a (a.id)}
        <label class="opcion">
          <input type="checkbox" value={a.id} bind:group={f.activos} />{a.codigo} · {a.nombre}
        </label>
      {/each}
    {/await}
  </fieldset>
  <div class="fila">
    <label class="campo">Desde <CampoFecha required bind:value={f.desde} /></label>
    <label class="campo">Hasta <CampoFecha required min={f.desde} bind:value={f.hasta} /></label>
  </div>
  {#if mueve}
    <label class="campo">
      Por qué cambian las fechas acordadas <input required maxlength="300" bind:value={f.motivo} />
    </label>
  {/if}
  <div class="fila">
    <label class="campo">Se empieza a las <input type="time" required bind:value={f.hora} /></label>
    <label class="campo">
      Horas de trabajo al día <input type="number" required min="0.5" max="24" step="0.5" bind:value={f.horas_dia} />
    </label>
  </div>
  <label class="opcion">
    <input type="checkbox" bind:checked={f.fines_de_semana} />También se trabaja sábados y domingos
  </label>
  {#await personas then lista}
    <label class="campo">
      Responsable
      <select bind:value={f.responsable_id}>
        <option value={0}>Nadie todavía</option>
        {#each lista as x (x.id)}<option value={x.id}>{x.nombre}</option>{/each}
      </select>
    </label>
  {/await}
  <label class="campo">
    Qué se hace si algo falla
    <textarea
      rows="2"
      maxlength="2000"
      placeholder="Otra fecha, otra gente, qué se deja para después y quién lo decide"
      bind:value={f.contingencia}></textarea>
  </label>
  {#if !p && otras.length}
    <label class="campo">
      Copiar los trabajos de otra
      <select bind:value={f.copiar_de}>
        <option value={0}>No, empezar de cero</option>
        {#each otras as o (o.id)}<option value={o.id}>{o.nombre}</option>{/each}
      </select>
    </label>
  {/if}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>Guardar</button>
    <button class="btn" type="button" onclick={alCancelar}>Cancelar</button>
  </div>
</form>

<style>
  form {
    max-width: 640px;
  }
  fieldset {
    display: grid;
    gap: 8px;
    border: 0;
    padding: 0;
    margin: 0;
  }
  .opcion {
    display: flex;
    gap: 6px;
    align-items: center;
  }
  .fila {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
  }
</style>
