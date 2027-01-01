<script lang="ts">
  import { untrack } from 'svelte';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { comoSeVende } from './compra.ts';
  import PreciosAnteriores from './PreciosAnteriores.svelte';
  import { euros, fecha, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * «Dónde se compra»: los proveedores a los que se le puede comprar el repuesto, de qué marca, con sus referencias,
   * su precio, su plazo y el lote en que lo venden. Uno es el habitual: el que se propone en la lista de compra. Quien
   * gestiona el almacén cambia la lista entera de una vez.
   */
  let {
    repuestoId,
    unidad,
    puedeCambiar,
    alCambiar,
  }: { repuestoId: number; unidad: string; puedeCambiar: boolean; alCambiar?: () => void } = $props();

  type Opcion = Respuesta<'/api/almacen/repuestos/{id}/proveedores'>[number];
  type Fila = {
    proveedor_id: number;
    marca: string;
    referencia_fabricante: string;
    referencia_proveedor: string;
    precio: number | null;
    plazo_dias: number | null;
    lote: number;
    envase: string;
    habitual: boolean;
  };

  let version = $state(0);
  const opciones = $derived.by(() => {
    void version;
    return api('GET', '/api/almacen/repuestos/{id}/proveedores', { params: { id: repuestoId } });
  });
  const proveedores = untrack(() => puedeCambiar)
    ? api('GET', '/api/proveedores').then((l) => l.filter((p) => p.activo))
    : Promise.resolve([]);

  let editando = $state(false);
  let filas = $state<Fila[]>([]);
  let precios_desde = $state('');
  let precios_origen = $state('');
  let verAnteriores = $state(false);
  const form = new EstadoForm();

  function empezar(lista: readonly Opcion[]) {
    filas = lista.map((o) => ({
      proveedor_id: o.proveedor_id,
      marca: o.marca,
      referencia_fabricante: o.referencia_fabricante,
      referencia_proveedor: o.referencia_proveedor,
      precio: o.precio,
      plazo_dias: o.plazo_propio,
      lote: o.lote,
      envase: o.envase,
      habitual: o.habitual,
    }));
    if (!filas.length) anadir();
    precios_desde = '';
    precios_origen = '';
    editando = true;
  }
  function anadir() {
    filas.push({
      proveedor_id: 0,
      marca: '',
      referencia_fabricante: '',
      referencia_proveedor: '',
      precio: null,
      plazo_dias: null,
      lote: 1,
      envase: '',
      habitual: !filas.length,
    });
  }
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const validas = filas.filter((f) => f.proveedor_id);
      await api('PUT', '/api/almacen/repuestos/{id}/proveedores', {
        params: { id: repuestoId },
        body: {
          ...(precios_desde ? { precios_desde } : {}),
          precios_origen,
          proveedores: validas.map((f) => ({
            ...f,
            precio: f.precio === null || Number.isNaN(f.precio) ? null : f.precio,
            plazo_dias: f.plazo_dias === null || Number.isNaN(f.plazo_dias) ? null : f.plazo_dias,
            lote: f.lote > 0 ? f.lote : 1,
          })),
        },
      });
      avisos.ok('Proveedores guardados');
      editando = false;
      version++;
      alCambiar?.();
    });
  }
</script>

<section aria-labelledby="donde-se-compra">
  {#await opciones then lista}
    <h2 class="doc-seccion" id="donde-se-compra">
      <Icono nombre="truck" tamano={17} />Dónde se compra <span class="n">{lista.length}</span>
      {#if puedeCambiar && !editando}
        <button class="btn sutil peq" type="button" onclick={() => empezar(lista)}>Cambiar</button>
      {/if}
    </h2>
    {#if editando}
      <form onsubmit={guardar}>
        <div class="tabla-ancha">
          <table class="edicion fija">
            <thead>
              <tr>
                <th>Proveedor</th><th>Marca</th><th>Ref. del fabricante</th><th>Ref. del proveedor</th>
                <th class="num">Precio (€)</th><th class="num">Plazo (días)</th><th>Lo vende en</th><th class="num">
                  Lote
                </th>
                <th>Habitual</th><th></th>
              </tr>
            </thead>
            <tbody>
              {#each filas as f, i (i)}
                <tr>
                  <td>
                    <select aria-label="Proveedor de la línea {i + 1}" bind:value={f.proveedor_id} required>
                      <option value={0}>Elige…</option>
                      {#await proveedores then ps}
                        {#each ps as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
                      {/await}
                    </select>
                  </td>
                  <td><input aria-label="Marca de la línea {i + 1}" bind:value={f.marca} maxlength="120" /></td>
                  <td>
                    <input
                      aria-label="Referencia del fabricante de la línea {i + 1}"
                      bind:value={f.referencia_fabricante}
                      maxlength="80"
                    />
                  </td>
                  <td>
                    <input
                      aria-label="Referencia del proveedor de la línea {i + 1}"
                      bind:value={f.referencia_proveedor}
                      maxlength="80"
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      aria-label="Precio de la línea {i + 1}"
                      placeholder="—"
                      bind:value={f.precio}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      aria-label="Plazo de la línea {i + 1}, en días"
                      placeholder="el suyo"
                      bind:value={f.plazo_dias}
                    />
                  </td>
                  <td>
                    <input
                      aria-label="En qué lo vende la línea {i + 1}"
                      placeholder="suelto"
                      list="envases"
                      maxlength="30"
                      bind:value={f.envase}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      min="0.001"
                      step="any"
                      aria-label="Lote de la línea {i + 1}"
                      bind:value={f.lote}
                    />
                  </td>
                  <td class="centro">
                    <input
                      type="checkbox"
                      aria-label="Proveedor habitual (línea {i + 1})"
                      checked={f.habitual}
                      onchange={() => filas.forEach((g, j) => (g.habitual = j === i))}
                    />
                  </td>
                  <td>
                    <button
                      class="btn sutil peq"
                      type="button"
                      aria-label="Quitar la línea {i + 1}"
                      onclick={() => filas.splice(i, 1)}
                    >
                      Quitar
                    </button>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        <datalist id="envases">
          {#each ['caja', 'paquete', 'rollo', 'bidón', 'garrafa', 'bolsa', 'juego'] as x (x)}<option value={x}
            ></option>{/each}
        </datalist>
        <p class="muted nota">
          El precio es de una unidad, no de la caja. Sin precio se usa el precio medio del repuesto; sin plazo, el
          pactado con el proveedor. El lote es la cantidad en que lo venden: al pedir se redondea hacia arriba.
        </p>
        <div class="origen">
          <label>
            <span>Si cambia algún precio, desde cuándo vale</span>
            <CampoFecha bind:value={precios_desde} aria-label="Desde cuándo valen los precios" />
          </label>
          <label>
            <span>De dónde sale</span>
            <input maxlength="120" placeholder="La tarifa del año, una oferta…" bind:value={precios_origen} />
          </label>
        </div>
        {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
        <div class="fila">
          <button class="btn" type="button" onclick={anadir}>
            <Icono nombre="plus" tamano={15} />Añadir proveedor
          </button>
          <span class="espacio"></span>
          <button class="btn primario" disabled={form.ocupado}>Guardar</button>
          <button class="btn sutil" type="button" onclick={() => (editando = false)}>Cancelar</button>
        </div>
      </form>
    {:else if lista.length}
      <div class="tabla-ancha">
        <table class="lineas fija">
          <thead>
            <tr>
              <th>Proveedor</th><th>Marca y referencia</th><th class="num">Precio</th>
              <th class="num">Plazo</th><th class="num">Lote</th><th class="num">Última compra</th>
            </tr>
          </thead>
          <tbody>
            {#each lista as o (o.id)}
              <tr>
                <td>
                  <b>{o.proveedor}</b>
                  {#if o.habitual}<span class="chapa sin-punto">Habitual</span>{/if}
                  {#if o.referencia_proveedor}<br /><span class="muted">
                      Su referencia {o.referencia_proveedor}
                    </span>{/if}
                </td>
                <td class="ref">{[o.marca, o.referencia_fabricante].filter(Boolean).join(' · ') || '—'}</td>
                <td class="num">{o.precio === null ? '—' : euros(o.precio)}</td>
                <td class="num">{o.plazo_dias === null ? '—' : `${o.plazo_dias} d`}</td>
                <td class="num">
                  {comoSeVende(o.envase, o.lote) ??
                    (o.lote === 1 ? '1' : `${numero(o.lote)} ${unidad}`)}{#if o.envase && o.precio}<br /><small
                      class="muted"
                    >
                      {euros(o.precio * o.lote)} cada {o.envase}
                    </small>{/if}
                </td>
                <td class="num muted">
                  {#if o.ultimo_precio === null}—{:else}{euros(o.ultimo_precio)}<br /><small>
                      {fecha(o.ultima_compra)}
                    </small>{/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else}
      <p class="muted">No tiene ningún proveedor apuntado.</p>
    {/if}
    {#if !editando}
      <button
        class="btn sutil peq anteriores"
        type="button"
        aria-expanded={verAnteriores}
        onclick={() => (verAnteriores = !verAnteriores)}
      >
        {verAnteriores ? 'Ocultar los precios anteriores' : 'Ver los precios anteriores'}
      </button>
      {#if verAnteriores}{#key version}<PreciosAnteriores {repuestoId} {unidad} />{/key}{/if}
    {/if}
  {/await}
</section>

<style>
  .anteriores {
    margin: 8px 0;
  }
  .origen {
    align-items: end;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 12px;
    margin-bottom: 12px;
  }
  .origen label {
    display: grid;
    gap: 4px;
  }
  .edicion td {
    padding: 4px 6px;
    vertical-align: middle;
  }
  .edicion input:not([type='checkbox']),
  .edicion select {
    width: 100%;
    min-width: 90px;
  }
  .edicion input[type='number'] {
    min-width: 112px;
  }
  .centro {
    text-align: center;
  }
  .espacio {
    flex: 1;
  }
  .chapa {
    margin-left: 6px;
  }
  /* El nombre del proveedor sí puede partirse: así la tabla cabe sin desplazarse de lado. */
  .lineas td:first-child {
    white-space: normal;
  }
  /* Las referencias no se parten por el guion. */
  .ref,
  .lineas .num {
    white-space: nowrap;
  }
</style>
