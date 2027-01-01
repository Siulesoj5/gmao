<script lang="ts">
  import { untrack } from 'svelte';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros } from '#lib/ui/formato.ts';
  import PaginaFormulario from '#lib/ui/PaginaFormulario.svelte';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { CLASES_LINEA, type LineaTrabajo, type Trabajo } from './trabajos.ts';

  /** El presupuesto de un trabajo: nuevo, o su versión siguiente. */
  let {
    trabajo = null,
    orden = 0,
    alGuardar,
    alCancelar,
  }: { trabajo?: Trabajo | null; orden?: number; alGuardar: (id: number) => void; alCancelar: () => void } = $props();
  const t = untrack(() => trabajo);
  const sesion = leerSesion();
  const v = t?.versiones[0];
  const cambia = t?.versiones.some((x) => x.estado !== 'borrador') ?? false;

  type Linea = {
    clase: LineaTrabajo['clase'];
    capitulo: string;
    concepto: string;
    unidad_obra_id: number;
    oferta_id: number;
    cantidad: number | null;
    unidad: string;
    precio: number | null;
  };
  const nueva = (clase: Linea['clase'], capitulo = ''): Linea => ({
    ...{ clase, capitulo, concepto: '', unidad_obra_id: 0, oferta_id: 0, cantidad: clase === 'oferta' ? 1 : null },
    ...{ unidad: clase === 'mano_obra' ? 'h' : 'ud', precio: null },
  });
  let nombre = $state(t?.nombre ?? '');
  let orden_id = $state(t?.orden_id ?? untrack(() => orden));
  let activo_id = $state(t?.activo_id ?? 0);
  let lineas = $state<Linea[]>(
    v?.lineas.map((l) => ({ ...l, unidad_obra_id: l.unidad_obra_id ?? 0, oferta_id: l.oferta_id ?? 0 })) ?? [],
  );
  let descuento = $state<number | null>(v?.descuento || null);
  let indirectos = $state<number | null>(v?.indirectos || null);
  let imprevistos = $state<number | null>(v?.imprevistos || null);
  let margen = $state<number | null>(v?.margen || null);
  let impuesto = $state<number | null>(v?.impuesto || null);
  let motivo = $state(v?.estado === 'borrador' ? v.motivo : '');
  let mas = $state('');
  let gama = $state(0);
  let unidades = $state.raw<Respuesta<'/api/costes/unidades'>>([]);
  let gamas = $state.raw<Respuesta<'/api/gamas'>>([]);
  let activos = $state.raw<Respuesta<'/api/activos'>>([]);
  let ofertas = $state.raw<Respuesta<'/api/costes/trabajos/sugerencias'>['ofertas']>([]);
  const form = new EstadoForm();
  void api('GET', '/api/costes/unidades')
    .then((l) => (unidades = l.filter((x) => x.activo && x.version !== null)))
    .catch(() => {});
  void api('GET', '/api/activos')
    .then((l) => (activos = l))
    .catch(() => {});
  if (sesion.puede('preventivo.ver'))
    void api('GET', '/api/gamas')
      .then((l) => (gamas = l.filter((g) => g.activo)))
      .catch(() => {});
  function traerOrden(id: number) {
    [orden_id, ofertas] = [id, []];
    if (!id) return;
    void api('GET', '/api/costes/trabajos/sugerencias', { query: { orden_id: id } })
      .then((r) => (ofertas = r.ofertas))
      .catch(() => {});
    if (!nombre)
      void api('GET', '/api/ordenes/{id}', { params: { id } })
        .then((o) => (nombre ||= o.titulo))
        .catch(() => {});
  }
  untrack(() => traerOrden(orden_id));
  const precio = (l: Linea): number | null =>
    l.clase === 'unidad'
      ? (unidades.find((x) => x.id === l.unidad_obra_id)?.precio ?? l.precio)
      : l.clase === 'oferta'
        ? (ofertas.find((x) => x.id === l.oferta_id)?.importe ?? l.precio)
        : l.precio;
  const suma = $derived(lineas.reduce((s, l) => s + (l.cantidad ?? 0) * (precio(l) ?? 0), 0));
  const capitulo = () => lineas.at(-1)?.capitulo ?? '';

  async function traerGama() {
    const id = gama;
    gama = 0;
    if (!id) return;
    const r = await api('GET', '/api/costes/trabajos/sugerencias', { query: { gama_id: id } });
    if (!r.lineas.length) return avisos.show('Esa gama no dice ni horas ni repuestos');
    const cap = gamas.find((g) => g.id === id)?.nombre ?? '';
    lineas.push(...r.lineas.map((l) => ({ ...nueva(l.clase, cap.slice(0, 100)), ...l })));
  }
  function enviar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      if (!lineas.length) return void (form.error = 'Añade al menos una línea');
      const version = {
        lineas: lineas.map((l) => ({
          ...{ clase: l.clase, capitulo: l.capitulo.trim(), concepto: l.concepto.trim(), unidad: l.unidad.trim() },
          ...{ unidad_obra_id: l.unidad_obra_id || null, oferta_id: l.oferta_id || null, precio: l.precio },
          cantidad: l.cantidad ?? 0,
        })),
        ...{ descuento: descuento ?? 0, indirectos: indirectos ?? 0, imprevistos: imprevistos ?? 0 },
        ...{ margen: margen ?? 0, impuesto: impuesto ?? 0, motivo: motivo.trim() },
      };
      const destino = { nombre: nombre.trim(), activo_id: activo_id || null, orden_id: orden_id || null };
      if (t) {
        const params = { id: t.id };
        await api('PUT', '/api/costes/trabajos/{id}/borrador', { params, body: version });
        await api('PUT', '/api/costes/trabajos/{id}', { params, body: destino });
        avisos.ok('Guardado');
        return alGuardar(t.id);
      }
      const { id } = await api('POST', '/api/costes/trabajos', { body: { ...destino, ...version } });
      avisos.ok('Presupuesto guardado');
      alGuardar(id);
    });
  }
</script>

<PaginaFormulario
  icono="costes"
  seccion={t ? undefined : 'Presupuestos de trabajos'}
  titulo={t ? `Cambiar ${t.nombre}` : 'Nuevo presupuesto'}
  accion="Guardar"
  ocupado={form.ocupado}
  error={form.error}
  onsubmit={enviar}
  {alCancelar}
>
  {#snippet cabeza()}
    <input
      class="nombre-ficha"
      required
      maxlength="160"
      placeholder="Qué trabajo es"
      aria-label="Qué trabajo es"
      bind:value={nombre}
    />
  {/snippet}
  <h2 class="doc-seccion"><Icono nombre="list-checks" tamano={17} />Lo que lleva</h2>
  <datalist id="capitulos">
    {#each [...new Set(lineas.map((l) => l.capitulo).filter(Boolean))] as x (x)}<option value={x}></option>{/each}
  </datalist>
  {#each lineas as l, i (l)}
    <fieldset>
      <legend>{CLASES_LINEA[l.clase]}</legend>
      <div class="fila">
        {#if l.clase === 'unidad'}
          <select class="largo" aria-label="Unidad de obra" required bind:value={l.unidad_obra_id}>
            <option value={0} disabled>Elige…</option>
            {#each unidades as x (x.id)}
              <option value={x.id}>{x.codigo} · {x.nombre} ({euros(x.precio)} por {x.unidad})</option>
            {/each}
          </select>
        {:else if l.clase === 'oferta'}
          <select class="largo" aria-label="Oferta" required bind:value={l.oferta_id}>
            <option value={0} disabled>Elige…</option>
            {#each ofertas as x (x.id)}<option value={x.id}>{x.proveedor}, {euros(x.importe)}</option>{/each}
          </select>
        {:else}
          <input
            class="largo"
            required
            maxlength="200"
            placeholder="Qué es"
            aria-label="Qué es"
            bind:value={l.concepto}
          />
        {/if}
        <input
          class="capitulo"
          maxlength="100"
          list="capitulos"
          placeholder="Capítulo"
          aria-label="Capítulo"
          bind:value={l.capitulo}
        />
      </div>
      <div class="fila">
        {#if l.clase !== 'oferta'}
          <label>
            {l.clase === 'mano_obra' ? 'Horas' : 'Cantidad'}
            <input class="corto" type="number" required min="0" step="any" bind:value={l.cantidad} />
          </label>
        {/if}
        {#if l.clase !== 'unidad' && l.clase !== 'oferta'}
          {#if l.clase !== 'mano_obra'}
            <label>Unidad<input class="corto" required maxlength="20" bind:value={l.unidad} /></label>
          {/if}
          <label>
            Precio (€)
            <input class="corto" type="number" min="0" step="any" placeholder="Falta" bind:value={l.precio} />
          </label>
        {/if}
        <strong class="importe">{precio(l) === null ? '' : euros((l.cantidad ?? 0) * precio(l)!)}</strong>
        <button class="btn sutil" type="button" onclick={() => lineas.splice(i, 1)}>Quitar</button>
      </div>
    </fieldset>
  {/each}
  <div class="fila">
    <select
      class="mas"
      aria-label="Añadir una línea"
      bind:value={mas}
      onchange={() => {
        if (mas) lineas.push(nueva(mas as Linea['clase'], capitulo()));
        mas = '';
      }}
    >
      <option value="">Añadir…</option>
      {#each Object.entries(CLASES_LINEA) as [k, n] (k)}
        {#if (k !== 'unidad' || unidades.length) && (k !== 'oferta' || ofertas.length)}<option value={k}>
            {n}
          </option>{/if}
      {/each}
    </select>
    {#if gamas.length}
      <select class="mas" aria-label="Traer lo que lleva una gama" bind:value={gama} onchange={() => void traerGama()}>
        <option value={0}>Traer lo de una gama…</option>
        {#each gamas as g (g.id)}<option value={g.id}>{g.codigo} · {g.nombre}</option>{/each}
      </select>
    {/if}
  </div>
  <p>Suma: <strong>{euros(suma)}</strong></p>
  {#snippet lado()}
    <h2 class="doc-seccion"><Icono nombre="sliders-horizontal" tamano={17} />Datos</h2>
    <div class="hoja-campos">
      {#if orden_id}
        <div class="campo">
          <span><Icono nombre="ordenes" tamano={16} />Orden</span><span class="fila">
            {orden_id}
            {#if !lineas.some((l) => l.clase === 'oferta')}
              <button class="btn sutil" type="button" onclick={() => traerOrden(0)}>Quitar</button>
            {/if}
          </span>
        </div>
      {:else}
        <label class="campo">
          <span><Icono nombre="activos" tamano={16} />Máquina</span>
          <select bind:value={activo_id}>
            <option value={0}>Ninguna</option>
            {#each activos as a (a.id)}<option value={a.id}>{a.codigo} · {a.nombre}</option>{/each}
          </select>
        </label>
        <label class="campo">
          <span><Icono nombre="ordenes" tamano={16} />Número de orden</span>
          <input
            type="number"
            min="1"
            step="1"
            placeholder="Aún no tiene"
            onchange={(e) => traerOrden(Number(e.currentTarget.value) || 0)}
          />
        </label>
      {/if}
      <label class="campo">
        <span>Descuento (%)</span>
        <input type="number" min="0" max="100" step="any" placeholder="0" bind:value={descuento} />
      </label>
      <label class="campo">
        <span>Gastos indirectos (%)</span>
        <input type="number" min="0" step="any" placeholder="0" bind:value={indirectos} />
      </label>
      <label class="campo">
        <span>Imprevistos (%)</span>
        <input type="number" min="0" step="any" placeholder="0" bind:value={imprevistos} />
      </label>
      <label class="campo">
        <span>Margen (%)</span>
        <input type="number" min="0" step="any" placeholder="0" bind:value={margen} />
        <small class="muted">Solo si es para un cliente. No cuenta como coste.</small>
      </label>
      <label class="campo">
        <span>Impuestos (%)</span>
        <input type="number" min="0" max="100" step="any" placeholder="0" bind:value={impuesto} />
      </label>
      {#if cambia}
        <label class="campo">
          <span><Icono nombre="pencil" tamano={16} />Por qué se cambia</span>
          <input required maxlength="300" bind:value={motivo} />
        </label>
      {/if}
    </div>
  {/snippet}
</PaginaFormulario>

<style>
  fieldset {
    display: grid;
    gap: 8px;
    min-width: 0;
    margin: 0 0 12px;
    padding: 8px 12px 12px;
    border: 1px solid var(--border);
    border-radius: 8px;
  }
  legend {
    padding: 0 4px;
    font-weight: 600;
  }
  .fila {
    min-width: 0;
    flex-wrap: wrap;
    align-items: flex-end;
  }
  .fila label {
    display: grid;
    gap: 4px;
  }
  .largo {
    flex: 2 1 240px;
    min-width: 0;
    max-width: 100%;
  }
  .capitulo {
    flex: 1 1 140px;
    min-width: 0;
  }
  .corto {
    width: 120px;
  }
  .importe {
    margin-left: auto;
    padding-bottom: 8px;
  }
  .mas {
    width: auto;
    max-width: 100%;
  }
</style>
