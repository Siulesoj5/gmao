<script lang="ts">
  import { untrack } from 'svelte';
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { hechos, PASOS } from './ocho.ts';
  import type { Ficha } from './vista.ts';

  /** Resolverla en equipo y en ocho pasos: cómo va cada uno y lo que solo se escribe aquí. */
  let { ficha: x, alCambiar }: { ficha: Ficha; alCambiar: () => void } = $props();
  const puede = $derived(x.puede_cambiar && x.estado === 'abierta');
  const params = $derived({ id: x.id });
  let editando = $state(false);
  let equipo = $state(untrack(() => x.ocho?.equipo.map((p) => ({ ...p })) ?? []));
  let prevencion = $state(untrack(() => x.ocho?.prevencion ?? ''));
  let lecciones = $state(untrack(() => x.ocho?.lecciones ?? ''));
  let otra = $state(0);
  const personas = $derived(editando ? api('GET', '/api/asignables') : null);
  const form = new EstadoForm();
  const seguir = (activo: boolean) =>
    form.run(async () => {
      await api('PUT', '/api/no-conformidades/{id}/ocho-pasos', { params, body: { activo } });
      alCambiar();
    });
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const body = {
        ...{ activo: true, prevencion: prevencion.trim(), lecciones: lecciones.trim() },
        equipo: equipo.map(({ usuario_id, papel, lidera }) => ({ usuario_id, papel: papel.trim(), lidera })),
      };
      await api('PUT', '/api/no-conformidades/{id}/ocho-pasos', { params, body });
      avisos.ok('Guardado');
      alCambiar();
    });
  }
  function anadir(l: readonly { id: number; nombre: string }[]) {
    const p = l.find((z) => z.id === otra);
    if (p) equipo.push({ usuario_id: p.id, nombre: p.nombre, papel: '', lidera: !equipo.length });
    otra = 0;
  }
</script>

{#if x.ocho}
  {@const o = x.ocho}
  <h2>En ocho pasos (8D)</h2>
  <p>
    {hechos(o)} de 8 hechos ·
    <a href={resolve('/no-conformidades/[id]/informe', { id: String(x.id) })}> Informe para imprimir </a>
  </p>
  <ol>
    {#each o.pasos as p (p.paso)}
      <li>
        <strong>{PASOS[p.paso - 1]}</strong>
        {#if p.falta}<div class="muted">Falta {p.falta}</div>{:else}<span class="chapa bien">Hecho</span>{/if}
        {#if p.paso === 1 && o.equipo.length && !editando}
          <div>
            {o.equipo
              .map((q) => `${q.nombre}${q.papel ? ` (${q.papel})` : ''}${q.lidera ? ', lleva el equipo' : ''}`)
              .join(' · ')}
          </div>
        {:else if p.paso === 4 && o.causa}<div class="texto">{o.causa}</div>
        {:else if p.paso === 7 && o.prevencion && !editando}<div class="texto">{o.prevencion}</div>
        {:else if p.paso === 8 && o.lecciones && !editando}<div class="texto">{o.lecciones}</div>
        {/if}
      </li>
    {/each}
  </ol>
  {#if editando}
    <form onsubmit={guardar}>
      <fieldset>
        <legend>El equipo</legend>
        {#each equipo as p, i (p.usuario_id)}
          <div class="persona">
            <strong>{p.nombre}</strong>
            <input
              aria-label="Qué hace {p.nombre}"
              placeholder="Qué hace en el equipo"
              maxlength="80"
              bind:value={p.papel}
            />
            <label class="lleva">
              <input
                type="radio"
                name="lidera"
                checked={p.lidera}
                onchange={() => equipo.forEach((q, j) => (q.lidera = i === j))}
              />
              Lo lleva
            </label>
            <button class="btn sutil" type="button" onclick={() => equipo.splice(i, 1)}>Quitar</button>
          </div>
        {/each}
        {#await personas then l}
          {@const libres = (l ?? []).filter((z) => !equipo.some((p) => p.usuario_id === z.id))}
          {#if libres.length && equipo.length < 15}
            <select aria-label="Añadir a alguien" bind:value={otra} onchange={() => anadir(libres)}>
              <option value={0}>Añadir a alguien</option>
              {#each libres as z (z.id)}<option value={z.id}>{z.nombre}</option>{/each}
            </select>
          {/if}
        {/await}
      </fieldset>
      <label class="largo">
        Qué se cambia para que no vuelva a pasar
        <textarea
          maxlength="2000"
          placeholder="Planes, procedimientos, formación, otras máquinas iguales"
          bind:value={prevencion}></textarea>
      </label>
      <label class="largo">
        Qué se ha aprendido
        <textarea maxlength="2000" bind:value={lecciones}></textarea>
      </label>
      <div class="fila">
        <button class="btn primario" disabled={form.ocupado}>Guardar</button>
        <button class="btn sutil" type="button" onclick={() => (editando = false)}>Cancelar</button>
      </div>
    </form>
  {:else if puede}
    <div class="fila">
      <button class="btn" type="button" onclick={() => (editando = true)}>Equipo y lo aprendido</button>
      <button class="btn sutil" type="button" disabled={form.ocupado} onclick={() => seguir(false)}>
        Dejar de llevarla así
      </button>
    </div>
  {/if}
{:else if puede}
  <p>
    <button class="btn" type="button" disabled={form.ocupado} onclick={() => seguir(true)}>
      Resolverla en equipo, en ocho pasos (8D)
    </button>
  </p>
{/if}
{#if form.error}<p class="error" role="alert">{form.error}</p>{/if}

<style>
  form {
    display: grid;
    gap: 14px;
    max-width: 760px;
  }
  .largo {
    display: grid;
    gap: 4px;
  }
  ol {
    display: grid;
    gap: 10px;
    padding-left: 24px;
  }
  .texto {
    white-space: pre-line;
  }
  fieldset {
    display: grid;
    gap: 10px;
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    padding: 0 0 6px;
  }
  .persona {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
  }
  .persona input:not([type]) {
    flex: 1 1 180px;
  }
  .lleva {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .lleva input {
    flex: none;
    width: 16px;
  }
</style>
