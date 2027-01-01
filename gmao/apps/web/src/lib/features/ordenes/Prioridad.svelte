<script lang="ts">
  import { untrack } from 'svelte';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { fechaCorta, GRAVEDADES, HITOS, PRIORIDADES, URGENCIAS } from './etiquetas.ts';

  /**
   * La prioridad de la orden, de qué sale y sus plazos. Al elegir la gravedad y la urgencia, la tabla de la organización
   * propone una prioridad. Quien planifica puede poner otra si explica por qué.
   */
  type Orden = Respuesta<'/api/ordenes/{id}'>;
  let { orden, planifica, alCambiar }: { orden: Orden; planifica: boolean; alCambiar: () => void } = $props();
  const params = $derived({ id: orden.id });
  let datos = $state.raw<Respuesta<'/api/ordenes/{id}/prioridad'> | null>(null);
  let gravedad = $state(0);
  let urgencia = $state(0);
  let prioridad = $state(3);
  let riesgo = $state(false);
  let motivo = $state('');
  const form = new EstadoForm();

  $effect(() => {
    const o = orden;
    untrack(
      () =>
        void api('GET', '/api/ordenes/{id}/prioridad', { params: { id: o.id } }).then(
          (d) => {
            if (o.id !== orden.id) return;
            datos = d;
            gravedad = d.gravedad ?? 0;
            urgencia = d.urgencia ?? 0;
            prioridad = o.prioridad;
            riesgo = Boolean(o.riesgo);
            motivo = '';
          },
          () => undefined,
        ),
    );
  });

  const averia = $derived(orden.tipo === 'correctiva');
  const abierta = $derived(!['terminada', 'cerrada', 'cancelada'].includes(orden.estado));
  const sugerida = $derived.by(() => {
    const p = gravedad && urgencia ? datos?.matriz[gravedad - 1]?.[urgencia - 1] : null;
    return p ? Math.min(p, datos?.tope ?? 4) : null;
  });
  /** Quien no puede quitar un peligro tampoco baja su prioridad. */
  const fijo = $derived(Boolean(orden.riesgo) && !datos?.puede_quitar_peligro);
  const bajaPeligro = $derived(Boolean(orden.riesgo) && (!riesgo || prioridad > orden.prioridad));
  const proponer = () => {
    if (sugerida && !(fijo && sugerida > orden.prioridad)) prioridad = sugerida;
  };

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('PUT', '/api/ordenes/{id}/prioridad', {
        params,
        body: { prioridad, gravedad: gravedad || null, urgencia: urgencia || null, riesgo, motivo: motivo.trim() },
      });
      avisos.ok('Prioridad guardada');
      alCambiar();
    });
  }
</script>

{#if datos && (planifica || datos.plazos.length || datos.planificar)}
  <section>
    <h2>Prioridad y plazos</h2>
    {#if datos.plazos.length}
      <ul>
        {#each datos.plazos as p (p.id)}
          <li>
            <strong>{HITOS[p.hito]}</strong> antes del {fechaCorta(p.vence)}
            {#if p.parado}<span class="chapa gris">Parado mientras se espera</span>{/if}
            {#if p.sin_pausas}<span class="muted">Sin las esperas, el {fechaCorta(p.sin_pausas)}</span>{/if}
            {#if p.tarde}<span class="chapa alerta">
                {p.cumplido && !p.sustituido ? 'Se hizo tarde' : 'Fuera de plazo'}
              </span>
            {:else if p.cumplido}<span class="chapa bien">A tiempo</span>{/if}
            {#if p.sustituido}<span class="muted">
                Era el plazo de prioridad {PRIORIDADES[p.prioridad]?.toLowerCase()}
              </span>{/if}
          </li>
        {/each}
      </ul>
    {/if}
    {#if datos.planificar}
      <p>
        Al planificar cuenta como <strong>{PRIORIDADES[datos.planificar.prioridad]?.toLowerCase()}</strong>:
        {datos.planificar.motivo}.
        {#if datos.planificar.nota}«{datos.planificar.nota}»{/if}
        <span class="muted">
          {fechaCorta(datos.planificar.creado)}{datos.planificar.usuario ? ` · ${datos.planificar.usuario}` : ''}
        </span>
      </p>
    {/if}
    {#if planifica && abierta}
      <form onsubmit={guardar}>
        {#if averia}
          <label>
            Gravedad
            <select bind:value={gravedad} onchange={proponer}>
              <option value={0}>Sin evaluar</option>
              {#each GRAVEDADES as n, i (n)}<option value={i + 1}>{n}</option>{/each}
            </select>
          </label>
          <label>
            Cuándo hace falta
            <select bind:value={urgencia} onchange={proponer}>
              <option value={0}>Sin evaluar</option>
              {#each URGENCIAS as n, i (n)}<option value={i + 1}>{n}</option>{/each}
            </select>
          </label>
        {/if}
        <label>
          Prioridad
          <select bind:value={prioridad}>
            {#each Object.entries(PRIORIDADES) as [v, n] (v)}<option
                value={Number(v)}
                disabled={fijo && Number(v) > orden.prioridad}
              >
                {n}
              </option>{/each}
          </select>
          {#if sugerida}<small class="muted">Según tu tabla: {PRIORIDADES[sugerida]?.toLowerCase()}</small>{/if}
          {#if datos.tope}<small class="muted">
              Máquina crítica: como poco, {PRIORIDADES[datos.tope]?.toLowerCase()}
            </small>{/if}
        </label>
        <label class="ancho">
          {bajaPeligro ? 'Qué se ha comprobado para bajar el peligro' : 'Por qué'}
          <input maxlength="300" required={bajaPeligro} bind:value={motivo} />
        </label>
        {#if averia}
          <label class="ancho casilla">
            <input type="checkbox" disabled={fijo} bind:checked={riesgo} />
            Hay peligro para alguien o para el medio ambiente
          </label>
          {#if fijo}<p class="muted ancho">No tienes permiso para quitar este peligro.</p>{/if}
        {/if}
        {#if form.error}<p class="error ancho" role="alert">{form.error}</p>{/if}
        <div class="ancho"><button class="btn" disabled={form.ocupado}>Guardar prioridad</button></div>
      </form>
    {/if}
    {#if datos.cambios.length}
      <details>
        <summary>Cambios de prioridad ({datos.cambios.length})</summary>
        <ul>
          {#each datos.cambios as x (x.id)}
            <li>
              De {PRIORIDADES[x.de]?.toLowerCase()} a <strong>{PRIORIDADES[x.a]?.toLowerCase()}</strong>
              <span class="muted">{fechaCorta(x.creado)}{x.usuario ? ` · ${x.usuario}` : ''}</span>
              {#if x.motivo}<div class="muted">«{x.motivo}»</div>{/if}
            </li>
          {/each}
        </ul>
      </details>
    {/if}
  </section>
{/if}

<style>
  ul {
    display: grid;
    gap: 6px;
    padding-left: 18px;
  }
  form {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr));
    gap: 10px 16px;
    align-items: start;
    max-width: 760px;
  }
  label {
    display: grid;
    gap: 4px;
    min-width: 0;
  }
  select,
  input:not([type='checkbox']) {
    width: 100%;
  }
  .ancho {
    grid-column: 1 / -1;
    margin: 0;
  }
  .casilla {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  summary {
    cursor: pointer;
    margin-top: 12px;
  }
</style>
