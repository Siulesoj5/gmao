<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import FormTarifaParada from '#lib/features/costes/FormTarifaParada.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { descargarCsv, euros, fecha, fechaLocal, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Lo que se deja de ganar mientras las máquinas están paradas. No es gasto: va aparte del coste de mantenimiento. */
  type D = Respuesta<'/api/costes/paradas'>;
  const gestiona = leerSesion().puede('costes.gestionar');
  let anio = $state(Number(fechaLocal().slice(0, 4)));
  let vez = $state(0);
  const datos = $derived((void vez, api('GET', '/api/costes/paradas', { query: { anio } })));
  let nueva = $state(false);
  /** La orden de la que se apuntan horas recuperadas. */
  let orden = $state(0);
  let horas = $state<number | null>(null);
  let motivo = $state('');
  const form = new EstadoForm();
  const h = (v: number) => `${numero(v, 2)} h`;

  const decidir = (id: number, aprobar: boolean) =>
    form.run(async () => {
      await api('POST', '/api/costes/paradas/tarifas/{id}/decidir', { params: { id }, body: { aprobar } });
      avisos.ok(aprobar ? 'Aprobada' : 'Descartada');
      vez++;
    });
  function recuperar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('PUT', '/api/costes/paradas/ordenes/{id}/recuperadas', {
        params: { id: orden },
        body: { horas: horas ?? 0, motivo },
      });
      orden = 0;
      vez++;
    });
  }
  const descargar = (d: D) =>
    descargarCsv(
      `paradas-${d.anio}.csv`,
      ['Máquina', 'Trabajo', 'Día', 'Horas parada', 'Ya contadas', 'Recuperadas', 'Perdidas', '€ por hora', 'Coste'],
      d.paradas.map((p) => [
        ...[p.activo, p.titulo, p.dia, p.horas, p.repetidas, p.recuperadas, p.perdidas, p.euros_hora, p.coste],
      ]),
    );
</script>

<div class="cabecera">
  <h1>Coste de las paradas</h1>
  <div class="herramientas">
    <button class="btn" type="button" aria-label="Año anterior" onclick={() => anio--}>
      <Icono nombre="arrow-left" tamano={15} />
    </button>
    <strong>{anio}</strong>
    <button class="btn" type="button" aria-label="Año siguiente" onclick={() => anio++}>
      <Icono nombre="chevron-right" tamano={15} />
    </button>
  </div>
</div>
<p class="muted">
  Lo que se deja de ganar con las máquinas paradas. Es una estimación y no se suma a lo gastado en mantenimiento.
</p>
<Cargando promesa={datos}>
  {#snippet children(d: D)}
    {#if d.paradas.length}
      <p class="total">
        {#if d.horas > d.sin_valorar || !d.sin_valorar}
          <strong>{euros(d.coste)}</strong> en {h(d.horas - d.sin_valorar)} perdidas.
          {#if d.sin_valorar}Otras {h(d.sin_valorar)} son de máquinas de las que no se sabe lo que se pierde.{/if}
        {:else}
          <strong>{h(d.horas)}</strong> perdidas. Para saber cuánto cuestan, pon abajo lo que se pierde en una hora.
        {/if}
      </p>
      <div class="tabla-ancha">
        <table>
          <thead>
            <tr>
              <th>Máquina</th><th class="num">Paradas</th><th class="num">Horas perdidas</th><th class="num">Coste</th>
            </tr>
          </thead>
          <tbody>
            {#each d.maquinas as m (m.activo_id)}
              <tr>
                <td><a href={resolve('/activos/[id]', { id: String(m.activo_id) })}>{m.activo}</a></td>
                <td class="num">{m.paradas}</td>
                <td class="num">{numero(m.horas, 2)}</td>
                <td class="num">{m.sin_valorar && m.sin_valorar >= m.horas ? 'No se sabe' : euros(m.coste)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      <details>
        <summary>Parada a parada</summary>
        <p><button class="btn" type="button" onclick={() => descargar(d)}>Hoja de cálculo</button></p>
        <ul>
          {#each d.paradas as p (p.id)}
            <li>
              <a href={resolve('/ordenes/[id]', { id: String(p.id) })}>{p.titulo}</a>
              <span class="muted">{p.activo}, {fecha(p.dia)}</span>
              <div>
                {h(p.horas)} parada{p.repetidas ? `, ${h(p.repetidas)} ya contadas en otra` : ''}{p.recuperadas
                  ? `, ${h(p.recuperadas)} recuperadas (${p.motivo})`
                  : ''}.
                {p.coste === null
                  ? 'No se sabe lo que se pierde.'
                  : `${h(p.perdidas)} a ${euros(p.euros_hora!)}: ${euros(p.coste)}${p.tarifa_de ? `, con la tarifa de ${p.tarifa_de}` : ''}.`}
              </div>
              {#if orden === p.id}
                <form class="formulario" onsubmit={recuperar}>
                  <label class="campo">
                    <span>Horas recuperadas</span>
                    <input type="number" required min="0" max={p.horas} step="any" bind:value={horas} />
                  </label>
                  <label class="campo">
                    <span>Cómo se recuperaron</span>
                    <input required maxlength="300" placeholder="Turno del sábado" bind:value={motivo} />
                  </label>
                  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
                  <div class="fila">
                    <button class="btn primario" disabled={form.ocupado}>Guardar</button>
                    <button class="btn sutil" type="button" onclick={() => (orden = 0)}>Cancelar</button>
                  </div>
                </form>
              {:else if gestiona}
                <button
                  class="btn sutil"
                  type="button"
                  onclick={() => ([orden, horas, motivo, form.error] = [p.id, p.recuperadas || null, p.motivo, ''])}
                >
                  {p.recuperadas ? 'Cambiar lo recuperado' : 'Se recuperó producción'}
                </button>
              {/if}
            </li>
          {/each}
        </ul>
      </details>
    {:else}<p>No hay paradas apuntadas en {d.anio}.</p>{/if}

    <h2>Lo que se pierde en una hora</h2>
    {#if form.error && !orden}<p class="error" role="alert">{form.error}</p>{/if}
    {#if d.tarifas.length}
      <ul>
        {#each d.tarifas as t (t.id)}
          <li>
            <strong>{t.activo}</strong>: {euros(t.euros_hora)} desde el {fecha(t.desde)}
            {#if !t.aprobada}<span class="chapa aviso">Sin aprobar</span>{/if}
            <div class="muted">
              {t.margen_unidad !== null
                ? `${numero(t.unidades_hora!, 2)} unidades a ${euros(t.margen_unidad)}. `
                : ''}{t.motivo}{t.usuario ? `. Lo puso ${t.usuario}` : ''}{t.aprobada_por &&
              t.aprobada_por !== t.usuario
                ? `, lo aprobó ${t.aprobada_por}`
                : ''}
            </div>
            {#if gestiona && !t.aprobada}
              <div class="fila">
                <button class="btn" type="button" disabled={form.ocupado} onclick={() => decidir(t.id, true)}>
                  Aprobar
                </button>
                <button class="btn sutil" type="button" disabled={form.ocupado} onclick={() => decidir(t.id, false)}>
                  Descartar
                </button>
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    {:else}
      <p class="muted">Sin esta cifra solo se cuentan las horas. Basta con ponerla en las máquinas que importan.</p>
    {/if}
    {#if nueva}
      <FormTarifaParada
        alGuardar={() => {
          nueva = false;
          vez++;
        }}
        alCancelar={() => (nueva = false)}
      />
    {:else if gestiona}
      <button class="btn" type="button" onclick={() => (nueva = true)}>
        <Icono nombre="plus" tamano={15} />Poner la de una máquina
      </button>
    {/if}
  {/snippet}
</Cargando>

<style>
  .total strong {
    font-size: 24px;
  }
  .num {
    text-align: right;
    white-space: nowrap;
  }
  details {
    margin-top: 14px;
  }
  summary {
    cursor: pointer;
  }
  ul {
    list-style: none;
    padding: 0;
    display: grid;
    gap: 14px;
  }
</style>
