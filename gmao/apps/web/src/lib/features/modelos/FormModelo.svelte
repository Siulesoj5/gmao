<script lang="ts">
  import { untrack } from 'svelte';
  import { api, type Esquema, type Respuesta } from '#lib/api/client.ts';
  import SelectorRepuesto from '#lib/features/almacen/SelectorRepuesto.svelte';
  import SelectorMaestro from '#lib/features/maestros/SelectorMaestro.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import CampoMarca from '#lib/features/maestros/CampoMarca.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import Interruptor from '#lib/ui/Interruptor.svelte';
  import PaginaFormulario from '#lib/ui/PaginaFormulario.svelte';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { ORIGENES } from '#lib/features/preventivo/planes.ts';
  import { type DatoTecnico, TECNICOS } from './tecnicos.ts';

  /**
   * Alta o cambio de un modelo de máquina: el fabricante, la clase, los datos técnicos y los repuestos y planes que
   * tendrán las máquinas nuevas de ese modelo. Quien no ve el almacén o el preventivo no cambia esa parte.
   */
  type Detalle = Respuesta<'/api/modelos/{id}'>;
  let {
    modelo = null,
    inicial,
    alGuardar,
    alCancelar,
  }: {
    modelo?: Detalle | null;
    /** Con qué empieza uno nuevo (lo escrito a mano en las máquinas). */
    inicial?: { fabricante: string; nombre: string; clase_id: number | null } | null;
    alGuardar: (id: number) => void;
    alCancelar: () => void;
  } = $props();

  const m = untrack(() => modelo);
  const antes = untrack(() => modelo ?? inicial);
  const sesion = leerSesion();
  const conRepuestos = sesion.puede('almacen.ver') && sesion.tieneModulo('almacen');
  const conPlanes = sesion.puede('preventivo.ver') && sesion.tieneModulo('preventivo');

  let fabricante = $state(antes?.fabricante ?? '');
  let nombre = $state(antes?.nombre ?? '');
  let clase_id = $state<number | ''>(antes?.clase_id ?? '');
  let tecnicos = $state(
    Object.fromEntries(TECNICOS.map((t) => [t.clave, m?.[t.clave] ?? null])) as Record<DatoTecnico, number | null>,
  );
  let notas = $state(m?.notas ?? '');
  let activo = $state(m ? Boolean(m.activo) : true);
  let lineas = $state(m?.repuestos?.map((r) => ({ repuesto_id: r.repuesto_id, cantidad: r.cantidad })) ?? []);
  let planes = $state(
    m?.planes?.map((p) => ({
      titulo: p.titulo,
      instrucciones: p.instrucciones,
      especialidad: p.especialidad,
      frecuencia_tipo: p.frecuencia_tipo,
      frecuencia_valor: p.frecuencia_valor as number | null,
      gama_id: p.gama_id ?? 0,
      id: p.id as number | null,
      cada_horas: p.cada_horas,
      fija: p.fija === 1,
      antelacion_dias: p.antelacion_dias as number | null,
      margen_dias: p.margen_dias as number | null,
      origen: p.origen,
      evita: p.evita,
    })) ?? [],
  );
  const form = new EstadoForm();

  let clases = $state.raw<Respuesta<'/api/taxonomia'>['clases']>([]);
  void api('GET', '/api/taxonomia')
    .then((t) => (clases = t.clases))
    .catch(() => undefined);
  let fabricantes = $state.raw<string[]>([]);
  void api('GET', '/api/activos')
    .then((l) => (fabricantes = [...new Set(l.map((x) => x.fabricante).filter(Boolean))].sort()))
    .catch(() => undefined);
  let repuestos = $state.raw<Esquema<'Repuesto'>[]>([]);
  if (conRepuestos)
    void api('GET', '/api/almacen/repuestos')
      .then((l) => (repuestos = l))
      .catch(() => undefined);
  let gamas = $state.raw<Respuesta<'/api/gamas'>>([]);
  if (conPlanes)
    void api('GET', '/api/gamas')
      .then((l) => (gamas = l))
      .catch(() => undefined);

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    if (!clase_id) return;
    const clase = clase_id;
    void form.run(async () => {
      const body = {
        fabricante: fabricante.trim(),
        nombre: nombre.trim(),
        clase_id: clase,
        ...tecnicos,
        notas,
        activo,
        ...(conRepuestos ? { repuestos: lineas.filter((l) => l.repuesto_id) } : {}),
        ...(conPlanes
          ? {
              planes: planes
                .filter((p) => p.titulo.trim())
                .map(({ id, ...p }) => ({
                  ...p,
                  ...(id === null ? {} : { id }),
                  frecuencia_valor: p.frecuencia_valor ?? 0,
                  gama_id: p.gama_id || null,
                  fija: p.fija ? (1 as const) : (0 as const),
                  antelacion_dias: p.antelacion_dias ?? 0,
                  margen_dias: p.margen_dias ?? 0,
                })),
            }
          : {}),
      };
      let id = m?.id ?? 0;
      if (m) await api('PUT', '/api/modelos/{id}', { params: { id }, body });
      else id = (await api('POST', '/api/modelos', { body })).id;
      avisos.ok('Modelo guardado');
      alGuardar(id);
    });
  }
</script>

<PaginaFormulario
  icono="blocks"
  seccion={m ? undefined : 'Modelos de máquina'}
  titulo={m ? 'Cambiar el modelo' : 'Nuevo modelo'}
  accion="Guardar modelo"
  ocupado={form.ocupado}
  error={form.error}
  onsubmit={guardar}
  {alCancelar}
>
  {#snippet cabeza()}
    <input
      class="nombre-ficha"
      required
      maxlength="120"
      placeholder="Nombre del modelo"
      aria-label="Nombre del modelo"
      bind:value={nombre}
    />
  {/snippet}
  <h2 class="doc-seccion"><Icono nombre="tag" tamano={17} />Identificación</h2>
  <label class="campo">
    <span><Icono nombre="factory" tamano={16} />Fabricante</span><CampoMarca
      placeholder="Obligatorio"
      required
      maxlength={120}
      opciones={fabricantes}
      bind:valor={fabricante}
    />
  </label>
  <label class="campo">
    <span><Icono nombre="shapes" tamano={16} />Clase de equipo</span>
    <select required bind:value={clase_id}>
      <option value="">Elige la clase</option>
      {#each clases.filter((c) => c.activo || c.id === clase_id) as c (c.id)}
        <option value={c.id}>{c.nombre}</option>
      {/each}
    </select>
  </label>

  {#if conRepuestos}
    <h2 class="doc-seccion">
      <Icono nombre="package" tamano={17} />Repuestos que lleva <span class="n">{lineas.length}</span>
    </h2>
    {#each lineas as l, i (i)}
      <div class="fila">
        <SelectorRepuesto bind:valor={l.repuesto_id} bind:lista={repuestos} quitar={lineas.map((x) => x.repuesto_id)} />
        <input
          class="corto"
          type="number"
          min="0.001"
          step="any"
          required
          aria-label="Cantidad"
          bind:value={l.cantidad}
        />
        <button class="btn sutil" type="button" onclick={() => lineas.splice(i, 1)}>Quitar</button>
      </div>
    {/each}
    <div>
      <button class="btn sutil" type="button" onclick={() => lineas.push({ repuesto_id: 0, cantidad: 1 })}>
        <Icono nombre="plus" tamano={15} />Añadir repuesto
      </button>
    </div>
  {/if}

  {#if conPlanes}
    <h2 class="doc-seccion">
      <Icono nombre="planes" tamano={17} />Planes de mantenimiento <span class="n">{planes.length}</span>
    </h2>
    {#each planes as p, i (i)}
      <fieldset class="plan">
        <legend class="oculto">Plan {i + 1}</legend>
        <div class="fila">
          <input
            class="texto"
            required
            maxlength="160"
            placeholder="Qué se hace"
            aria-label="Qué se hace"
            bind:value={p.titulo}
          />
          <span>cada</span>
          <input
            class="corto"
            type="number"
            min="1"
            step="1"
            required
            aria-label="Cada cuánto"
            bind:value={p.frecuencia_valor}
          />
          <select aria-label="Unidad de la frecuencia" bind:value={p.frecuencia_tipo}>
            <option value="dias">días</option>
            <option value="meses">meses</option>
            <option value="horas">horas de uso</option>
          </select>
          <button class="btn sutil" type="button" onclick={() => planes.splice(i, 1)}>Quitar</button>
        </div>
        <div class="fila">
          <select aria-label="Gama de trabajo" bind:value={p.gama_id}>
            <option value={0}>Sin gama de trabajo</option>
            {#each gamas.filter((g) => g.activo || g.id === p.gama_id) as g (g.id)}
              <option value={g.id}>{g.codigo} · {g.nombre}</option>
            {/each}
          </select>
          <SelectorMaestro
            lista="especialidades"
            etiqueta="Especialidad"
            vacio="Cualquier especialidad"
            bind:valor={p.especialidad}
          />
        </div>
        <details>
          <summary>Más detalles</summary>
          <div class="fila mas">
            {#if p.frecuencia_tipo !== 'horas'}
              <label>
                O cada tantas horas
                <input class="corto" type="number" min="1" step="any" placeholder="No" bind:value={p.cada_horas} />
              </label>
              <label>
                La siguiente cuenta
                <select bind:value={p.fija}>
                  <option value={false}>desde que se hace</option>
                  <option value={true}>desde el día que tocaba</option>
                </select>
              </label>
              <label>
                Días de antelación
                <input class="corto" type="number" min="0" max="180" step="1" bind:value={p.antelacion_dias} />
              </label>
            {/if}
            <label>
              Días de margen
              <input class="corto" type="number" min="0" max="180" step="1" bind:value={p.margen_dias} />
            </label>
            <label>
              De dónde sale
              <select bind:value={p.origen}>
                {#each Object.entries(ORIGENES) as [v, n] (v)}<option value={v}>{n}</option>{/each}
              </select>
            </label>
          </div>
          <label>Qué evita<input maxlength="300" bind:value={p.evita} /></label>
          <label>Instrucciones<textarea rows="2" maxlength="4000" bind:value={p.instrucciones}></textarea></label>
        </details>
      </fieldset>
    {/each}
    <div>
      <button
        class="btn sutil"
        type="button"
        onclick={() =>
          planes.push({
            titulo: '',
            instrucciones: '',
            especialidad: '',
            frecuencia_tipo: 'meses',
            frecuencia_valor: null,
            gama_id: 0,
            id: null,
            cada_horas: null,
            fija: false,
            antelacion_dias: 0,
            margen_dias: 0,
            origen: '',
            evita: '',
          })}
      >
        <Icono nombre="plus" tamano={15} />Añadir plan
      </button>
    </div>
  {/if}

  {#snippet lado()}
    <h2 class="doc-seccion"><Icono nombre="sliders-horizontal" tamano={17} />Datos técnicos</h2>
    <div class="hoja-campos">
      {#each TECNICOS as t (t.clave)}
        <label class="campo">
          <span>{t.nombre} ({t.unidad})</span>
          <input placeholder="Añadir" type="number" min="0" step="any" bind:value={tecnicos[t.clave]} />
        </label>
      {/each}
      {#if m}
        <div class="campo">
          <span>En uso</span><Interruptor bind:marcado={activo} texto={activo ? 'Sí' : 'No'} etiqueta="En uso" />
        </div>
      {/if}
    </div>
    <h2 class="doc-seccion"><Icono nombre="file-text" tamano={17} />Notas</h2>
    <textarea aria-label="Notas" placeholder="Lo que convenga saber" maxlength="2000" rows="4" bind:value={notas}
    ></textarea>
  {/snippet}
</PaginaFormulario>

<style>
  .corto {
    width: 90px;
  }
  .texto {
    flex: 1 1 240px;
  }
  .plan {
    display: grid;
    gap: 8px;
    border: 0;
    border-bottom: 1px solid var(--border);
    margin: 0;
    padding: 0 0 12px;
  }
  details[open] summary {
    margin-bottom: 8px;
  }
  details label {
    display: grid;
    gap: 4px;
    margin-bottom: 8px;
  }
  .plan .fila {
    flex-wrap: wrap;
  }
  .oculto {
    position: absolute;
    clip-path: inset(50%);
  }
</style>
