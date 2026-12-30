<script lang="ts">
  import { untrack } from 'svelte';
  import { api } from '#lib/api/client.ts';
  import type { Esquema } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros } from '#lib/ui/formato.ts';
  import PaginaFormulario from '#lib/ui/PaginaFormulario.svelte';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { cantidadDe } from '#lib/ui/valores-campo.ts';
  import SelectorRepuesto from './SelectorRepuesto.svelte';
  import type { Solicitud } from './solicitudes.ts';

  /** Pedir que se compre algo, o corregir lo que ya se pidió. Lo que no está en el catálogo se escribe. */
  let {
    solicitud = null,
    repuestos,
    repuesto = 0,
    orden = null,
    alGuardar,
    alCancelar,
  }: {
    solicitud?: Solicitud | null;
    repuestos: Esquema<'Repuesto'>[];
    /** El repuesto con el que se abre. */
    repuesto?: number;
    /** La orden de trabajo para la que hace falta. */
    orden?: number | null;
    alGuardar: (id: number) => void;
    alCancelar: () => void;
  } = $props();
  interface Linea {
    repuesto_id: number;
    descripcion: string;
    cantidad: number | null;
    precio: number | null;
  }
  const s = untrack(() => solicitud);
  const vacia = (id = 0): Linea => ({ repuesto_id: id, descripcion: '', cantidad: null, precio: null });
  let motivo = $state(s?.motivo ?? '');
  let para_cuando = $state(s?.para_cuando ?? '');
  const orden_id = untrack(() => s?.orden_id ?? orden);
  let lineas = $state<Linea[]>(
    s?.lineas.map((l) => ({
      ...{ repuesto_id: l.repuesto_id ?? 0, descripcion: l.repuesto_id ? '' : l.descripcion },
      ...{ cantidad: l.cantidad, precio: l.precio },
    })) ?? [vacia(untrack(() => repuesto))],
  );
  let catalogo = $state.raw(untrack(() => repuestos));
  const de = (id: number) => catalogo.find((r) => r.id === id);
  const total = $derived(
    lineas.reduce((n, l) => n + (l.cantidad ?? 0) * (l.precio ?? de(l.repuesto_id)?.precio ?? 0), 0),
  );
  const form = new EstadoForm();

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const body = {
        ...{ motivo: motivo.trim(), para_cuando: para_cuando || null, orden_id },
        lineas: lineas.map((l) => ({
          ...(l.repuesto_id ? { repuesto_id: l.repuesto_id } : { descripcion: l.descripcion.trim() }),
          ...{ cantidad: l.cantidad ?? 0, precio: l.precio },
        })),
      };
      const id = s
        ? (await api('PUT', '/api/almacen/solicitudes/{id}', { params: { id: s.id }, body }), s.id)
        : (await api('POST', '/api/almacen/solicitudes', { body })).id;
      avisos.ok('Solicitud enviada. Te avisaremos cuando se decida');
      alGuardar(id);
    });
  }
</script>

<PaginaFormulario
  icono="shopping-cart"
  seccion="Solicitudes de compra"
  titulo={s ? 'Corregir la solicitud' : 'Pedir que se compre algo'}
  accion="Enviar la solicitud"
  ocupado={form.ocupado}
  error={form.error}
  onsubmit={enviar}
  {alCancelar}
>
  <h2 class="doc-seccion"><Icono nombre="package" tamano={17} />Qué hace falta</h2>
  <ul class="lineas">
    {#each lineas as l, i (i)}
      <li>
        <div class="que">
          <SelectorRepuesto
            bind:valor={l.repuesto_id}
            bind:lista={catalogo}
            quitar={lineas.map((x) => x.repuesto_id)}
            vacio="No está en el catálogo"
          />
          {#if !l.repuesto_id}
            <input
              required
              maxlength="200"
              placeholder="Escribe qué es, con la marca y la referencia si las sabes"
              aria-label="Qué es"
              bind:value={l.descripcion}
            />
          {/if}
        </div>
        <label>
          <span class="muted">Cuánto{de(l.repuesto_id) ? ` (${de(l.repuesto_id)?.unidad})` : ''}</span>
          <input
            required
            type="number"
            {...cantidadDe(de(l.repuesto_id)?.unidad)}
            max="1000000"
            bind:value={l.cantidad}
          />
        </label>
        <label>
          <span class="muted">Precio de cada uno (€)</span>
          <input
            required={!de(l.repuesto_id)?.precio}
            type="number"
            min="0"
            max="1000000"
            step="0.01"
            placeholder={de(l.repuesto_id)?.precio ? String(de(l.repuesto_id)?.precio) : 'Más o menos'}
            bind:value={l.precio}
          />
        </label>
        {#if lineas.length > 1}
          <button class="btn sutil" type="button" onclick={() => (lineas = lineas.filter((_, j) => j !== i))}>
            Quitar
          </button>
        {/if}
      </li>
    {/each}
  </ul>
  <div class="fila">
    <button class="btn" type="button" onclick={() => (lineas = [...lineas, vacia()])}>Añadir otra cosa</button>
    <span class="muted">En total, unos {euros(total)}</span>
  </div>
  {#snippet lado()}
    <h2 class="doc-seccion"><Icono nombre="file-text" tamano={17} />Para qué</h2>
    <textarea
      required
      maxlength="500"
      rows="3"
      aria-label="Para qué hace falta"
      placeholder="Por ejemplo: «El de la prensa pierde aceite y no queda ninguno»"
      bind:value={motivo}></textarea>
    <div class="hoja-campos">
      <label class="campo">
        <span><Icono nombre="calendar" tamano={16} />Para cuándo</span><CampoFecha bind:value={para_cuando} />
      </label>
      {#if orden_id}<p class="muted">Es para la orden de trabajo {orden_id}.</p>{/if}
    </div>
  {/snippet}
</PaginaFormulario>

<style>
  .lineas {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .lineas li {
    display: grid;
    grid-template-columns: 130px 180px 1fr;
    gap: 8px 14px;
    align-items: end;
    justify-items: start;
    padding: 12px 0;
    border-bottom: 1px solid var(--border);
  }
  .que {
    display: grid;
    grid-column: 1 / -1;
    gap: 8px;
    width: 100%;
  }
  .que :global(select),
  input {
    width: 100%;
  }
  label {
    display: grid;
    gap: 4px;
  }
  .fila {
    margin-top: 12px;
  }
  @media (max-width: 720px) {
    .lineas li {
      grid-template-columns: 1fr 1fr;
    }
  }
</style>
