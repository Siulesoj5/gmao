<script lang="ts">
  import { untrack } from 'svelte';
  import { api } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import type { PlanControl } from './controles.ts';
  import { esDeMedidas, type Estudio, type FichaEstudio, GRAFICOS, llevaTamano, SENALES } from './estudios.ts';

  /** Un estudio nuevo, o los cambios de uno. De dónde salen las medidas y el gráfico no cambian después. */
  let {
    estudio = null,
    alGuardar,
    alCancelar,
  }: { estudio?: FichaEstudio | null; alGuardar: (id: number) => void; alCancelar: () => void } = $props();
  const e = untrack(() => estudio);
  let nombre = $state(e?.nombre ?? '');
  let deControles = $state(true);
  let plan_id = $state(0);
  let deQue = $state('');
  let caracteristica = $state('');
  let unidad = $state('');
  let activo_id = $state(0);
  let grafico = $state<Estudio['grafico']>(e?.grafico ?? 'x_mr');
  let tamano = $state<number | null>(5);
  let por_que = $state('');
  let de_maquina = $state(false);
  let condiciones = $state(e?.condiciones ?? '');
  let min = $state(e?.min ?? null);
  let max = $state(e?.max ?? null);
  let objetivo = $state(e?.objetivo ?? null);
  let reglas = $state<FichaEstudio['reglas']>(e?.reglas ?? ['fuera', 'nueve', 'seis']);
  let planes = $state.raw<PlanControl[]>([]);
  const maquinas = e ? null : api('GET', '/api/activos');
  if (!e)
    void api('GET', '/api/controles/planes').then(
      (l) => {
        planes = l.filter((p) => !p.retirado && p.versiones.some((v) => v.estado === 'vigente'));
        deControles = planes.length > 0;
      },
      () => (deControles = false),
    );
  const medidas = $derived(esDeMedidas(grafico));
  const cosas = $derived(
    planes.find((p) => p.id === plan_id)?.versiones.find((v) => v.estado === 'vigente')?.caracteristicas ?? [],
  );
  const elegida = $derived(cosas.find((c) => c.nombre === deQue));
  const graficos = $derived(
    (Object.keys(GRAFICOS) as Estudio['grafico'][]).filter((g) =>
      !deControles ? true : g === 'p' || g === 'np' || (esDeMedidas(g) && elegida?.tipo === 'numero'),
    ),
  );
  /** Lo que se pide ya está en el plan de control: se copia, y se puede cambiar. */
  function alElegirCosa() {
    if (elegida) [min, max] = [elegida.min, elegida.max];
    if (!graficos.includes(grafico)) grafico = graficos[0]!;
  }
  const form = new EstadoForm();
  function guardar(ev: SubmitEvent) {
    ev.preventDefault();
    void form.run(async () => {
      const comunes = { nombre: nombre.trim(), condiciones, min, max, objetivo, reglas };
      if (e) {
        await api('PUT', '/api/estudios/{id}', { params: { id: e.id }, body: comunes });
        alGuardar(e.id);
        return;
      }
      const { id } = await api('POST', '/api/estudios', {
        body: {
          ...{ ...comunes, grafico, por_que, de_maquina },
          ...(llevaTamano(grafico) ? { tamano: tamano ?? 0 } : {}),
          ...(deControles
            ? { plan_id: plan_id || null, caracteristica: deQue }
            : { activo_id: activo_id || null, caracteristica: caracteristica.trim(), unidad }),
        },
      });
      alGuardar(id);
    });
  }
</script>

<form class="estudio" onsubmit={guardar}>
  <label>Nombre <input required maxlength="120" placeholder="Diámetro del eje" bind:value={nombre} /></label>
  {#if !e}
    <label>
      De dónde salen las medidas
      <select bind:value={deControles}>
        <option value={true} disabled={!planes.length}>De los controles que se hacen</option>
        <option value={false}>Las pego yo</option>
      </select>
    </label>
    {#if deControles}
      <label>
        Plan de control
        <select required bind:value={plan_id} onchange={() => (deQue = '')}>
          {#each planes as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
        </select>
      </label>
      <label>
        Qué se sigue
        <select required bind:value={deQue} onchange={alElegirCosa}>
          {#each cosas as c (c.clave)}<option value={c.nombre}>{c.nombre}</option>{/each}
        </select>
      </label>
    {:else}
      <label>Qué se mide <input required maxlength="160" placeholder="Diámetro" bind:value={caracteristica} /></label>
      <label>
        Máquina
        <select bind:value={activo_id}>
          <option value={0}>Ninguna en concreto</option>
          {#await maquinas then l}
            {#each l ?? [] as a (a.id)}<option value={a.id}>{a.codigo} · {a.nombre}</option>{/each}
          {/await}
        </select>
      </label>
    {/if}
    <label>
      Cómo se mide
      <select bind:value={grafico}>
        {#each graficos as g (g)}<option value={g}>{GRAFICOS[g].nombre}</option>{/each}
      </select>
      <span class="muted">{GRAFICOS[grafico].cuando}</span>
    </label>
    {#if llevaTamano(grafico)}
      <label>
        {grafico === 'np' ? 'Cuántas se miran cada vez' : 'Cuántas piezas por grupo'}
        <input
          type="number"
          min="2"
          max={grafico === 'x_r' ? 10 : grafico === 'x_s' ? 25 : 100000}
          required
          bind:value={tamano}
        />
      </label>
    {/if}
    <label>Por qué así, si no es evidente <input maxlength="500" bind:value={por_que} /></label>
  {/if}
  {#if medidas}
    {#if !e && !deControles}
      <label>Unidad <input maxlength="20" placeholder="mm" bind:value={unidad} /></label>
    {/if}
    <div class="dos">
      <label>Mínimo que se pide <input type="number" step="any" placeholder="No hay" bind:value={min} /></label>
      <label>Máximo que se pide <input type="number" step="any" placeholder="No hay" bind:value={max} /></label>
      <label>
        Índice que se busca
        <input type="number" step="any" min="0.1" max="10" placeholder="1,33" bind:value={objetivo} />
      </label>
    </div>
    <p class="muted">El índice lo pone tu cliente o tu norma. Si no lo sabes, déjalo vacío.</p>
    {#if !e}
      <label class="marca">
        <input type="checkbox" bind:checked={de_maquina} /> Es para ver qué da la máquina, con todo lo demás igual
      </label>
    {/if}
  {/if}
  <label>
    En qué condiciones se mide
    <textarea maxlength="1000" placeholder="Misma herramienta, mismo material y mismo operario" bind:value={condiciones}
    ></textarea>
  </label>
  <fieldset>
    <legend>Cuándo avisa</legend>
    {#each Object.entries(SENALES) as [k, n] (k)}
      <label class="marca"><input type="checkbox" value={k} bind:group={reglas} /> {n}</label>
    {/each}
    <p class="muted">Cuantas más marques, antes se ve un cambio y más falsas alarmas hay.</p>
  </fieldset>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>Guardar</button>
    <button class="btn sutil" type="button" onclick={alCancelar}>Cancelar</button>
  </div>
</form>

<style>
  .estudio {
    display: grid;
    gap: 14px;
    max-width: 640px;
    margin-bottom: 20px;
  }
  label:not(.marca) {
    display: grid;
    gap: 4px;
  }
  .dos {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 16px;
  }
  fieldset {
    display: grid;
    gap: 6px;
    border: 0;
    padding: 0;
    margin: 0;
  }
  legend {
    font-weight: 600;
    margin-bottom: 6px;
  }
  p {
    margin: 0;
  }
</style>
