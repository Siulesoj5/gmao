<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import SelectorMaestro from '#lib/features/maestros/SelectorMaestro.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { TRATOS } from './alcance.ts';

  /** Qué máquinas puede atender un proveedor, y cuáles no. */
  let { proveedor }: { proveedor: number } = $props();
  let version = $state(0);
  const datos = $derived((void version, api('GET', '/api/alcance/de/{id}', { params: { id: proveedor } })));
  let abierto = $state(false);
  const activos = $derived(abierto ? api('GET', '/api/activos').catch(() => []) : Promise.resolve([]));
  let trato = $state<keyof typeof TRATOS>('preferente');
  let que = $state<'maquina' | 'clase' | 'fabricante'>('maquina');
  let activo = $state(0);
  let clase = $state(0);
  let fabricante = $state('');
  let modelo = $state('');
  let especialidad = $state('');
  let nota = $state('');
  const QUE = { maquina: 'Una máquina', clase: 'Una clase de máquinas', fabricante: 'Un fabricante' };
  const form = new EstadoForm();
  const unicos = (l: readonly string[]) => [...new Set(l.filter(Boolean))].sort((a, b) => a.localeCompare(b));

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/alcance', {
        body: {
          ...{ proveedor_id: proveedor, trato, especialidad, nota: nota.trim() },
          ...(que === 'maquina'
            ? { activo_id: activo }
            : que === 'clase'
              ? { clase_id: clase }
              : { fabricante, modelo }),
        },
      });
      avisos.ok('Guardado');
      [abierto, nota] = [false, ''];
      version++;
    });
  }
  const quitar = (id: number) =>
    form.run(async () => {
      await api('DELETE', '/api/alcance/{id}', { params: { id } });
      avisos.ok('Quitado');
      version++;
    });
</script>

{#await datos then d}
  {#if d.reglas.length || d.puede}
    <h2>Qué máquinas puede atender</h2>
    {#if d.reglas.length}
      <ul>
        {#each d.reglas as r (r.id)}
          <li>
            <span class="chapa {TRATOS[r.trato].tono}">{TRATOS[r.trato].nombre}</span>
            {r.maquina ?? (r.clase ? `Todas las de ${r.clase}` : `Todas las ${r.fabricante} ${r.modelo}`)}
            {#if r.especialidad || r.nota}
              <span class="muted">
                {[r.especialidad && `solo para ${r.especialidad}`, r.nota].filter(Boolean).join(' · ')}
              </span>
            {/if}
            {#if d.puede}
              <button class="btn sutil" type="button" disabled={form.ocupado} onclick={() => quitar(r.id)}>
                Quitar
              </button>
            {/if}
          </li>
        {/each}
      </ul>
      {#if d.maquinas.length}
        <details>
          <summary>Máquinas a las que llega: {d.maquinas.filter((m) => m.trato !== 'excluido').length}</summary>
          <ul>
            {#each d.maquinas as m (m.id)}
              <li>
                <a href={resolve('/activos/[id]', { id: String(m.id) })}>{m.codigo} · {m.nombre}</a>
                <span class="chapa {TRATOS[m.trato].tono}">{TRATOS[m.trato].nombre}</span>
              </li>
            {/each}
          </ul>
        </details>
      {/if}
    {:else}
      <p class="muted">No se ha dicho nada: se le puede encargar cualquiera.</p>
    {/if}
    {#if d.puede && !abierto}
      <button class="btn" type="button" onclick={() => (abierto = true)}>Añadir</button>
    {/if}
    {#if abierto}
      <form class="formulario" onsubmit={guardar}>
        <div class="pestanas" role="group" aria-label="Qué se dice de él">
          {#each Object.entries(TRATOS) as [v, t] (v)}
            <button type="button" aria-pressed={trato === v} onclick={() => (trato = v as typeof trato)}>
              {t.nombre}
            </button>
          {/each}
        </div>
        <label>
          Para qué
          <select bind:value={que}>
            {#each Object.entries(QUE) as [v, n] (v)}<option value={v}>{n}</option>{/each}
          </select>
        </label>
        {#await activos then lista}
          {#if que === 'maquina'}
            <label>
              Máquina
              <select required bind:value={activo}>
                <option value={0} disabled>Elige…</option>
                {#each lista as a (a.id)}<option value={a.id}>{a.codigo} · {a.nombre}</option>{/each}
              </select>
            </label>
          {:else if que === 'clase'}
            <label>
              Clase
              <select required bind:value={clase}>
                <option value={0} disabled>Elige…</option>
                {#each [...new Map(lista.filter((a) => a.clase_id).map((a) => [a.clase_id, a.clase]))] as [id, n] (id)}
                  <option value={id}>{n}</option>
                {/each}
              </select>
            </label>
          {:else}
            <label>
              Fabricante
              <select required bind:value={fabricante} onchange={() => (modelo = '')}>
                <option value="" disabled>Elige…</option>
                {#each unicos(lista.map((a) => a.fabricante)) as f (f)}<option value={f}>{f}</option>{/each}
              </select>
            </label>
            <label>
              Modelo
              <select bind:value={modelo}>
                <option value="">Todos</option>
                {#each unicos(lista.filter((a) => a.fabricante === fabricante).map((a) => a.modelo)) as m (m)}
                  <option value={m}>{m}</option>
                {/each}
              </select>
            </label>
          {/if}
        {/await}
        <label>
          Especialidad
          <SelectorMaestro lista="especialidades" vacio="Todas" bind:valor={especialidad} />
        </label>
        <label>
          {trato === 'excluido' ? 'Por qué no puede' : 'Nota'}
          <input maxlength="300" required={trato === 'excluido'} bind:value={nota} />
        </label>
        <p class="muted">Lo que se dice de una máquina manda sobre lo que se dice de su clase o de su fabricante.</p>
        {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
        <div class="fila">
          <button class="btn primario" disabled={form.ocupado}>Guardar</button>
          <button class="btn sutil" type="button" onclick={() => (abierto = false)}>Cancelar</button>
        </div>
      </form>
    {/if}
  {/if}
{/await}

<style>
  form {
    display: grid;
    gap: 12px;
    margin: 12px 0;
  }
  form label {
    display: grid;
    gap: 4px;
  }
  .pestanas {
    flex-wrap: wrap;
  }
  ul {
    padding-left: 20px;
  }
  li + li {
    margin-top: 6px;
  }
</style>
