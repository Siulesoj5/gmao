<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros, fecha, fechaLocal } from '#lib/ui/formato.ts';
  import PaginaFormulario from '#lib/ui/PaginaFormulario.svelte';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Lo que se gasta sin que haya una orden: las cuotas de los contratos, facturas sueltas y lo que devuelven. */
  let { anio, gestiona, alCambiar }: { anio: number; gestiona: boolean; alCambiar: () => void } = $props();
  const CLASES = { gasto: 'Gasto', cuota: 'Cuota de contrato', recuperacion: 'Dinero que vuelve' } as const;
  let version = $state(0);
  const lista = $derived.by(() => {
    void version;
    return api('GET', '/api/costes/cargos', { query: { anio } });
  });

  let nuevo = $state(false);
  let clase = $state<'gasto' | 'recuperacion'>('gasto');
  let partida = $state<'materiales' | 'externo'>('externo');
  let concepto = $state('');
  let importe = $state<number | null>(null);
  let dia = $state(fechaLocal());
  let activo_id = $state(0);
  let documento = $state('');
  const maquinas = $derived(nuevo ? api('GET', '/api/activos') : null);
  const form = new EstadoForm();

  let anulando = $state<number | null>(null);
  let motivo = $state('');
  const formAnular = new EstadoForm();

  function cambiado(texto: string) {
    avisos.ok(texto);
    version++;
    alCambiar();
  }

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/costes/cargos', {
        body: {
          ...{ fecha: dia, clase, partida, concepto: concepto.trim(), importe: importe ?? 0 },
          ...{ activo_id: activo_id || null, documento: documento.trim() },
        },
      });
      [nuevo, concepto, importe, documento, activo_id] = [false, '', null, '', 0];
      cambiado('Gasto apuntado');
    });
  }

  function anular(e: SubmitEvent) {
    e.preventDefault();
    void formAnular.run(async () => {
      const params = { id: anulando! };
      await api('POST', '/api/costes/cargos/{id}/anular', { params, body: { motivo: motivo.trim() } });
      [anulando, motivo] = [null, ''];
      cambiado('Gasto anulado');
    });
  }
</script>

{#if nuevo}
  <PaginaFormulario
    icono="euro"
    titulo="Apuntar un gasto"
    accion="Guardar"
    dentro
    ocupado={form.ocupado}
    error={form.error}
    onsubmit={enviar}
    alCancelar={() => (nuevo = false)}
  >
    <div class="pestanas" role="group" aria-label="Qué es">
      <button type="button" aria-pressed={clase === 'gasto'} onclick={() => (clase = 'gasto')}>Un gasto</button>
      <button type="button" aria-pressed={clase === 'recuperacion'} onclick={() => (clase = 'recuperacion')}>
        Dinero que vuelve
      </button>
    </div>
    <label class="campo">
      <span><Icono nombre="pencil" tamano={16} />Qué es</span>
      <input
        required
        maxlength="200"
        placeholder={clase === 'gasto' ? 'Alquiler de una grúa' : 'Abono de una reparación en garantía'}
        bind:value={concepto}
      />
    </label>
    <label class="campo">
      <span><Icono nombre="euro" tamano={16} />Importe (€)</span>
      <input required type="number" min="0.01" step="0.01" bind:value={importe} />
    </label>
    <label class="campo">
      <span><Icono nombre="calendar" tamano={16} />Fecha</span><CampoFecha required bind:value={dia} />
    </label>
    <label class="campo">
      <span><Icono nombre="blocks" tamano={16} />En qué</span>
      <select bind:value={partida}>
        <option value="externo">Servicios de otra empresa</option>
        <option value="materiales">Materiales</option>
      </select>
    </label>
    <label class="campo">
      <span><Icono nombre="activos" tamano={16} />Máquina</span>
      <select bind:value={activo_id}>
        <option value={0}>De todo el taller</option>
        {#await maquinas then l}
          {#each l ?? [] as a (a.id)}<option value={a.id}>{a.codigo} · {a.nombre}</option>{/each}
        {/await}
      </select>
    </label>
    <label class="campo">
      <span><Icono nombre="hash" tamano={16} />Número de la factura</span>
      <input maxlength="80" placeholder="Añadir" bind:value={documento} />
    </label>
  </PaginaFormulario>
{:else}
  <div class="arriba">
    <p class="muted">
      Lo que no sale de una orden de trabajo. Las cuotas de los contratos se apuntan solas el día en que tocan.
    </p>
    {#if gestiona}
      <button class="btn primario" type="button" onclick={() => (nuevo = true)}>
        <Icono nombre="plus" tamano={15} />Apuntar un gasto
      </button>
    {/if}
  </div>
  <Cargando promesa={lista}>
    {#snippet children(l)}
      {#if l.length}
        <div class="tabla-ancha">
          <table>
            <thead>
              <tr>
                <th>Fecha</th><th>Qué es</th><th>Máquina</th><th class="num">Importe</th>
                {#if gestiona}<th></th>{/if}
              </tr>
            </thead>
            <tbody>
              {#each l as x (x.id)}
                <tr class:anulado={x.anulado}>
                  <td>{fecha(x.fecha)}</td>
                  <td>
                    {#if x.cobertura_id}
                      <a href={resolve('/contratos/[id]', { id: String(x.cobertura_id) })}>{x.concepto}</a>
                    {:else}{x.concepto}{/if}
                    <span class="sub">
                      {[
                        x.anulado ? `Anulado: ${x.anulado_motivo}` : CLASES[x.clase],
                        x.documento && `factura ${x.documento}`,
                        x.creado_por,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </td>
                  <td>{x.activo_codigo ?? 'Todo el taller'}</td>
                  <td class="num">
                    <span class="importe">{x.clase === 'recuperacion' ? '−' : ''}{euros(x.importe)}</span>
                  </td>
                  {#if gestiona}
                    <td>
                      {#if !x.anulado}
                        <button
                          class="enlace"
                          type="button"
                          aria-label="Anular «{x.concepto}»"
                          onclick={() => ([anulando, motivo] = [x.id, ''])}
                        >
                          Anular
                        </button>
                      {/if}
                    </td>
                  {/if}
                </tr>
                {#if anulando === x.id}
                  <tr>
                    <td colspan="5">
                      <form class="motivo" onsubmit={anular}>
                        <label>Por qué se anula <input required maxlength="300" bind:value={motivo} /></label>
                        <button class="btn primario" disabled={formAnular.ocupado}>Anular el gasto</button>
                        <button class="btn" type="button" onclick={() => (anulando = null)}>Cancelar</button>
                        {#if formAnular.error}<p class="error" role="alert">{formAnular.error}</p>{/if}
                      </form>
                    </td>
                  </tr>
                {/if}
              {/each}
            </tbody>
          </table>
        </div>
      {:else}
        <p class="muted vacio">No hay ningún gasto sin orden en {anio}.</p>
      {/if}
    {/snippet}
  </Cargando>
{/if}

<style>
  .arriba {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 16px;
    margin-bottom: 12px;
  }
  .arriba p {
    margin: 0;
    flex: 1 1 260px;
  }
  .sub {
    display: block;
    color: var(--muted);
    font-size: 13px;
  }
  .anulado {
    color: var(--muted);
  }
  .anulado .importe {
    text-decoration: line-through;
  }
  .enlace {
    font: inherit;
    border: 0;
    padding: 0;
    background: none;
    color: var(--link);
    cursor: pointer;
  }
  .motivo {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .motivo label {
    flex: 1 1 240px;
  }
</style>
