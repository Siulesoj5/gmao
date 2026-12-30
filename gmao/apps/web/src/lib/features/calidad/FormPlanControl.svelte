<script lang="ts">
  import { untrack } from 'svelte';
  import { api, type Esquema, type Respuesta } from '#lib/api/client.ts';
  import SelectorRepuesto from '#lib/features/almacen/SelectorRepuesto.svelte';
  import SelectorMaestro from '#lib/features/maestros/SelectorMaestro.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import {
    aFila,
    deFila,
    filaVacia,
    paraQue,
    type PlanControl,
    TIPOS_CARACTERISTICA,
    TIPOS_ORDEN,
    type VersionControl,
  } from './controles.ts';

  /** Un plan de control nuevo, o un cambio en uno que ya hay. */
  let {
    plan = null,
    version = null,
    alGuardar,
    alCancelar,
  }: {
    plan?: PlanControl | null;
    version?: VersionControl | null;
    alGuardar: () => void;
    alCancelar: () => void;
  } = $props();
  const v = untrack(() => version);
  const sesion = leerSesion();
  let nombre = $state('');
  let para = $state<PlanControl['para']>('trabajo');
  let donde = $state<'todas' | 'clase' | 'maquina'>('todas');
  let activo_id = $state(0);
  let clase_id = $state(0);
  let tipo_orden = $state<keyof typeof TIPOS_ORDEN | ''>('');
  let repuesto_id = $state(0);
  let repuestos = $state.raw<Esquema<'Repuesto'>[]>([]);
  let instrucciones = $state(v?.instrucciones ?? '');
  let obligatorio = $state(v?.obligatorio ?? true);
  let visto_bueno = $state(v?.visto_bueno ?? false);
  let filas = $state(v ? v.caracteristicas.map(aFila) : [filaVacia()]);
  let modo = $state(v?.muestreo.modo ?? 'todo');
  let muestras = $state<{ hasta: number | null; n: number | null; ac: number | null }[]>(
    v?.muestreo.filas.length ? v.muestreo.filas.map((f) => ({ ...f })) : [{ hasta: null, n: 5, ac: 0 }],
  );
  let clases = $state.raw<Respuesta<'/api/taxonomia'>['clases']>([]);
  const maquinas = untrack(() => plan) ? null : api('GET', '/api/activos');
  if (!untrack(() => plan)) {
    void api('GET', '/api/taxonomia').then(
      (t) => (clases = t.clases),
      () => undefined,
    );
    if (sesion.puede('almacen.ver'))
      void api('GET', '/api/almacen/repuestos').then(
        (l) => (repuestos = l),
        () => undefined,
      );
  }
  const form = new EstadoForm();

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const contenido = {
        ...{ instrucciones: instrucciones.trim(), obligatorio, visto_bueno, caracteristicas: filas.map(deFila) },
        muestreo: {
          modo,
          filas:
            modo === 'todo'
              ? []
              : (modo === 'fija' ? muestras.slice(0, 1) : muestras).map((f) => ({
                  hasta: modo === 'fija' ? null : f.hasta,
                  n: f.n ?? 0,
                  ac: f.ac ?? 0,
                })),
        },
      };
      if (plan) await api('PUT', '/api/controles/planes/{id}', { params: { id: plan.id }, body: contenido });
      else
        await api('POST', '/api/controles/planes', {
          body: {
            ...{ ...contenido, nombre: nombre.trim(), para, tipo_orden: tipo_orden || null },
            activo_id: donde === 'maquina' ? activo_id || null : null,
            clase_id: donde === 'clase' ? clase_id || null : null,
            repuesto_id: repuesto_id || null,
          },
        });
      avisos.ok('Guardado, falta aprobarlo');
      alGuardar();
    });
  }
</script>

<form class="plan" onsubmit={guardar}>
  {#if plan}
    <h2>Cambiar «{plan.nombre}»</h2>
    <p class="muted">
      {paraQue(plan)}.
      {plan.versiones.some((x) => x.estado === 'vigente')
        ? 'Lo de ahora sigue valiendo hasta que se apruebe el cambio.'
        : ''}
    </p>
  {:else}
    <h2>Nuevo plan de control</h2>
    <label>Nombre <input required maxlength="120" placeholder="Eje rectificado" bind:value={nombre} /></label>
    <label>
      Qué se controla
      <select bind:value={para}>
        <option value="trabajo">Un trabajo del taller</option>
        <option value="recepcion">Lo que llega de un pedido</option>
      </select>
    </label>
    {#if para === 'trabajo'}
      <label>
        En qué máquinas
        <select bind:value={donde}>
          <option value="todas">En todas</option>
          <option value="clase">En las de un tipo</option>
          <option value="maquina">En una</option>
        </select>
      </label>
      {#if donde === 'clase'}
        <label>
          Tipo de máquina
          <select required bind:value={clase_id}>
            {#each clases as x (x.id)}<option value={x.id}>{x.nombre}</option>{/each}
          </select>
        </label>
      {:else if donde === 'maquina'}
        <label>
          Máquina
          <select required bind:value={activo_id}>
            {#await maquinas then l}
              {#each l ?? [] as a (a.id)}<option value={a.id}>{a.codigo} · {a.nombre}</option>{/each}
            {/await}
          </select>
        </label>
      {/if}
      <label>
        En qué trabajos
        <select bind:value={tipo_orden}>
          <option value="">En todos</option>
          {#each Object.entries(TIPOS_ORDEN) as [k, n] (k)}<option value={k}>{n}</option>{/each}
        </select>
      </label>
    {:else}
      <label>
        Artículo
        <SelectorRepuesto bind:valor={repuesto_id} bind:lista={repuestos} vacio="Cualquiera que haya que revisar" />
      </label>
    {/if}
  {/if}

  <label>
    Instrucciones
    <textarea maxlength="2000" placeholder="Limpiar la pieza y dejar que se enfríe" bind:value={instrucciones}
    ></textarea>
  </label>

  <h3>Qué se comprueba</h3>
  {#each filas as f, i (i)}
    <fieldset>
      <legend>{i + 1}</legend>
      <label>Qué <input required maxlength="160" placeholder="Diámetro" bind:value={f.nombre} /></label>
      <label>
        Se apunta
        <select bind:value={f.tipo}>
          {#each Object.entries(TIPOS_CARACTERISTICA) as [k, n] (k)}<option value={k}>{n}</option>{/each}
        </select>
      </label>
      {#if f.tipo === 'numero'}
        <label>
          Qué mide
          <SelectorMaestro
            lista="magnitudes"
            texto={(m) => `${m.nombre} (${m.detalle})`}
            vacio="Otra cosa"
            bind:valor={f.magnitud}
          />
        </label>
        {#if !f.magnitud}<label>Unidad <input maxlength="20" placeholder="mm" bind:value={f.unidad} /></label>{/if}
        <label>Mínimo <input type="number" step="any" placeholder="No hay" bind:value={f.min} /></label>
        <label>Máximo <input type="number" step="any" placeholder="No hay" bind:value={f.max} /></label>
        <div class="marcas">
          <label><input type="checkbox" bind:checked={f.min_incluido} /> El mínimo justo vale</label>
          <label><input type="checkbox" bind:checked={f.max_incluido} /> El máximo justo vale</label>
          {#if f.magnitud}
            <label><input type="checkbox" bind:checked={f.exige_aparato} /> Con un aparato calibrado</label>
          {/if}
        </div>
        <label>
          Cómo se decide
          <select bind:value={f.regla}>
            <option value="simple">Vale si la medida está dentro</option>
            <option value="guarda">Dentro, contando la incertidumbre</option>
          </select>
        </label>
      {:else if f.tipo === 'lista'}
        <label>
          Respuestas posibles, separadas por comas
          <input required placeholder="Liso, Rayado, Golpeado" bind:value={f.opciones} />
        </label>
        <label>Las que valen <input required placeholder="Liso" bind:value={f.buenas} /></label>
      {/if}
      <label>
        Cómo se hace <input maxlength="300" placeholder="Con micrómetro, en tres sitios" bind:value={f.metodo} />
      </label>
      <div class="marcas">
        <label><input type="checkbox" bind:checked={f.critica} /> Si falla una vez, no vale nada</label>
      </div>
      {#if filas.length > 1}
        <button class="btn sutil" type="button" onclick={() => filas.splice(i, 1)}>Quitar</button>
      {/if}
    </fieldset>
  {/each}
  <button class="btn" type="button" disabled={filas.length >= 40} onclick={() => filas.push(filaVacia())}>
    <Icono nombre="plus" tamano={15} />Otra cosa
  </button>

  <h3>Cuántas se miran</h3>
  <label>
    De todas las que haya
    <select bind:value={modo}>
      <option value="todo">Todas</option>
      <option value="fija">Siempre el mismo número</option>
      <option value="tabla">Según cuántas haya</option>
    </select>
  </label>
  {#if modo !== 'todo'}
    {#each modo === 'fija' ? muestras.slice(0, 1) : muestras as m, i (i)}
      <div class="muestra">
        {#if modo === 'tabla'}
          <label>Hasta <input type="number" min="1" placeholder="Todas" bind:value={m.hasta} /></label>
        {/if}
        <label>Se miran <input type="number" min="1" max="200" required bind:value={m.n} /></label>
        <label>Malas que se admiten <input type="number" min="0" max="199" required bind:value={m.ac} /></label>
      </div>
    {/each}
    {#if modo === 'tabla'}
      <div class="fila">
        <button
          class="btn"
          type="button"
          disabled={muestras.length >= 20}
          onclick={() => muestras.push({ hasta: null, n: null, ac: 0 })}
        >
          Otra cantidad
        </button>
        {#if muestras.length > 1}
          <button class="btn sutil" type="button" onclick={() => muestras.pop()}>Quitar la última</button>
        {/if}
      </div>
      <p class="muted">Si sigues una norma de muestreo, copia aquí los números de tu ejemplar.</p>
    {/if}
  {/if}

  <h3>Qué pasa después</h3>
  <label class="marca">
    <input type="checkbox" bind:checked={obligatorio} />
    {(plan?.para ?? para) === 'trabajo'
      ? 'Sin este control no se termina la orden'
      : 'Sin este control no entra en el almacén'}
  </label>
  <label class="marca">
    <input type="checkbox" bind:checked={visto_bueno} /> Aunque salga bien, tiene que darlo por bueno otra persona
  </label>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>Guardar</button>
    <button class="btn sutil" type="button" onclick={alCancelar}>Cancelar</button>
  </div>
</form>

<style>
  .plan {
    display: grid;
    gap: 14px;
    max-width: 680px;
  }
  .plan label:not(:has(> input[type='checkbox'])) {
    display: grid;
    gap: 4px;
  }
  .plan > .btn,
  fieldset > .btn {
    justify-self: start;
  }
  h2,
  h3 {
    margin: 6px 0 0;
  }
  fieldset > label {
    min-width: 0;
  }
  fieldset select {
    width: 100%;
    min-width: 0;
  }
  fieldset {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 10px 16px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 12px;
    min-width: 0;
  }
  .marcas {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 16px;
    grid-column: 1 / -1;
  }
  .muestra {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 16px;
  }
</style>
