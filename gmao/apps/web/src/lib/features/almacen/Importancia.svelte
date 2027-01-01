<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { type Evaluacion, explicar, NIVELES, PLAZOS, SI_FALLA } from './importancia.ts';

  /** Qué pasa en cada máquina si falla este repuesto y no lo hay, y qué se recomienda tener. */
  let { repuestoId, unidad, alCambiar }: { repuestoId: number; unidad: string; alCambiar: () => void } = $props();
  let version = $state(0);
  const datos = $derived.by(() => {
    void version;
    return api('GET', '/api/almacen/repuestos/{id}/importancia', { params: { id: repuestoId } });
  });
  const form = new EstadoForm();
  let mirando = $state(0);
  let si_falla = $state<Evaluacion['si_falla'] | ''>('');
  let plazo = $state<Evaluacion['plazo'] | ''>('');
  let peligro = $state(false);
  let apano = $state(false);
  let porque = $state('');
  let rechazando = $state(0);
  let motivo = $state('');

  function abrir(activo: number, e: Evaluacion | null) {
    mirando = activo;
    si_falla = e?.si_falla ?? '';
    plazo = e?.plazo ?? '';
    peligro = e?.peligro ?? false;
    apano = e?.apano ?? false;
    porque = e?.porque ?? '';
  }
  function guardar(ev: SubmitEvent, directa: boolean) {
    ev.preventDefault();
    if (!si_falla || !plazo) return;
    const body = { activo_id: mirando, si_falla, plazo, peligro, apano, porque };
    void form.run(async () => {
      const r = await api('POST', '/api/almacen/repuestos/{id}/importancia', { params: { id: repuestoId }, body });
      avisos.ok(`${NIVELES[r.nivel].nombre}${directa ? '' : ': propuesta enviada'}`);
      mirando = 0;
      version++;
    });
  }
  const decidir = (id: number, vale: boolean) =>
    void form.run(async () => {
      await api('POST', '/api/almacen/importancia/{id}/decision', { params: { id }, body: { vale, motivo } });
      avisos.ok(vale ? 'Dada por buena' : 'No aceptada');
      rechazando = 0;
      motivo = '';
      version++;
    });
  const aplicar = (critico: boolean, stock_critico: number) =>
    void form.run(async () => {
      await api('POST', '/api/almacen/repuestos/{id}/importancia/aplicar', {
        params: { id: repuestoId },
        body: { critico, stock_critico },
      });
      avisos.ok('Ficha cambiada');
      version++;
      alCambiar();
    });
</script>

<Cargando promesa={datos} callado>
  {#snippet children(d)}
    {#if d.maquinas.length || d.nivel}
      <h2 class="doc-seccion" id="importancia">
        <Icono nombre="averias" tamano={17} />Cuánto importa
        {#if d.nivel}<span class="chapa {NIVELES[d.nivel].tono}">{NIVELES[d.nivel].nombre}</span>{/if}
      </h2>
      {#if d.recomendado}
        {@const r = d.recomendado}
        {@const falta = r.critico ? !d.critico || d.stock_critico < r.stock_critico : d.critico}
        {#if falta}
          <p class="fila consejo">
            <span>
              {#if r.critico}
                Se recomienda marcarlo como crítico y tener siempre {numero(Math.max(r.stock_critico, d.stock_critico))}
                {unidad}.
              {:else}
                En la ficha está como crítico, y en ninguna máquina tiene importancia alta.
              {/if}
            </span>
            {#if d.puede_aplicar}
              <button
                class="btn"
                type="button"
                disabled={form.ocupado}
                onclick={() => aplicar(r.critico, r.critico ? Math.max(r.stock_critico, d.stock_critico) : 0)}
              >
                {r.critico ? 'Marcarlo' : 'Quitar la marca'}
              </button>
            {/if}
          </p>
        {/if}
      {/if}
      <ul>
        {#each d.maquinas as m (m.activo_id)}
          <li>
            <div class="fila">
              <span class="quien">
                <a href={resolve('/activos/[id]', { id: String(m.activo_id) })}>{m.codigo}</a>
                <span class="muted">{m.nombre}</span>
              </span>
              {#if m.vale}
                <span class="chapa {NIVELES[m.vale.nivel].tono}">{NIVELES[m.vale.nivel].nombre}</span>
              {:else}<span class="muted">Sin mirar</span>{/if}
              {#if d.puede_proponer && mirando !== m.activo_id}
                <button
                  class="btn sutil"
                  type="button"
                  aria-label="{m.vale ? 'Volver a mirar' : 'Mirarlo'} en {m.codigo}"
                  onclick={() => abrir(m.activo_id, m.propuesta ?? m.vale)}
                >
                  {m.vale ? 'Volver a mirar' : 'Mirarlo'}
                </button>
              {/if}
            </div>
            {#if m.vale}
              <small class="muted">
                {explicar(m.vale)}.{m.vale.porque ? ` ${m.vale.porque}.` : ''}
                {m.vale.usuario ?? ''}, {fecha(m.vale.decidido ?? m.vale.creado)}.
              </small>
              {#if m.vale.revisar && m.vale.revisar <= fechaLocal()}
                <small class="toca">Toca volver a mirarlo desde el {fecha(m.vale.revisar)}.</small>
              {:else if m.vale.maquina !== m.criticidad}
                <small class="toca">
                  La máquina era {m.vale.maquina} y ahora es {m.criticidad}: conviene volver a mirarlo.
                </small>
              {/if}
            {/if}
            {#if m.propuesta}
              {@const p = m.propuesta}
              <div class="propuesta">
                <p>
                  {p.usuario ?? 'Alguien'} propone <b>{NIVELES[p.nivel].nombre.toLowerCase()}</b>: {explicar(
                    p,
                  )}.{p.porque ? ` ${p.porque}` : ''}
                </p>
                {#if d.puede_decidir}
                  {#if rechazando === p.id}
                    <div class="fila">
                      <input aria-label="Por qué no" placeholder="Por qué no" maxlength="300" bind:value={motivo} />
                      <button
                        class="btn"
                        type="button"
                        disabled={form.ocupado || !motivo.trim()}
                        onclick={() => decidir(p.id, false)}
                      >
                        No aceptar
                      </button>
                    </div>
                  {:else}
                    <div class="fila">
                      <button
                        class="btn primario"
                        type="button"
                        disabled={form.ocupado}
                        onclick={() => decidir(p.id, true)}
                      >
                        Vale
                      </button>
                      <button class="btn sutil" type="button" onclick={() => ((rechazando = p.id), (motivo = ''))}>
                        No vale
                      </button>
                    </div>
                  {/if}
                {:else}<small class="muted">Falta que lo dé por bueno quien lleva el almacén.</small>{/if}
              </div>
            {/if}
            {#if mirando === m.activo_id}
              <form class="preguntas" onsubmit={(e) => guardar(e, d.puede_decidir)}>
                <label>
                  <span>Si falla y no hay otro</span>
                  <select required bind:value={si_falla}>
                    <option value="" disabled>Elige</option>
                    {#each Object.entries(SI_FALLA) as [k, v] (k)}<option value={k}>{v}</option>{/each}
                  </select>
                </label>
                <label>
                  <span>Cuánto tarda en llegar uno nuevo</span>
                  <select required bind:value={plazo}>
                    <option value="" disabled>Elige</option>
                    {#each Object.entries(PLAZOS) as [k, v] (k)}<option value={k}>{v}</option>{/each}
                  </select>
                </label>
                <label class="marca"><input type="checkbox" bind:checked={peligro} />Puede hacer daño a alguien</label>
                <label class="marca"><input type="checkbox" bind:checked={apano} />Hay un apaño mientras llega</label>
                <label class="ancha">
                  <span>Por qué</span>
                  <input placeholder="Lo que se ha visto, la última avería…" maxlength="500" bind:value={porque} />
                </label>
                <div class="fila ancha">
                  <button class="btn primario" disabled={form.ocupado}>
                    {d.puede_decidir ? 'Guardar' : 'Proponer'}
                  </button>
                  <button class="btn" type="button" onclick={() => (mirando = 0)}>Cancelar</button>
                </div>
              </form>
            {/if}
            {#if m.antes.length}
              <details>
                <summary class="muted">Lo de antes ({m.antes.length})</summary>
                {#each m.antes as e (e.id)}
                  <small class="muted">
                    {fecha(e.creado)}: {NIVELES[e.nivel].nombre.toLowerCase()}{e.estado === 'rechazada'
                      ? ', no aceptada'
                      : ''}.
                    {explicar(e)}.{e.motivo ? ` ${e.motivo}.` : ''}
                  </small>
                {/each}
              </details>
            {/if}
          </li>
        {/each}
      </ul>
      {#if d.otras}
        <p class="muted">También va en {d.otras === 1 ? 'otra máquina' : `otras ${d.otras} máquinas`} que no ves.</p>
      {/if}
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    {/if}
  {/snippet}
</Cargando>

<style>
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    padding: 10px 0;
    border-bottom: 1px solid var(--border);
  }
  .quien {
    flex: 1 1 160px;
  }
  small {
    display: block;
  }
  .toca {
    color: var(--warn);
  }
  .consejo {
    justify-content: space-between;
    flex-wrap: wrap;
  }
  .consejo span {
    flex: 1 1 220px;
  }
  .propuesta {
    margin-top: 8px;
    padding-left: 12px;
    border-left: 3px solid var(--link);
  }
  .propuesta p {
    margin: 0 0 8px;
  }
  .propuesta input {
    flex: 1 1 180px;
    min-width: 0;
  }
  .preguntas {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
    gap: 10px;
    margin-top: 10px;
  }
  .preguntas label {
    display: grid;
    gap: 4px;
  }
  .preguntas .marca {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .ancha {
    grid-column: 1 / -1;
  }
</style>
