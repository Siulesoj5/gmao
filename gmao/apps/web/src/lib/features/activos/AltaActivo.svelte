<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { CRITICIDADES } from './etiquetas.ts';

  /** Alta de una máquina. La clase de equipo decide qué elementos se ofrecen al clasificar sus averías. */
  let { alCrear }: { alCrear: (id: number) => void } = $props();
  let codigo = $state('');
  let nombre = $state('');
  let clase_id = $state(0);
  let fabricante = $state('');
  let modelo = $state('');
  let anio = $state<number | null>(null);
  let ubicacion = $state('');
  let criticidad = $state<'A' | 'B' | 'C'>('B');
  const form = new EstadoForm();
  const taxonomia = api('GET', '/api/taxonomia');

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const { id } = await api('POST', '/api/activos', {
        body: {
          codigo: codigo.trim(),
          nombre: nombre.trim(),
          ...(clase_id ? { clase_id } : {}),
          fabricante,
          modelo,
          ...(anio ? { anio } : {}),
          ubicacion,
          criticidad,
        },
      });
      avisos.ok('Máquina dada de alta');
      alCrear(id);
    });
  }
</script>

<form class="panel alta" onsubmit={enviar}>
  <h2>Nueva máquina</h2>
  <div class="rejilla">
    <label class="campo">
      <span>Código (el de la etiqueta)</span><input required maxlength="40" bind:value={codigo} />
    </label>
    <label class="campo"><span>Nombre</span><input required maxlength="120" bind:value={nombre} /></label>
    <label class="campo">
      <span>Clase de equipo</span>
      <select bind:value={clase_id}>
        <option value={0}>Sin clase</option>
        {#await taxonomia then t}
          {#each t.clases as c (c.id)}<option value={c.id}>{c.nombre}</option>{/each}
        {/await}
      </select>
    </label>
    <label class="campo">
      <span>Criticidad</span>
      <select bind:value={criticidad}>
        {#each Object.entries(CRITICIDADES) as [v, n] (v)}<option value={v}>{n}</option>{/each}
      </select>
    </label>
    <label class="campo"><span>Fabricante</span><input bind:value={fabricante} /></label>
    <label class="campo"><span>Modelo</span><input bind:value={modelo} /></label>
    <label class="campo"><span>Año</span><input type="number" min="1900" max="2100" bind:value={anio} /></label>
    <label class="campo"><span>Ubicación</span><input bind:value={ubicacion} /></label>
  </div>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div><button class="btn primario" disabled={form.ocupado}>Dar de alta</button></div>
</form>

<style>
  .alta {
    display: grid;
    gap: 12px;
    margin-bottom: 16px;
  }
  h2 {
    margin: 0;
  }
</style>
