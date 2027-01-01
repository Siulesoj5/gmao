<script lang="ts">
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Qué puede ser una ubicación, de fuera adentro. A las del programa se les añaden las propias. */
  type Clase = Respuesta<'/api/ubicaciones/clases'>[number];
  let { clases, alCambiar }: { clases: Clase[]; alCambiar: () => Promise<unknown> } = $props();
  let nombre = $state('');
  let como = $state('');
  const form = new EstadoForm();
  const codigoDe = (n: string) =>
    n
      .normalize('NFD')
      .replace(/[^a-zA-Z0-9]+/g, '')
      .toUpperCase()
      .slice(0, 20);

  const anadir = () =>
    form.run(async () => {
      const nivel = clases.find((k) => k.codigo === como)!.nivel;
      await api('POST', '/api/ubicaciones/clases', {
        body: { nombre: nombre.trim(), codigo: codigoDe(nombre), nivel },
      });
      avisos.ok('Añadida');
      [nombre, como] = ['', ''];
      await alCambiar();
    });
  const usar = (k: Clase) =>
    form.run(async () => {
      if (!k.id) return;
      await api('PUT', '/api/ubicaciones/clases/{id}', { params: { id: k.id }, body: { activo: !k.activo } });
      await alCambiar();
    });
</script>

<p class="muted">
  De fuera adentro. Un sitio no puede ir dentro de otro que sea de más adentro. Dos del mismo nivel, sí.
</p>
<ol>
  {#each clases as k (k.codigo)}
    <li class:muted={!k.activo}>
      {k.nombre}
      {#if k.id}
        <button class="btn sutil" type="button" disabled={form.ocupado} onclick={() => usar(k)}>
          {k.activo ? 'Dejar de usarla' : 'Volver a usarla'}
        </button>
      {/if}
    </li>
  {/each}
</ol>
<form
  class="fila"
  onsubmit={(e) => {
    e.preventDefault();
    void anadir();
  }}
>
  <label>Otra clase <input required maxlength="60" placeholder="Patio, muelle, azotea" bind:value={nombre} /></label>
  <label>
    Al mismo nivel que
    <select required bind:value={como}>
      <option value="" disabled>Elige</option>
      {#each clases.filter((k) => k.activo) as k (k.codigo)}<option value={k.codigo}>{k.nombre}</option>{/each}
    </select>
  </label>
  <button class="btn" disabled={form.ocupado || !como || !codigoDe(nombre)}>Añadir</button>
</form>
{#if form.error}<p class="error" role="alert">{form.error}</p>{/if}

<style>
  form {
    align-items: end;
    flex-wrap: wrap;
  }
  label {
    display: grid;
    gap: 4px;
  }
</style>
