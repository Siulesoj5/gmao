<script lang="ts">
  import { untrack } from 'svelte';
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { type Fase, FASES, type Parada, type Relacion, RELACIONES, type Trabajo } from './vista.ts';

  /** Añadir o cambiar un trabajo de la parada: cuánto lleva y qué va antes. */
  let {
    parada,
    trabajo = null,
    alCambiar,
    alCancelar,
  }: { parada: Parada; trabajo?: Trabajo | null; alCambiar: () => void; alCancelar: () => void } = $props();
  const t = untrack(() => trabajo);
  const cerrada = $derived(parada.estado === 'terminada' || parada.estado === 'cancelada');
  let f = $state({
    ...{ fase: t?.fase ?? ('intervencion' as Fase), nombre: t?.nombre ?? '', orden_id: t?.orden_id ?? 0 },
    ...{ horas: t?.horas ?? null, optimista: t?.optimista ?? null, pesimista: t?.pesimista ?? null },
    no_antes: t?.no_antes ?? 0,
    antes: t?.antes.map((x) => ({ ...x })) ?? ([] as Trabajo['antes']),
  });
  let dudas = $state(t?.optimista != null);
  const otros = $derived(parada.trabajos.filter((x) => x.id !== t?.id));
  const libres = $derived(otros.filter((x) => !f.antes.some((a) => a.id === x.id)));
  const form = new EstadoForm();

  function elegirOrden(id: number) {
    f.orden_id = id;
    const o = parada.candidatas.find((x) => x.id === id);
    if (!o) return;
    f.nombre ||= o.titulo;
    f.horas ??= o.horas_estimadas;
  }
  const hacer = (que: () => Promise<unknown>, dicho: string) =>
    form.run(async () => {
      await que();
      avisos.ok(dicho);
      alCambiar();
    });
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    const x = $state.snapshot(f);
    const body = {
      ...x,
      ...{ nombre: x.nombre.trim(), orden_id: x.orden_id || null, horas: x.horas ?? 0 },
      ...(dudas ? {} : { optimista: null, pesimista: null }),
    };
    void hacer(
      () =>
        t
          ? api('PUT', '/api/paradas/{id}/trabajos/{trabajo}', { params: { id: parada.id, trabajo: t.id }, body })
          : api('POST', '/api/paradas/{id}/trabajos', { params: { id: parada.id }, body }),
      'Guardado',
    );
  }
</script>

<form class="formulario panel" onsubmit={guardar}>
  <h2>{t ? t.nombre : 'Un trabajo nuevo'}</h2>
  {#if t?.orden_id}
    <p><a href={resolve('/ordenes/[id]', { id: String(t.orden_id) })}>Ver la orden {t.orden_id}</a></p>
  {/if}
  {#if t && parada.estado === 'acordada' && !t.orden_id}
    <button
      class="btn"
      type="button"
      disabled={form.ocupado}
      onclick={() =>
        void hacer(
          () =>
            api('POST', '/api/paradas/{id}/trabajos/{trabajo}/hecho', {
              params: { id: parada.id, trabajo: t.id },
              body: { hecho: !t.real_fin },
            }),
          'Apuntado',
        )}
    >
      {t.real_fin ? 'No está hecho' : 'Ya está hecho'}
    </button>
  {/if}
  <fieldset disabled={cerrada}>
    {#if parada.candidatas.length || f.orden_id}
      <label class="campo">
        Orden de trabajo
        <select bind:value={() => f.orden_id, elegirOrden}>
          <option value={0}>Ninguna</option>
          {#if t?.orden_id}<option value={t.orden_id}>{t.orden_id} · {t.nombre}</option>{/if}
          {#each parada.candidatas as o (o.id)}
            <option value={o.id}>{o.id} · {o.activo_codigo} · {o.titulo}</option>
          {/each}
        </select>
      </label>
    {/if}
    <label class="campo">Qué se hace <input required maxlength="160" bind:value={f.nombre} /></label>
    <label class="campo">
      Fase
      <select bind:value={f.fase}>
        {#each Object.entries(FASES) as [v, n] (v)}<option value={v}>{n}</option>{/each}
      </select>
    </label>
    <label class="campo">
      Horas que lleva
      <input type="number" required min="0" max="5000" step="0.25" bind:value={f.horas} />
      <small class="muted">Pon 0 si es solo un momento, como «Se devuelve la máquina».</small>
    </label>
    <label class="opcion"><input type="checkbox" bind:checked={dudas} />No está claro cuánto lleva</label>
    {#if dudas}
      <div class="fila">
        <label class="campo">
          Si va bien <input type="number" required min="0" max="5000" step="0.25" bind:value={f.optimista} />
        </label>
        <label class="campo">
          Si va mal <input type="number" required min="0" max="5000" step="0.25" bind:value={f.pesimista} />
        </label>
      </div>
    {/if}
    {#each f.antes as a (a.id)}
      <div class="fila dep">
        <select aria-label="Cómo depende" bind:value={a.tipo}>
          {#each Object.entries(RELACIONES) as [v, n] (v)}<option value={v as Relacion}>{n}</option>{/each}
        </select>
        <span>{otros.find((x) => x.id === a.id)?.nombre}</span>
        <label>
          y pasan <input type="number" min="-1000" max="1000" step="0.25" bind:value={a.desfase} /> h
        </label>
        <button class="btn sutil" type="button" onclick={() => (f.antes = f.antes.filter((x) => x.id !== a.id))}>
          Quitar
        </button>
      </div>
    {/each}
    {#if libres.length}
      <label class="campo">
        Depende de
        <select bind:value={() => 0, (id) => id && f.antes.push({ id, tipo: 'FC', desfase: 0, obligatoria: true })}>
          <option value={0}>Añadir…</option>
          {#each libres as x (x.id)}<option value={x.id}>{x.nombre}</option>{/each}
        </select>
      </label>
    {/if}
    <label class="campo">
      No antes de estas horas desde el principio
      <input type="number" min="0" max="10000" step="0.25" bind:value={f.no_antes} />
    </label>
  </fieldset>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    {#if !cerrada}<button class="btn primario" disabled={form.ocupado}>Guardar</button>{/if}
    <button class="btn" type="button" onclick={alCancelar}>Cerrar</button>
    {#if t && !cerrada}
      <button
        class="btn sutil"
        type="button"
        disabled={form.ocupado}
        onclick={() =>
          void hacer(
            () => api('DELETE', '/api/paradas/{id}/trabajos/{trabajo}', { params: { id: parada.id, trabajo: t.id } }),
            'Quitado',
          )}
      >
        Quitar de la parada
      </button>
    {/if}
  </div>
</form>

<style>
  form {
    max-width: 640px;
    margin: 16px 0;
  }
  h2 {
    margin: 0;
  }
  fieldset {
    display: grid;
    gap: 14px;
    border: 0;
    padding: 0;
    margin: 0;
    min-width: 0;
  }
  .fila {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
  }
  .dep {
    border-left: 3px solid var(--border);
    padding-left: 10px;
  }
  .dep input {
    width: 80px;
  }
  .opcion {
    display: flex;
    gap: 6px;
    align-items: center;
  }
</style>
