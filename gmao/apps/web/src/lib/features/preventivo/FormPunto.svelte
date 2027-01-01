<script lang="ts">
  import PaginaFormulario from '#lib/ui/PaginaFormulario.svelte';
  import Interruptor from '#lib/ui/Interruptor.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { untrack } from 'svelte';
  import { api, type Esquema } from '#lib/api/client.ts';
  import SelectorMaestro from '#lib/features/maestros/SelectorMaestro.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Alta o cambio de un punto de medida del mantenimiento basado en la condición (UNE-EN 13306:2018, 7.4). Los
   * umbrales los fija quien conoce la máquina: el de alerta avisa y el de alarma pide la intervención (ISO
   * 17359:2018). La antelación es cuántos días antes de que la tendencia llegue a la alarma se crea la orden
   * predictiva (UNE-EN 13306:2018, 7.5).
   */
  let {
    punto = null,
    activoFijo = null,
    alGuardar,
    alCancelar,
  }: {
    punto?: Esquema<'PuntoMedida'> | null;
    activoFijo?: number | null;
    alGuardar: (id: number) => void;
    alCancelar: () => void;
  } = $props();

  const p = untrack(() => punto);
  let activo_id = $state(p?.activo_id ?? untrack(() => activoFijo) ?? 0);
  let elemento_id = $state(p?.elemento_id ?? 0);
  let nombre = $state(p?.nombre ?? '');
  let magnitud = $state(p?.magnitud ?? '');
  let sentido = $state<'sube' | 'baja'>(p?.sentido ?? 'sube');
  let valor_alerta = $state<number | null>(p?.valor_alerta ?? null);
  let valor_alarma = $state<number | null>(p?.valor_alarma ?? null);
  /** También es malo por el otro lado: una presión que ni suba ni baje. */
  let alerta_contraria = $state<number | null>(p?.alerta_contraria ?? null);
  let alarma_contraria = $state<number | null>(p?.alarma_contraria ?? null);
  let dosLados = $state((p?.alarma_contraria ?? null) !== null);
  let muestras = $state(p?.muestras ?? 1);
  let frecuencia_dias = $state<number | null>(p?.frecuencia_dias ?? 30);
  let antelacion_dias = $state<number | null>(p?.antelacion_dias ?? 14);
  let especialidad = $state(p?.especialidad ?? '');
  let instrucciones = $state(p?.instrucciones ?? '');
  let activo = $state(p ? Boolean(p.activo) : true);
  /** Por qué cambian los límites: lo que ya se midió se sigue juzgando con los de antes. */
  let motivo = $state('');
  const cambian = $derived(
    p !== null &&
      (sentido !== p.sentido ||
        valor_alerta !== p.valor_alerta ||
        valor_alarma !== p.valor_alarma ||
        (dosLados ? alerta_contraria : null) !== p.alerta_contraria ||
        (dosLados ? alarma_contraria : null) !== p.alarma_contraria),
  );
  const form = new EstadoForm();

  const activos = api('GET', '/api/activos');
  const taxonomia = api('GET', '/api/taxonomia');

  const cuerpo = () => ({
    nombre: nombre.trim(),
    magnitud,
    elemento_id: elemento_id || null,
    sentido,
    valor_alerta,
    valor_alarma: valor_alarma ?? 0,
    alerta_contraria: dosLados ? alerta_contraria : null,
    alarma_contraria: dosLados ? alarma_contraria : null,
    muestras,
    frecuencia_dias: frecuencia_dias ?? 30,
    antelacion_dias: antelacion_dias ?? 14,
    especialidad,
    instrucciones,
    activo,
  });
  /** Lo que había al abrir el formulario, para poder deshacer. */
  const antes = cuerpo();

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    const recargar = alGuardar;
    void form.run(async () => {
      const body = cuerpo();
      if (p) {
        await api('PUT', '/api/puntos/{id}', { params: { id: p.id }, body: { ...body, motivo: motivo.trim() } });
        avisos.hecho(
          'Punto de medida guardado',
          () =>
            api('PUT', '/api/puntos/{id}', { params: { id: p.id }, body: { ...antes, motivo: 'Deshacer el cambio' } }),
          () => recargar(p.id),
        );
        alGuardar(p.id);
      } else {
        const { id } = await api('POST', '/api/puntos', { body: { ...body, activo_id } });
        avisos.ok('Punto de medida creado');
        alGuardar(id);
      }
    });
  }
</script>

<PaginaFormulario
  icono="ruler"
  seccion={p || activoFijo !== null ? undefined : 'Planes de mantenimiento'}
  titulo={p ? 'Cambiar el punto de medida' : 'Nuevo punto de medida'}
  accion={p ? 'Guardar' : 'Crear'}
  ocupado={form.ocupado}
  error={form.error}
  onsubmit={enviar}
  {alCancelar}
>
  {#snippet cabeza()}
    <input
      class="nombre-ficha"
      required
      maxlength="120"
      placeholder="Qué se mide: vibración del rodamiento…"
      aria-label="Qué se mide"
      bind:value={nombre}
    />
  {/snippet}
  <h2 class="doc-seccion"><Icono nombre="ruler" tamano={17} />Medida</h2>
  {#if !p && activoFijo === null}
    <label class="campo">
      <span><Icono nombre="activos" tamano={16} />Máquina</span>
      <select required bind:value={activo_id} onchange={() => (elemento_id = 0)}>
        <option value={0} disabled>Elige…</option>
        {#await activos then lista}
          {#each lista as a (a.id)}<option value={a.id}>{a.codigo} · {a.nombre}</option>{/each}
        {/await}
      </select>
    </label>
  {/if}
  {#await Promise.all([activos, taxonomia]) then [lista, t]}
    {@const claseId = lista.find((a) => a.id === activo_id)?.clase_id ?? null}
    {@const clase = t.clases.find((c) => c.id === claseId)}
    <label class="campo">
      <span><Icono nombre="list-tree" tamano={16} />Elemento</span>
      <select bind:value={elemento_id} disabled={!clase}>
        <option value={0}>{clase ? 'Toda la máquina' : 'La máquina no tiene tipo de equipo'}</option>
        {#each clase?.subunidades ?? [] as s (s.id)}
          <optgroup label={s.nombre}>
            {#each s.elementos.filter((e) => e.activo || e.id === elemento_id) as e (e.id)}
              <option value={e.id}>{e.nombre}</option>
            {/each}
          </optgroup>
        {/each}
      </select>
    </label>
  {/await}
  <label class="campo">
    <span><Icono nombre="ruler" tamano={16} />Magnitud</span>
    <SelectorMaestro lista="magnitudes" texto={(m) => `${m.nombre} (${m.detalle})`} required bind:valor={magnitud} />
  </label>
  <label class="campo">
    <span><Icono nombre="gauge" tamano={16} />Empeora cuando</span>
    <select bind:value={sentido}>
      <option value="sube">Sube (vibración, temperatura…)</option>
      <option value="baja">Baja (aislamiento, presión, espesor…)</option>
    </select>
  </label>
  <label class="campo">
    <span><Icono nombre="wrench" tamano={16} />Especialidad</span>
    <SelectorMaestro lista="especialidades" vacio="Cualquiera" bind:valor={especialidad} />
  </label>
  <label class="campo">
    <span><Icono nombre="ruler" tamano={16} />Cómo medir</span>
    <textarea placeholder="Añadir" bind:value={instrucciones}></textarea><small class="muted">
      Instrumento, posición y condiciones de la máquina.
    </small>
  </label>
  {#snippet lado()}
    <h2 class="doc-seccion"><Icono nombre="averias" tamano={17} />Límites</h2>
    <div class="hoja-campos">
      <label class="campo">
        <span><Icono nombre="averias" tamano={16} />Valor de alerta</span>
        <input placeholder="Añadir" type="number" step="any" bind:value={valor_alerta} />
      </label>
      <label class="campo">
        <span><Icono nombre="octagon-x" tamano={16} />Valor de alarma</span>
        <input placeholder="Obligatorio" type="number" step="any" required bind:value={valor_alarma} />
      </label>
      <div class="campo">
        <span><Icono nombre="gauge" tamano={16} />También es malo si {sentido === 'sube' ? 'baja' : 'sube'}</span>
        <Interruptor etiqueta="También es malo por el otro lado" bind:marcado={dosLados} />
      </div>
      {#if dosLados}
        <label class="campo">
          <span><Icono nombre="averias" tamano={16} />Alerta al {sentido === 'sube' ? 'bajar' : 'subir'}</span>
          <input placeholder="Añadir" type="number" step="any" bind:value={alerta_contraria} />
        </label>
        <label class="campo">
          <span><Icono nombre="octagon-x" tamano={16} />Alarma al {sentido === 'sube' ? 'bajar' : 'subir'}</span>
          <input placeholder="Obligatorio" type="number" step="any" required bind:value={alarma_contraria} />
        </label>
      {/if}
      <label class="campo">
        <span><Icono nombre="list-checks" tamano={16} />Crear la orden con</span>
        <select bind:value={muestras}>
          <option value={1}>La primera medida en alarma</option>
          {#each [2, 3, 4, 5] as n (n)}<option value={n}>{n} medidas seguidas en alarma</option>{/each}
        </select>
      </label>
      {#if cambian}
        <label class="campo">
          <span><Icono nombre="message-square" tamano={16} />Por qué cambian</span>
          <input placeholder="Lo dice el fabricante…" maxlength="300" bind:value={motivo} />
          <small class="muted">Lo ya medido se sigue juzgando con los límites de antes.</small>
        </label>
      {/if}
    </div>
    <h2 class="doc-seccion"><Icono nombre="calendar" tamano={17} />Cuándo</h2>
    <div class="hoja-campos">
      <label class="campo">
        <span><Icono nombre="timer" tamano={16} />Medir cada (días)</span>
        <input placeholder="Obligatorio" type="number" min="1" max="3650" required bind:value={frecuencia_dias} />
      </label>
      <label class="campo">
        <span><Icono nombre="timer" tamano={16} />Avisar antes (días)</span>
        <input placeholder="Obligatorio" type="number" min="0" max="3650" required bind:value={antelacion_dias} />
      </label>
      {#if p}
        <div class="campo">
          <span><Icono nombre="circle-play" tamano={16} />En uso</span><Interruptor
            bind:marcado={activo}
            texto={activo ? 'Sí' : 'No'}
            etiqueta="En uso"
          />
        </div>
      {/if}
    </div>
  {/snippet}
</PaginaFormulario>
