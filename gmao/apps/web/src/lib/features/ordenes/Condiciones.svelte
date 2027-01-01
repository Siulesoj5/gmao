<script lang="ts">
  import { api, type Respuesta } from '#lib/api/client.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Lo que quedó pendiente al dar por buena la orden: marcarlo hecho, o cambiar quién o para cuándo. */
  type Orden = Respuesta<'/api/ordenes/{id}'>;
  let { orden, planifica, alCambiar }: { orden: Orden; planifica: boolean; alCambiar: () => void } = $props();
  let abierta = $state(0);
  let cambiando = $state(false);
  let texto = $state('');
  let responsable_id = $state(0);
  let limite = $state('');
  const form = new EstadoForm();
  const hoy = fechaLocal();
  const personas = $derived(cambiando ? api('GET', '/api/turnos').then((t) => t.personas) : Promise.resolve([]));

  function abrir(x: Orden['condiciones'][number], cambiar: boolean) {
    [abierta, cambiando, texto, form.error] = [x.id, cambiar, '', ''];
    [responsable_id, limite] = [x.responsable_id ?? 0, x.limite];
  }
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    const params = { id: orden.id, condicion: abierta };
    void form.run(async () => {
      if (cambiando)
        await api('PUT', '/api/ordenes/{id}/condiciones/{condicion}', {
          params,
          body: { responsable_id, limite, motivo: texto.trim() },
        });
      else
        await api('POST', '/api/ordenes/{id}/condiciones/{condicion}/hecha', { params, body: { como: texto.trim() } });
      avisos.ok(cambiando ? 'Cambiado' : 'Apuntado como hecho');
      abierta = 0;
      alCambiar();
    });
  }
</script>

<section>
  <h2>Quedó pendiente</h2>
  <ul>
    {#each orden.condiciones as x (x.id)}
      <li>
        {x.que}
        {#if x.hecha}<span class="chapa bien">Hecho</span>
        {:else if x.limite < hoy}<span class="chapa alerta">Pasado de fecha</span>{/if}
        <div class="muted">
          {x.responsable ?? 'Nadie se encarga'}, {x.hecha
            ? `hecho el ${fecha(x.hecha)}${x.hecha_por && x.hecha_por !== x.responsable ? ` según ${x.hecha_por}` : ''}: ${x.como}`
            : `antes del ${fecha(x.limite)}`}
        </div>
        {#if abierta === x.id}
          <form class="formulario" onsubmit={guardar}>
            {#if cambiando}
              <label class="campo">
                <span>Quién se encarga</span>
                <select bind:value={responsable_id}>
                  <option value={0}>Elige…</option>
                  {#await personas then l}{#each l as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}{/await}
                </select>
              </label>
              <label class="campo"><span>Para cuándo</span><CampoFecha bind:value={limite} /></label>
            {/if}
            <label class="campo">
              <span>{cambiando ? 'Por qué se cambia' : 'Qué se ha hecho'}</span>
              <input required maxlength="500" bind:value={texto} />
            </label>
            {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
            <div class="fila">
              <button class="btn primario" disabled={form.ocupado}>{cambiando ? 'Cambiar' : 'Ya está hecho'}</button>
              <button class="btn sutil" type="button" onclick={() => (abierta = 0)}>Cancelar</button>
            </div>
          </form>
        {:else if x.puede}
          <div class="fila">
            <button class="btn" type="button" onclick={() => abrir(x, false)}>Ya está hecho</button>
            {#if planifica}
              <button class="btn sutil" type="button" onclick={() => abrir(x, true)}>Cambiar quién o cuándo</button>
            {/if}
          </div>
        {/if}
      </li>
    {/each}
  </ul>
</section>

<style>
  section {
    margin: 24px 0;
  }
  ul {
    display: grid;
    gap: 12px;
    padding-left: 18px;
  }
</style>
