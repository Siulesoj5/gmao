<script lang="ts">
  import { api, type Esquema } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';

  type Taxonomia = Awaited<ReturnType<typeof cargarTaxonomia>>;
  const cargarTaxonomia = () => api('GET', '/api/taxonomia');

  /**
   * El parte de cierre del técnico. En una avería hay que clasificar el fallo con la taxonomía (elemento, modo,
   * mecanismo, causa y cómo se detectó): son los datos con los que luego se calcula la fiabilidad. Solo se ofrecen
   * los elementos de la clase de equipo de la máquina, y el mecanismo esperado del elemento se propone de entrada.
   */
  let {
    orden,
    alTerminar,
  }: {
    orden: Esquema<'Orden'> & { clase_id?: number | null };
    alTerminar: (datos: Record<string, unknown>) => Promise<void>;
  } = $props();

  const averia = $derived(orden.tipo === 'correctiva');
  let trabajo_realizado = $state('');
  let horas_trabajo = $state<number | null>(null);
  let horas_parada = $state<number | null>(null);
  let coste_materiales = $state<number | null>(null);
  let elemento_id = $state(0);
  let modo = $state('');
  let mecanismo = $state('');
  let causa = $state('');
  let deteccion = $state('');
  const form = new EstadoForm();
  const taxonomia = cargarTaxonomia();

  /** Los elementos de la clase de la máquina, agrupados por subunidad. */
  const elementosDe = (t: Taxonomia, claseId: number | null | undefined) =>
    t.clases.find((c) => c.id === claseId)?.subunidades ?? t.clases.flatMap((c) => c.subunidades);

  function elegirElemento(t: Taxonomia, id: number) {
    const e = t.clases.flatMap((c) => c.subunidades.flatMap((s) => s.elementos)).find((x) => x.id === id);
    if (e?.mecanismo_esperado && !mecanismo) mecanismo = e.mecanismo_esperado;
  }

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(() =>
      alTerminar({
        trabajo_realizado: trabajo_realizado.trim(),
        horas_trabajo: horas_trabajo ?? undefined,
        horas_parada: horas_parada ?? undefined,
        coste_materiales: coste_materiales ?? undefined,
        ...(elemento_id ? { elemento_id } : {}),
        ...(modo ? { modo } : {}),
        ...(mecanismo ? { mecanismo } : {}),
        ...(causa ? { causa } : {}),
        ...(deteccion ? { deteccion } : {}),
      }),
    );
  }
</script>

<form class="panel cierre" onsubmit={enviar}>
  <h2>Parte de cierre</h2>
  <label class="campo">
    <span>Trabajo realizado</span><textarea required bind:value={trabajo_realizado}></textarea>
  </label>
  <div class="rejilla">
    <label class="campo">
      <span>Horas de trabajo</span><input type="number" min="0" step="0.25" required bind:value={horas_trabajo} />
    </label>
    <label class="campo">
      <span>Horas de máquina parada{averia ? '' : ' (si hubo)'}</span>
      <input type="number" min="0" step="0.25" required={averia} bind:value={horas_parada} />
    </label>
    <label class="campo">
      <span>Coste de materiales (€)</span><input type="number" min="0" step="0.01" bind:value={coste_materiales} />
    </label>
  </div>
  {#await taxonomia then t}
    <fieldset>
      <legend>Qué falló y por qué {averia ? '' : '(si se encontró algo)'}</legend>
      <label class="campo">
        <span>Elemento</span>
        <select required={averia} bind:value={elemento_id} onchange={() => elegirElemento(t, elemento_id)}>
          <option value={0}>Elige…</option>
          {#each elementosDe(t, orden.clase_id) as s (s.id)}
            <optgroup label={s.nombre}>
              {#each s.elementos as e (e.id)}<option value={e.id}>{e.nombre}</option>{/each}
            </optgroup>
          {/each}
        </select>
      </label>
      <div class="rejilla">
        <label class="campo">
          <span>Modo de fallo (cómo se notó)</span>
          <select required={averia} bind:value={modo}>
            <option value="">Elige…</option>
            {#each t.modos as m (m.codigo)}<option value={m.codigo}>{m.codigo} · {m.nombre}</option>{/each}
          </select>
        </label>
        <label class="campo">
          <span>Mecanismo (qué le pasó a la pieza)</span>
          <select required={averia} bind:value={mecanismo}>
            <option value="">Elige…</option>
            {#each t.mecanismos as m (m.codigo)}<option value={m.codigo}>
                {m.codigo} · {m.grupo}: {m.nombre}
              </option>{/each}
          </select>
        </label>
        <label class="campo">
          <span>Causa</span>
          <select required={averia} bind:value={causa}>
            <option value="">Elige…</option>
            {#each t.causas as m (m.codigo)}<option value={m.codigo}>{m.codigo} · {m.grupo}: {m.nombre}</option>{/each}
          </select>
        </label>
        <label class="campo">
          <span>Cómo se detectó</span>
          <select required={averia} bind:value={deteccion}>
            <option value="">Elige…</option>
            {#each t.deteccion as m (m.codigo)}<option value={m.codigo}>{m.nombre}</option>{/each}
          </select>
        </label>
      </div>
    </fieldset>
  {/await}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div><button class="btn primario" disabled={form.ocupado}>Terminar</button></div>
</form>

<style>
  .cierre {
    display: grid;
    gap: 12px;
  }
  h2 {
    margin: 0;
  }
  fieldset {
    min-width: 0;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    display: grid;
    gap: 12px;
    padding: 12px;
  }
</style>
