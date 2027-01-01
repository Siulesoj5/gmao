<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Las revisiones más pequeñas que esta ya incluye, las que la incluyen a ella y cuándo se hizo con otra. */
  type Plan = Respuesta<'/api/planes/{id}'>;
  let { plan, gestiona, alCambiar }: { plan: Plan; gestiona: boolean; alCambiar: () => void } = $props();
  const yo = leerSesion().yo?.id;
  let abierto = $state(false);
  let plan_id = $state(0);
  let motivo = $state('');
  const form = new EstadoForm();
  const otros = $derived(
    abierto
      ? api('GET', '/api/planes').then((l) =>
          l.filter(
            (p) =>
              p.activo_id === plan.activo_id &&
              p.id !== plan.id &&
              !p.tipo_inspeccion &&
              ![...plan.cubre, ...plan.cubierto_por].some((x) => x.plan_id === p.id),
          ),
        )
      : Promise.resolve([]),
  );

  function anadir(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const r = await api('POST', '/api/planes/{id}/cubre', {
        params: { id: plan.id },
        body: { plan_id, motivo: motivo.trim() },
      });
      avisos.ok(r.por_aprobar ? 'Falta que lo apruebe otra persona' : 'Guardado');
      [abierto, plan_id, motivo] = [false, 0, ''];
      alCambiar();
    });
  }
  const hacer = (cual: number, accion: 'aprobar' | 'repasar' | 'quitar') =>
    form.run(async () => {
      await api('POST', '/api/planes/{id}/cubre/{cual}', { params: { id: plan.id, cual }, body: { accion } });
      avisos.ok('Hecho');
      alCambiar();
    });
</script>

{#snippet chapa(estado: Plan['cubre'][number]['estado'])}
  {#if estado === 'por_aprobar'}<span class="chapa aviso">Sin aprobar</span>
  {:else if estado === 'cambiado'}<span class="chapa alerta">Un plan ha cambiado: hay que repasarlo</span>{/if}
{/snippet}

{#if plan.cubierto_por.length}
  <h2>Va incluida en</h2>
  <ul>
    {#each plan.cubierto_por as x (x.id)}
      <li>
        <a href={resolve('/preventivo/planes/[id]', { id: String(x.plan_id) })}>{x.titulo}</a>
        {@render chapa(x.estado)}
        <div class="muted">{x.motivo}</div>
      </li>
    {/each}
  </ul>
{/if}
{#if plan.cubre.length || gestiona}
  <h2>Revisiones que ya incluye</h2>
  {#if plan.cubre.length}
    <p class="muted">Al hacer esta, las que están aprobadas cuentan también como hechas.</p>
    <ul>
      {#each plan.cubre as x (x.id)}
        <li>
          <a href={resolve('/preventivo/planes/[id]', { id: String(x.plan_id) })}>{x.titulo}</a>
          {@render chapa(x.estado)}
          <div class="muted">
            {x.motivo}{x.aprobada_por ? ` · ${x.aprobada_por}, ${fecha(x.aprobada)}` : x.pedida ? ` · ${x.pedida}` : ''}
          </div>
          {#if gestiona}
            <div class="fila">
              {#if x.estado === 'por_aprobar' && x.pedida_por !== yo}
                <button class="btn" type="button" disabled={form.ocupado} onclick={() => hacer(x.id, 'aprobar')}>
                  Aprobar
                </button>
              {:else if x.estado === 'cambiado'}
                <button class="btn" type="button" disabled={form.ocupado} onclick={() => hacer(x.id, 'repasar')}>
                  Sigue yendo incluida
                </button>
              {/if}
              <button class="btn sutil" type="button" disabled={form.ocupado} onclick={() => hacer(x.id, 'quitar')}>
                Quitar
              </button>
            </div>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
  {#if abierto}
    <form class="formulario" onsubmit={anadir}>
      <label class="campo">
        <span>Plan que ya va incluido</span>
        <select bind:value={plan_id}>
          <option value={0}>Elige…</option>
          {#await otros then l}{#each l as p (p.id)}<option value={p.id}>{p.titulo}</option>{/each}{/await}
        </select>
      </label>
      {#await otros then l}{#if !l.length}<p class="muted">
            Esta máquina no tiene otros planes que puedan ir incluidos.
          </p>{/if}{/await}
      <label class="campo">
        <span>Por qué</span>
        <input required maxlength="500" placeholder="Hace lo mismo y además cambia el aceite" bind:value={motivo} />
      </label>
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      <div class="fila">
        <button class="btn primario" disabled={form.ocupado || !plan_id}>Guardar</button>
        <button class="btn sutil" type="button" onclick={() => (abierto = false)}>Cancelar</button>
      </div>
    </form>
  {:else if gestiona}
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <p>
      <button class="btn" type="button" onclick={() => ([abierto, form.error] = [true, ''])}>
        Ya incluye otra revisión
      </button>
    </p>
  {/if}
{/if}
{#if plan.cumplidos.length}
  <h2>Hecha con otra revisión</h2>
  <ul>
    {#each plan.cumplidos as x (x.orden_id)}
      <li>
        {fecha(x.fecha)}, con la <a href={resolve('/ordenes/[id]', { id: String(x.orden_id) })}>orden {x.orden_id}</a>:
        {x.titulo}
      </li>
    {/each}
  </ul>
{/if}

<style>
  ul {
    display: grid;
    gap: 10px;
    padding-left: 18px;
  }
</style>
