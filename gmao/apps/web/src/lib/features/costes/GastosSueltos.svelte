<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import Interruptor from '#lib/ui/Interruptor.svelte';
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
  let estimado = $state(false);
  let inversion = $state(false);
  /** Lo que vuelve es de este gasto: la máquina y la partida salen de él. */
  let de = $state<{ id: number; concepto: string; queda: number } | null>(null);
  const maquinas = $derived(nuevo ? api('GET', '/api/activos') : null);
  const form = new EstadoForm();

  let anulando = $state<number | null>(null);
  let motivo = $state('');
  let facturando = $state<number | null>(null);
  let real = $state<number | null>(null);
  let factura = $state('');
  const formFactura = new EstadoForm();
  const formAnular = new EstadoForm();

  function cambiado(texto: string) {
    avisos.ok(texto);
    version++;
    alCambiar();
  }

  function limpiar() {
    [nuevo, concepto, importe, documento, activo_id, estimado, de] = [false, '', null, '', 0, false, null];
    clase = 'gasto';
    inversion = false;
  }

  function vuelve(x: { id: number; concepto: string; importe: number; devuelto: number }) {
    de = { id: x.id, concepto: x.concepto, queda: Math.round((x.importe - x.devuelto) * 100) / 100 };
    [nuevo, clase, concepto, importe] = [true, 'recuperacion', `Abono de ${x.concepto}`.slice(0, 200), de.queda];
  }

  function confirmar(e: SubmitEvent) {
    e.preventDefault();
    void formFactura.run(async () => {
      await api('POST', '/api/costes/cargos/{id}/factura', {
        params: { id: facturando! },
        body: { importe: real ?? 0, documento: factura.trim() },
      });
      facturando = null;
      cambiado('Factura apuntada');
    });
  }

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/costes/cargos', {
        body: {
          ...{ fecha: dia, clase, partida, concepto: concepto.trim(), importe: importe ?? 0 },
          ...{ activo_id: activo_id || null, documento: documento.trim() },
          ...{
            estimado: estimado && clase === 'gasto',
            inversion: inversion && clase === 'gasto',
            de_cargo_id: clase === 'recuperacion' ? (de?.id ?? null) : null,
          },
        },
      });
      limpiar();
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
    alCancelar={limpiar}
  >
    {#if de}
      <p class="muted">Vuelve de «{de.concepto}». Como mucho, {euros(de.queda)}.</p>
    {:else}
      <div class="pestanas" role="group" aria-label="Qué es">
        <button type="button" aria-pressed={clase === 'gasto'} onclick={() => (clase = 'gasto')}>Un gasto</button>
        <button type="button" aria-pressed={clase === 'recuperacion'} onclick={() => (clase = 'recuperacion')}>
          Dinero que vuelve
        </button>
      </div>
    {/if}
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
      <span>
        <Icono nombre="euro" tamano={16} />{estimado && clase === 'gasto'
          ? 'Lo que calculas que será (€)'
          : 'Importe (€)'}
      </span>
      <input required type="number" min="0.01" max={de?.queda} step="0.01" bind:value={importe} />
    </label>
    {#if clase === 'gasto'}
      <Interruptor texto="La factura todavía no ha llegado" bind:marcado={estimado} />
      <Interruptor texto="Es una inversión, no un gasto del año" bind:marcado={inversion} />
    {/if}
    <label class="campo">
      <span><Icono nombre="calendar" tamano={16} />Fecha</span><CampoFecha required bind:value={dia} />
    </label>
    {#if !de}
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
    {/if}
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
                        x.de_cargo && `de «${x.de_cargo}»`,
                        x.no_conformidad && `por la no conformidad ${x.no_conformidad}`,
                        x.inversion && 'inversión',
                        x.documento && `factura ${x.documento}`,
                        x.importe_estimado !== null && `se habían calculado ${euros(x.importe_estimado)}`,
                        x.devuelto > 0 && `han vuelto ${euros(x.devuelto)}`,
                        x.creado_por,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </td>
                  <td>{x.activo_codigo ?? 'Todo el taller'}</td>
                  <td class="num">
                    <span class="importe">{x.clase === 'recuperacion' ? '−' : ''}{euros(x.importe)}</span>
                    {#if x.estimado && !x.anulado}<span class="chapa aviso sin-punto">Estimado</span>{/if}
                  </td>
                  {#if gestiona}
                    <td>
                      {#if !x.anulado}
                        {#if x.estimado}
                          <button
                            class="enlace"
                            type="button"
                            aria-label="Ha llegado la factura de «{x.concepto}»"
                            onclick={() => ([facturando, real, factura] = [x.id, x.importe, ''])}
                          >
                            Ha llegado la factura
                          </button>
                        {/if}
                        {#if x.clase !== 'recuperacion' && x.devuelto < x.importe}
                          <button
                            class="enlace"
                            type="button"
                            aria-label="Ha vuelto dinero de «{x.concepto}»"
                            onclick={() => vuelve(x)}
                          >
                            Ha vuelto dinero
                          </button>
                        {/if}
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
                {#if facturando === x.id}
                  <tr>
                    <td colspan="5">
                      <form class="motivo" onsubmit={confirmar}>
                        <label>
                          Importe de la factura (€)
                          <input required type="number" min="0.01" step="0.01" bind:value={real} />
                        </label>
                        <label>Número de la factura <input required maxlength="80" bind:value={factura} /></label>
                        <button class="btn primario" disabled={formFactura.ocupado}>Guardar la factura</button>
                        <button class="btn" type="button" onclick={() => (facturando = null)}>Cancelar</button>
                        {#if formFactura.error}<p class="error" role="alert">{formFactura.error}</p>{/if}
                      </form>
                    </td>
                  </tr>
                {/if}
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
    display: block;
    min-height: 24px;
    text-align: left;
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
