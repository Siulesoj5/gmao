<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros, fecha, fechaLocal } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** La factura del proveedor de una orden terminada: la que faltaba o la que corrige lo apuntado. */
  let { orden, alCambiar }: { orden: number; alCambiar: () => void } = $props();
  const sesion = leerSesion();
  const ve = sesion.puede('costes.ver') && sesion.tieneModulo('costes');
  const datos = $derived(ve ? api('GET', '/api/costes/ordenes/{id}/facturas', { params: { id: orden } }) : null);
  let abierto = $state(false);
  let importe = $state<number | null>(null);
  let documento = $state('');
  let dia = $state(fechaLocal());
  let motivo = $state('');
  const form = new EstadoForm();

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/costes/ordenes/{id}/facturas', {
        params: { id: orden },
        body: { importe: importe ?? 0, documento: documento.trim(), fecha: dia, motivo: motivo.trim() },
      });
      avisos.ok('Factura apuntada');
      abierto = false;
      alCambiar();
    });
  }
</script>

{#if datos}
  <Cargando promesa={datos} callado>
    {#snippet children(d)}
      {#if d.externa}
        {@const falta = d.pendiente || d.importe === null}
        <section>
          <p>
            {#if falta}
              <span class="chapa aviso">Falta la factura</span>
              {d.importe === null ? 'No se sabe lo que ha cobrado' : `Se calculan ${euros(d.importe)} de`}
              {d.proveedor}.
            {:else}
              {d.proveedor} ha cobrado <strong>{euros(d.importe)}</strong>{d.facturas[0]
                ? `, factura ${d.facturas[0].documento} del ${fecha(d.facturas[0].fecha)}`
                : ''}.
            {/if}
            {#if d.puede && !abierto}
              <button
                class={falta ? 'btn' : 'btn sutil'}
                type="button"
                onclick={() => ([abierto, importe, documento, motivo] = [true, d.importe, '', ''])}
              >
                {falta ? 'Ha llegado la factura' : 'Corregir'}
              </button>
            {/if}
          </p>
          {#if abierto}
            <form onsubmit={guardar}>
              <label>
                Importe de la factura (€)
                <input required type="number" min="0" step="0.01" bind:value={importe} />
              </label>
              <label>Número de la factura <input required maxlength="80" bind:value={documento} /></label>
              <label>Fecha de la factura <CampoFecha required bind:value={dia} /></label>
              {#if !falta}
                <label class="ancho">
                  Por qué cambia lo que ya estaba apuntado
                  <input required maxlength="300" bind:value={motivo} />
                </label>
              {/if}
              {#if form.error}<p class="error ancho" role="alert">{form.error}</p>{/if}
              <div class="ancho">
                <button class="btn primario" disabled={form.ocupado}>Guardar la factura</button>
                <button class="btn sutil" type="button" onclick={() => (abierto = false)}>Cancelar</button>
              </div>
            </form>
          {/if}
          {#if d.facturas.length > 1 || d.facturas.some((f) => f.antes !== null)}
            <ul class="muted">
              {#each d.facturas as f (f.id)}
                <li>
                  {fecha(f.creado)}: factura {f.documento}, {euros(f.importe)}{f.antes === null
                    ? ''
                    : ` (antes había ${euros(f.antes)})`}{f.motivo ? `. ${f.motivo}` : ''}
                </li>
              {/each}
            </ul>
          {/if}
        </section>
      {/if}
    {/snippet}
  </Cargando>
{/if}

<style>
  section {
    margin: 12px 0;
  }
  p {
    margin: 0;
  }
  form {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
    gap: 12px;
    max-width: 680px;
    margin: 12px 0;
  }
  form label {
    display: grid;
    gap: 4px;
    min-width: 0;
  }
  form input {
    width: 100%;
    min-width: 0;
  }
  .ancho {
    grid-column: 1 / -1;
  }
  ul {
    margin: 6px 0;
    padding-left: 20px;
    font-size: 13.5px;
  }
</style>
