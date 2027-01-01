<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { ESTADOS_RECLAMACION, type Ficha, type Reclamacion } from './vista.ts';

  /** Lo que reclama un cliente, o se reclama a un proveedor, por una no conformidad. */
  let { ficha: x, alCambiar }: { ficha: Ficha; alCambiar: () => void } = $props();
  const hoy = fechaLocal();
  const puede = $derived(x.puede_cambiar && x.estado === 'abierta');
  let apuntando = $state(false);
  const vacia = () => ({
    ...{ de: 'cliente' as Reclamacion['de'], cliente: '', proveedor_id: x.proveedor_id ?? 0, referencia: '' },
    ...{ texto: '', fecha: hoy, limite: '' },
  });
  let f = $state(vacia());
  const proveedores = $derived(apuntando ? api('GET', '/api/proveedores') : null);
  let contestando = $state<number | null>(null);
  let r = $state({ estado: 'aceptada' as Exclude<Reclamacion['estado'], 'pendiente'>, respuesta: '', contestada: hoy });
  const form = new EstadoForm();

  const apuntar = (e: SubmitEvent) => {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/no-conformidades/{id}/reclamaciones', {
        params: { id: x.id },
        body: { ...f, proveedor_id: f.de === 'proveedor' ? f.proveedor_id : null, limite: f.limite || null },
      });
      avisos.ok('Reclamación apuntada');
      apuntando = false;
      alCambiar();
    });
  };
  const contestar = (e: SubmitEvent, id: number) => {
    e.preventDefault();
    void form.run(async () => {
      await api('PUT', '/api/no-conformidades/{id}/reclamaciones/{reclamacion}', {
        params: { id: x.id, reclamacion: id },
        body: r,
      });
      avisos.ok('Guardado');
      contestando = null;
      alCambiar();
    });
  };
  const tarde = (z: Reclamacion) => z.estado === 'pendiente' && z.limite !== null && z.limite < hoy;
</script>

<h2>Reclamaciones</h2>
{#if x.reclamaciones.length}
  <ul class="lista">
    {#each x.reclamaciones as z (z.id)}
      <li>
        <div class="linea">
          <strong>
            {#if z.proveedor_id}
              Al proveedor
              <a href={resolve('/proveedores/[id]', { id: String(z.proveedor_id) })}>{z.quien}</a>
            {:else}Del cliente {z.quien}{/if}
          </strong>
          <span class="chapa {ESTADOS_RECLAMACION[z.estado].tono}">{ESTADOS_RECLAMACION[z.estado].nombre}</span>
        </div>
        <div>{z.texto}</div>
        <div class="muted">
          {fecha(z.fecha)}{z.referencia ? `, referencia ${z.referencia}` : ''}{z.creado_por
            ? `. Apuntada por ${z.creado_por}`
            : ''}
        </div>
        {#if z.contestada}<div>{z.respuesta} <span class="muted">{fecha(z.contestada)}</span></div>
        {:else if z.limite}
          <div class:error={tarde(z)}>
            {z.de === 'cliente' ? 'Hay que contestar' : 'Tiene que contestar'} antes del {fecha(z.limite)}
          </div>
        {/if}
        {#if contestando === z.id}
          <form onsubmit={(e) => contestar(e, z.id)}>
            <label>
              Cómo ha quedado
              <select bind:value={r.estado}>
                <option value="aceptada">Se acepta</option>
                <option value="parcial">Se acepta en parte</option>
                <option value="rechazada">No se acepta</option>
                <option value="retirada">La retira quien reclamaba</option>
              </select>
            </label>
            <label>Qué se ha contestado <input required maxlength="1000" bind:value={r.respuesta} /></label>
            <label>Cuándo <CampoFecha required min={z.fecha} max={hoy} bind:value={r.contestada} /></label>
            <div class="fila">
              <button class="btn primario" disabled={form.ocupado}>Guardar</button>
              <button class="btn sutil" type="button" onclick={() => (contestando = null)}>Cancelar</button>
            </div>
          </form>
        {:else if puede && z.estado === 'pendiente'}
          <div class="fila">
            <button
              class="btn"
              type="button"
              onclick={() => ([contestando, r] = [z.id, { estado: 'aceptada', respuesta: '', contestada: hoy }])}
            >
              Apuntar la respuesta
            </button>
          </div>
        {/if}
      </li>
    {/each}
  </ul>
{:else}<p class="muted">Ninguna.</p>{/if}

{#if apuntando}
  <form onsubmit={apuntar}>
    <label>
      Quién reclama
      <select bind:value={f.de}>
        <option value="cliente">Un cliente a nosotros</option>
        <option value="proveedor">Nosotros a un proveedor</option>
      </select>
    </label>
    {#if f.de === 'cliente'}
      <label>Cliente <input required maxlength="160" bind:value={f.cliente} /></label>
    {:else}
      <label>
        Proveedor
        <select required bind:value={f.proveedor_id}>
          <option value={0} disabled>Elige</option>
          {#await proveedores then l}{#each l ?? [] as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}{/await}
        </select>
      </label>
      {#if x.orden_id}
        <p class="muted">
          Si es por la garantía o el contrato de la máquina, reclámalo en la
          <a href={resolve('/ordenes/[id]', { id: String(x.orden_id) })}>orden {x.orden_id}</a>: así no queda dos veces.
        </p>
      {/if}
    {/if}
    <label>Qué se reclama <textarea required rows="3" maxlength="1000" bind:value={f.texto}></textarea></label>
    <label>Su referencia (opcional) <input maxlength="80" bind:value={f.referencia} /></label>
    <label>Fecha <CampoFecha required max={hoy} bind:value={f.fecha} /></label>
    <label>Contestar antes del (opcional) <CampoFecha min={f.fecha} bind:value={f.limite} /></label>
    <div class="fila">
      <button class="btn primario" disabled={form.ocupado || (f.de === 'proveedor' && !f.proveedor_id)}>Guardar</button>
      <button class="btn sutil" type="button" onclick={() => (apuntando = false)}>Cancelar</button>
    </div>
  </form>
{:else if puede}
  <button class="btn" type="button" onclick={() => ([apuntando, f] = [true, vacia()])}>Apuntar una reclamación</button>
{/if}
{#if form.error}<p class="error" role="alert">{form.error}</p>{/if}

<style>
  .lista {
    display: grid;
    gap: 8px;
    max-width: 760px;
    margin: 0 0 12px;
    padding: 0;
    list-style: none;
  }
  .lista li {
    padding: 10px 14px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--hoja);
  }
  .linea {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .lista .fila {
    margin-top: 8px;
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
</style>
