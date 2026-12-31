<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import { vaRecuento } from '#lib/features/entregas/vista.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha } from '#lib/ui/formato.ts';

  /** Contar de vez en cuando lo que tiene cada persona. */
  const lista = api('GET', '/api/entregas/recuentos');
  const personas = api('GET', '/api/entregas')
    .then((l) => l.filter((p) => p.tiene > 0))
    .catch(() => []);
  const dotaciones = api('GET', '/api/entregas/dotaciones').catch(() => []);
  let abierto = $state(false);
  let nombre = $state(`Recuento de ${new Date().getFullYear()}`);
  let clase = $state<'herramienta' | 'epi' | 'aparato' | null>(null);
  let persona_id = $state<number | null>(null);
  let dotacion_id = $state<number | null>(null);
  const form = new EstadoForm();
  function empezar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const { id } = await api('POST', '/api/entregas/recuentos', {
        body: { nombre: nombre.trim(), clase, persona_id, dotacion_id },
      });
      await goto(resolve('/entregas/recuentos/[id]', { id: String(id) }));
    });
  }
</script>

<p><a href={resolve('/entregas')}>← Herramientas y EPI</a></p>
<h1>Recuentos</h1>
<p>Cada uno dice en «Mi cuenta» cuántas cosas tiene, y aquí se ve lo que no cuadra.</p>
{#if abierto}
  <form class="formulario" onsubmit={empezar}>
    <label class="campo">Nombre <input required maxlength="100" bind:value={nombre} /></label>
    <label class="campo">
      Qué se cuenta
      <select bind:value={clase}>
        <option value={null}>Todo lo entregado</option>
        <option value="herramienta">Solo herramientas</option>
        <option value="epi">Solo equipos de protección</option>
        <option value="aparato">Solo aparatos de medida</option>
      </select>
    </label>
    <label class="campo">
      De quién
      <select bind:value={persona_id}>
        <option value={null}>De todos</option>
        {#await personas then ps}{#each ps as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}{/await}
      </select>
    </label>
    {#await dotaciones then ds}
      {#if ds.length}
        <label class="campo">
          Solo quien hace un trabajo
          <select bind:value={dotacion_id}>
            <option value={null}>Cualquiera</option>
            {#each ds as d (d.id)}<option value={d.id}>{d.nombre}</option>{/each}
          </select>
        </label>
      {/if}
    {/await}
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <div class="fila">
      <button class="btn primario" disabled={form.ocupado}>Empezar y pedírselo a cada uno</button>
      <button class="btn" type="button" onclick={() => (abierto = false)}>Cancelar</button>
    </div>
  </form>
{:else}
  <button class="btn primario" type="button" onclick={() => (abierto = true)}>Empezar un recuento</button>
{/if}
<Cargando promesa={lista}>
  {#await lista then ks}
    <div class="tabla-ancha">
      <table>
        <thead><tr><th>Recuento</th><th>Empezado</th><th>Cómo va</th></tr></thead>
        <tbody>
          {#each ks as k (k.id)}
            {@const v = vaRecuento(k)}
            <tr>
              <td>
                <a href={resolve('/entregas/recuentos/[id]', { id: String(k.id) })}>{k.nombre}</a>
                <div class="muted">{k.alcance}</div>
              </td>
              <td>{fecha(k.creado)}</td>
              <td><span class="chapa {v.tono}">{v.texto}</span></td>
            </tr>
          {:else}<tr><td colspan="3" class="muted">No se ha hecho ninguno.</td></tr>{/each}
        </tbody>
      </table>
    </div>
  {/await}
</Cargando>

<style>
  form {
    max-width: 560px;
  }
  .fila {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  .tabla-ancha {
    margin-top: 16px;
  }
</style>
