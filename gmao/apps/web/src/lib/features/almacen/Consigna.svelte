<script lang="ts">
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { descargarCsv, euros, fecha, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { totalDe } from './ajeno.ts';

  /** Lo que se ha gastado de lo que está en consigna y falta por pagar a su dueño, y lo que ya se ha pagado. */
  let { gestiona }: { gestiona: boolean } = $props();
  type Datos = Respuesta<'/api/almacen/consigna'>;
  type Almacen = Datos['almacenes'][number];
  let version = $state(0);
  const datos = $derived.by(() => {
    void version;
    return api('GET', '/api/almacen/consigna');
  });
  const form = new EstadoForm();
  let pagando = $state(0);
  let precios = $state<Record<number, number | null>>({});
  let documento = $state('');
  let notas = $state('');
  const conPrecio = (al: Almacen) =>
    al.lineas.map((l) => ({ ...l, precio: pagando === al.id ? (precios[l.repuesto_id] ?? 0) : l.precio }));

  function pagar(e: SubmitEvent, al: Almacen) {
    e.preventDefault();
    const lineas = conPrecio(al).map(({ repuesto_id, cantidad, precio }) => ({ repuesto_id, cantidad, precio }));
    void form.run(async () => {
      const r = await api('POST', '/api/almacen/consigna', { body: { almacen_id: al.id, documento, notas, lineas } });
      avisos.ok(`Pagado: ${euros(r.importe)}`);
      pagando = 0;
      version++;
    });
  }
</script>

<Cargando promesa={datos} callado>
  {#snippet children(d)}
    {#if d.almacenes.length || d.hechas.length}
      <h2>Consigna por pagar</h2>
      {#each d.almacenes as al (al.id)}
        {@const lineas = conPrecio(al)}
        {#if lineas.length}
          <form onsubmit={(e) => pagar(e, al)}>
            <p>
              <b>{al.propietario}</b> <span class="muted">{al.nombre}</span>: {euros(totalDe(lineas))} gastados desde el
              {fecha(lineas.map((l) => l.desde).sort()[0] ?? '')}
            </p>
            <div class="tabla-ancha">
              <table>
                <thead>
                  <tr>
                    <th>Repuesto</th><th class="num">Gastado</th><th class="num">Precio</th><th class="num">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {#each lineas as l (l.repuesto_id)}
                    <tr>
                      <td>{l.codigo} <span class="muted">{l.descripcion}</span></td>
                      <td class="num">{numero(l.cantidad)} {l.unidad}</td>
                      <td class="num">
                        {#if pagando === al.id}
                          <input
                            type="number"
                            min="0"
                            step="any"
                            required
                            aria-label="Precio de {l.codigo}"
                            bind:value={precios[l.repuesto_id]}
                          />
                        {:else}{euros(l.precio)}{/if}
                      </td>
                      <td class="num">{euros(totalDe([l]))}</td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
            {#if pagando === al.id}
              <div class="fila">
                <input
                  aria-label="Factura o albarán"
                  placeholder="Factura o albarán"
                  required
                  maxlength="200"
                  bind:value={documento}
                />
                <input aria-label="Notas de la consigna" placeholder="Notas" maxlength="300" bind:value={notas} />
              </div>
              {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
              <div class="fila">
                <button class="btn primario" disabled={form.ocupado}>Dar por pagado</button>
                <button class="btn" type="button" onclick={() => (pagando = 0)}>Cancelar</button>
              </div>
            {:else}
              <div class="fila">
                {#if gestiona}
                  <button
                    class="btn"
                    type="button"
                    onclick={() => {
                      pagando = al.id;
                      precios = Object.fromEntries(al.lineas.map((l) => [l.repuesto_id, l.precio]));
                      documento = '';
                      notas = '';
                      form.error = '';
                    }}
                  >
                    Apuntar el pago
                  </button>
                {/if}
                <button
                  class="btn sutil"
                  type="button"
                  onclick={() =>
                    descargarCsv(
                      `consigna-${al.nombre}.csv`,
                      ['Código', 'Descripción', 'Gastado', 'Unidad', 'Precio (€)', 'Total (€)'],
                      lineas.map((l) => [l.codigo, l.descripcion, l.cantidad, l.unidad, l.precio, totalDe([l])]),
                    )}
                >
                  Hoja de cálculo
                </button>
              </div>
            {/if}
          </form>
        {:else}<p class="muted">{al.nombre}: no hay nada por pagar.</p>{/if}
      {/each}
      {#if d.hechas.length}
        <details>
          <summary>Pagado ({d.hechas.length})</summary>
          {#each d.hechas as h (h.id)}
            <p>
              {fecha(h.creado)}: {euros(h.importe)} a {h.proveedor}. {h.documento}{h.notas ? `. ${h.notas}` : ''}
              <small class="muted">
                {h.lineas
                  .map((l) => `${numero(l.cantidad)} ${l.unidad} de ${l.codigo} a ${euros(l.precio)}`)
                  .join(' · ')}
                {h.usuario ? `· ${h.usuario}` : ''}
              </small>
            </p>
          {/each}
        </details>
      {/if}
    {/if}
  {/snippet}
</Cargando>

<style>
  form {
    margin-bottom: 20px;
  }
  form .fila {
    margin-top: 10px;
    flex-wrap: wrap;
  }
  form .fila input {
    flex: 1 1 200px;
    min-width: 0;
  }
  td .muted {
    white-space: normal;
  }
  td input {
    width: 130px;
  }
  .num {
    white-space: nowrap;
  }
  small {
    display: block;
  }
  summary {
    cursor: pointer;
    padding: 6px 0;
  }
</style>
