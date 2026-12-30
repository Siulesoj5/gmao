<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, mensajeDeError } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import type { Control, Lotes } from './lotes.ts';

  /** Los lotes o números de serie de un repuesto: dónde están, en qué máquinas han acabado y cuáles no se pueden usar. */
  let { id, unidad, gestiona, alCambiar }: { id: number; unidad: string; gestiona: boolean; alCambiar: () => void } =
    $props();
  const datos = $derived(api('GET', '/api/almacen/repuestos/{id}/lotes', { params: { id } }));
  let todos = $state(false);
  let editando = $state(0);
  let caduca = $state<string | null>('');
  let certificado = $state('');
  let retirado = $state('');
  const form = new EstadoForm();

  async function llevar(control: Control) {
    try {
      await api('PUT', '/api/almacen/repuestos/{id}/control', { params: { id }, body: { control } });
      avisos.ok('Guardado');
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
    alCambiar();
  }

  function abrir(l: Lotes['lotes'][number]) {
    [editando, caduca, certificado, retirado] = [l.id, l.caduca, l.certificado, l.retirado];
  }

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('PUT', '/api/almacen/lotes/{id}', {
        params: { id: editando },
        body: { caduca: caduca || null, certificado: certificado.trim(), retirado: retirado.trim() },
      });
      avisos.ok('Guardado');
      editando = 0;
      alCambiar();
    });
  }
</script>

{#await datos then d}
  {#if d.control !== 'no' || gestiona}
    {@const vistos = todos ? d.lotes : d.lotes.filter((l) => l.hay > 0)}
    <h2 class="doc-seccion">
      <Icono nombre="hash" tamano={17} />{d.control === 'serie' ? 'Números de serie' : 'Lotes'}
    </h2>
    {#if gestiona && !d.lotes.length}
      <label class="como">
        Cómo se lleva
        <select value={d.control} onchange={(e) => llevar(e.currentTarget.value as Control)}>
          <option value="no">Solo por cantidad</option>
          <option value="lote">Por lotes</option>
          <option value="serie">Con número de serie</option>
        </select>
      </label>
    {/if}
    {#if d.control !== 'no'}
      {#each d.sueltas as s (s.almacen_id)}
        <p class="muted">En {s.almacen} hay {numero(s.cantidad)} {unidad} sin apuntar de cuál son.</p>
      {/each}
      <ul>
        {#each vistos as l (l.id)}
          <li>
            <div class="cabeza">
              <div>
                <strong>{l.codigo}</strong>
                {#if l.no_usar}<span class="chapa alerta">No usar, {l.no_usar}</span>{/if}
                <div class="muted">
                  {l.por_almacen.map((a) => `${numero(a.cantidad)} ${unidad} en ${a.almacen}`).join(' · ') ||
                    'No queda en el almacén'}{l.caduca ? ` · caduca el ${fecha(l.caduca)}` : ''}{l.certificado
                    ? ` · certificado ${l.certificado}`
                    : ''}
                </div>
                {#if l.ordenes.length}
                  <div>
                    Usado en {#each l.ordenes as o, i (o.orden_id)}{i ? ', ' : ''}{o.maquina}
                      (<a href={resolve('/ordenes/[id]', { id: String(o.orden_id) })}>orden {o.orden_id}</a>){/each}
                  </div>
                {/if}
              </div>
              {#if gestiona && editando !== l.id}
                <button class="btn sutil" type="button" aria-label="Cambiar {l.codigo}" onclick={() => abrir(l)}>
                  Cambiar
                </button>
              {/if}
            </div>
            {#if editando === l.id}
              <form onsubmit={guardar}>
                <label>Caduca <CampoFecha bind:value={caduca} /></label>
                <label>Certificado <input maxlength="120" bind:value={certificado} /></label>
                <label>
                  Por qué no se puede usar
                  <input maxlength="300" placeholder="Vacío, se puede usar" bind:value={retirado} />
                </label>
                {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
                <div class="fila">
                  <button class="btn primario" disabled={form.ocupado}>Guardar</button>
                  <button class="btn sutil" type="button" onclick={() => (editando = 0)}>Cancelar</button>
                </div>
              </form>
            {/if}
          </li>
        {/each}
      </ul>
      {#if vistos.length < d.lotes.length}
        <button class="btn sutil" type="button" onclick={() => (todos = true)}>
          Ver también los {d.lotes.length - vistos.length} que ya no quedan
        </button>
      {/if}
    {/if}
  {/if}
{/await}

<style>
  .como {
    display: grid;
    gap: 4px;
    max-width: 280px;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 0;
  }
  li {
    padding: 10px 0;
    border-bottom: 1px solid var(--border);
  }
  .cabeza {
    display: flex;
    justify-content: space-between;
    align-items: start;
    gap: 12px;
  }
  form {
    display: grid;
    gap: 10px;
    max-width: 420px;
    padding: 10px 0;
  }
  form label {
    display: grid;
    gap: 4px;
  }
</style>
