<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { CRITERIOS, PARA, RECOMENDACIONES, type Valorado } from './valoracion.ts';

  /** La valoración de un proveedor: qué sale hoy, qué se recomienda y las anteriores. */
  let { proveedor }: { proveedor: number } = $props();
  const sesion = leerSesion();
  const leer = (id: number) =>
    Promise.all([
      api('GET', '/api/valoraciones').then((l) => l.proveedores.filter((x) => x.proveedor_id === id)),
      api('GET', '/api/valoraciones/de/{id}', { params: { id } }),
    ]);
  let version = $state(0);
  const datos = $derived((void version, leer(proveedor)));
  const propone = sesion.puede('ordenes.planificar');
  const decide = sesion.puede('catalogos.gestionar');
  let abierto = $state<keyof typeof PARA | null>(null);
  let nota = $state<number | null>(null);
  let recomendacion = $state<keyof typeof RECOMENDACIONES>('mantener');
  let motivo = $state('');
  let condiciones = $state('');
  let plazo = $state('');
  const form = new EstadoForm();
  function abrir(para: keyof typeof PARA, v?: Valorado) {
    [abierto, nota, recomendacion, form.error] = [para, v?.nota ?? null, v?.sugerida ?? 'revisar', ''];
    [motivo, condiciones, plazo] = ['', '', ''];
  }
  function guardar(e: SubmitEvent, para: keyof typeof PARA) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/valoraciones', {
        body: { proveedor_id: proveedor, para, nota, motivo, recomendacion, condiciones, plazo: plazo || null },
      });
      avisos.ok('Guardada, falta aprobarla');
      abierto = null;
      version++;
    });
  }
  const decidir = (id: number, accion: 'aprobar' | 'descartar') =>
    form.run(async () => {
      await api('POST', '/api/valoraciones/{id}/estado', { params: { id }, body: { accion } });
      avisos.ok(accion === 'aprobar' ? 'Aprobada' : 'Descartada');
      version++;
    });
</script>

{#await datos then [ahora, hechas]}
  {@const cuales = ahora.length ? ahora.map((x) => x.para) : ['material' as const]}
  {#if ahora.length || hechas.length || propone}
    <h2>Valoración</h2>
    {#each cuales as para (para)}
      {@const v = ahora.find((x) => x.para === para)}
      {@const pendiente = hechas.some((h) => h.para === para && h.estado === 'propuesta')}
      {#if v}
        <p>
          <strong>{PARA[para]}: {v.nota === null ? 'sin datos bastantes' : `${numero(v.nota, 0)} de 100`}</strong>
          <span class="chapa {RECOMENDACIONES[v.sugerida].tono}">{RECOMENDACIONES[v.sugerida].nombre}</span>
        </p>
        <ul class="criterios">
          {#each v.criterios as c (c.criterio)}
            <li>
              {CRITERIOS[c.criterio].nombre}:
              {#if c.valor === null}<span class="muted">no cuenta, hay {c.casos} {CRITERIOS[c.criterio].casos}</span>
              {:else}
                <b>{numero(c.valor, 0)} %</b>
                <span class="muted">de {c.casos} {CRITERIOS[c.criterio].casos}, pesa {numero(c.peso, 0)}</span>
              {/if}
            </li>
          {/each}
        </ul>
      {:else}<p class="muted">Todavía no hay pedidos recibidos ni trabajos terminados con los que valorarlo.</p>{/if}
      {#if abierto === para}
        <form onsubmit={(e) => guardar(e, para)}>
          <label>
            Nota, de 0 a 100
            <input type="number" min="0" max="100" step="any" required bind:value={nota} />
          </label>
          {#if nota !== (v?.nota ?? null)}
            <label>Por qué esa nota <textarea required maxlength="1000" bind:value={motivo}></textarea></label>
          {/if}
          <label>
            Qué se recomienda
            <select bind:value={recomendacion}>
              {#each Object.entries(RECOMENDACIONES) as [k, r] (k)}<option value={k}>{r.nombre}</option>{/each}
            </select>
          </label>
          {#if recomendacion !== 'mantener'}
            <label>
              {recomendacion === 'condicionar' ? 'Qué tiene que cumplir' : 'Qué hay que hacer'}
              <textarea required={recomendacion === 'condicionar'} maxlength="1000" bind:value={condiciones}></textarea>
            </label>
            <label>Hasta cuándo <CampoFecha bind:value={plazo} /></label>
          {/if}
          {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado}>Guardar</button>
            <button class="btn sutil" type="button" onclick={() => (abierto = null)}>Cancelar</button>
          </div>
        </form>
      {:else if propone && !pendiente}
        <button class="btn" type="button" onclick={() => abrir(para, v)}>Guardar la valoración de hoy</button>
      {/if}
    {/each}
    {#if form.error && !abierto}<p class="error" role="alert">{form.error}</p>{/if}
    {#if hechas.length}
      <ul class="hechas">
        {#each hechas as h (h.id)}
          <li>
            <b>{numero(h.nota, 0)}</b> en {PARA[h.para].toLowerCase()}, {fecha(h.hasta)}
            <span class="chapa {RECOMENDACIONES[h.recomendacion].tono}">{RECOMENDACIONES[h.recomendacion].nombre}</span>
            {#if h.estado === 'propuesta'}<span class="chapa violeta">Por aprobar</span>
            {:else if h.estado === 'descartada'}<span class="chapa gris">Descartada</span>{/if}
            {#if h.condiciones}
              <div>{h.condiciones}{h.plazo ? `, hasta el ${fecha(h.plazo)}` : ''}</div>
            {/if}
            {#if h.motivo}
              <div class="muted">
                Nota puesta a mano: {h.motivo}{h.calculada === null
                  ? ''
                  : ` (los datos daban ${numero(h.calculada, 0)})`}
              </div>
            {/if}
            <div class="muted">
              {[h.creado_por, h.estado === 'aprobada' && h.decidida_por && `la aprobó ${h.decidida_por}`]
                .filter(Boolean)
                .join(', ')}
            </div>
            {#if h.estado === 'propuesta' && decide}
              <div class="fila">
                {#if h.puede_aprobar}
                  <button
                    class="btn primario"
                    type="button"
                    disabled={form.ocupado}
                    onclick={() => decidir(h.id, 'aprobar')}
                  >
                    Aprobar
                  </button>
                {:else}<span class="muted">La nota está puesta a mano: la aprueba otra persona.</span>{/if}
                <button
                  class="btn sutil"
                  type="button"
                  disabled={form.ocupado}
                  onclick={() => decidir(h.id, 'descartar')}
                >
                  Descartar
                </button>
              </div>
            {/if}
          </li>
        {/each}
      </ul>
      {#if decide && hechas.some((h) => h.estado === 'aprobada' && h.recomendacion === 'suspender')}
        <p class="muted">La homologación no se quita sola: si estás de acuerdo, quítasela en «Editar».</p>
      {/if}
    {/if}
  {/if}
{:catch e}<p class="error">{e instanceof Error ? e.message : 'No se ha podido leer la valoración'}</p>{/await}

<style>
  .criterios {
    padding-left: 20px;
    margin: 0 0 10px;
  }
  .hechas {
    list-style: none;
    padding: 0;
  }
  .hechas li {
    padding: 10px 0;
    border-bottom: 1px solid var(--border);
  }
  form {
    display: grid;
    gap: 12px;
    max-width: 480px;
  }
  label {
    display: grid;
    gap: 4px;
  }
</style>
