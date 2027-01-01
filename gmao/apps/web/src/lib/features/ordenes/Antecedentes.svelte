<script lang="ts">
  import { resolve } from '$app/paths';
  import { untrack } from 'svelte';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Si esto ya había pasado en la máquina, cómo se arregló y si la reparación de entonces sigue en garantía. */
  let { orden, alCambiar }: { orden: number; alCambiar: () => void } = $props();
  type Anterior = Respuesta<'/api/ordenes/{id}/antecedentes'>['lista'][number];
  const datos = untrack(() => api('GET', '/api/ordenes/{id}/antecedentes', { params: { id: orden } }));
  let apuntando = $state(false);
  let f = $state({ hasta: '', excluye: '', repuestos: true });
  const form = new EstadoForm();

  const enComun = (x: Anterior) =>
    [x.mismo_elemento && 'la misma pieza', x.mismo_modo && 'el mismo fallo', x.mismo_sintoma && 'se notaba lo mismo']
      .filter((y) => y !== false)
      .join(', ');
  const hace = (d: number) => (d === 0 ? 'el mismo día' : d === 1 ? 'un día antes' : `${d} días antes`);

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/ordenes/{id}/garantia', { params: { id: orden }, body: f });
      avisos.ok('Garantía apuntada');
      alCambiar();
    });
  }
</script>

{#await datos then d}
  {#if d.veces}
    {@const enGarantia = d.lista.find((x) => x.garantia_id)}
    <section>
      <h2>Ya había pasado</h2>
      {#if enGarantia}
        <p>
          <strong>La reparación de la orden {enGarantia.id} sigue en garantía.</strong> Habla con {enGarantia.proveedor} antes
          de repararla.
        </p>
      {/if}
      <p>
        {d.veces === 1 ? 'Una vez' : `${d.veces} veces`} en los doce meses de antes.
        {#if d.analisis}
          <a href={resolve('/mejora/[id]', { id: String(d.analisis.id) })}>Análisis de la causa: {d.analisis.titulo}</a>
        {/if}
      </p>
      <ul>
        {#each d.lista as x (x.id)}
          <li>
            <a href={resolve('/ordenes/[id]', { id: String(x.id) })}>{x.id} · {x.titulo}</a>
            <span class="muted">
              {fecha(x.fin.slice(0, 10))}, {hace(x.dias)}{x.horas_parada
                ? `, ${numero(x.horas_parada, 1)} h parada`
                : ''}. En común: {enComun(x)}.
            </span>
            {#if x.trabajo_realizado}<div>{x.trabajo_realizado}</div>{/if}
            {#if x.proveedor}<div class="muted">La reparó {x.proveedor}.</div>{/if}
          </li>
        {/each}
      </ul>
    </section>
  {/if}
  {#if d.garantia}
    <p>
      La reparación tiene
      <a href={resolve('/contratos/[id]', { id: String(d.garantia.id) })}>
        garantía hasta el {fecha(d.garantia.hasta)}
      </a>.
    </p>
  {:else if d.puede_garantia && !apuntando}
    <p>
      <button class="btn" type="button" onclick={() => (apuntando = true)}>La reparación tiene garantía</button>
    </p>
  {/if}
  {#if apuntando}
    <form onsubmit={guardar}>
      <label>Hasta cuándo <CampoFecha required bind:value={f.hasta} /></label>
      <label class="marca"><input type="checkbox" bind:checked={f.repuestos} /> También los repuestos</label>
      <label>Qué no cubre (opcional) <input maxlength="1000" bind:value={f.excluye} /></label>
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      <div class="fila">
        <button class="btn primario" disabled={form.ocupado}>Guardar</button>
        <button class="btn sutil" type="button" onclick={() => (apuntando = false)}>Cancelar</button>
      </div>
    </form>
  {/if}
{:catch}
  <p class="muted">No se ha podido mirar si esta avería ya había pasado.</p>
{/await}

<style>
  ul {
    display: grid;
    gap: 10px;
    margin: 0;
    padding-left: 20px;
  }
  form {
    display: grid;
    gap: 12px;
    max-width: 560px;
    margin: 12px 0;
  }
  label {
    display: grid;
    gap: 4px;
  }
  .marca {
    display: flex;
    gap: 8px;
    align-items: center;
  }
</style>
