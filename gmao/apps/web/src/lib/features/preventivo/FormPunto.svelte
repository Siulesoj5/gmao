<script lang="ts">
  import { untrack } from 'svelte';
  import { api, type Esquema } from '#lib/api/client.ts';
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
  let frecuencia_dias = $state<number | null>(p?.frecuencia_dias ?? 30);
  let antelacion_dias = $state<number | null>(p?.antelacion_dias ?? 14);
  let especialidad = $state(p?.especialidad ?? '');
  let instrucciones = $state(p?.instrucciones ?? '');
  let activo = $state(p ? Boolean(p.activo) : true);
  const form = new EstadoForm();

  const activos = api('GET', '/api/activos');
  const taxonomia = api('GET', '/api/taxonomia');
  const magnitudes = api('GET', '/api/maestros/{lista}', { params: { lista: 'magnitudes' } });
  const especialidades = api('GET', '/api/maestros/{lista}', { params: { lista: 'especialidades' } });

  const cuerpo = () => ({
    nombre: nombre.trim(),
    magnitud,
    elemento_id: elemento_id || null,
    sentido,
    valor_alerta,
    valor_alarma: valor_alarma ?? 0,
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
        await api('PUT', '/api/puntos/{id}', { params: { id: p.id }, body });
        avisos.hecho(
          'Punto de medida guardado',
          () => api('PUT', '/api/puntos/{id}', { params: { id: p.id }, body: antes }),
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

<form class="formulario" onsubmit={enviar}>
  <h2>{p ? 'Cambiar el punto de medida' : 'Nuevo punto de medida'}</h2>
  <div class="rejilla">
    {#if !p && activoFijo === null}
      <label class="campo">
        <span>Máquina</span>
        <select required bind:value={activo_id} onchange={() => (elemento_id = 0)}>
          <option value={0} disabled>Elige…</option>
          {#await activos then lista}
            {#each lista as a (a.id)}<option value={a.id}>{a.codigo} · {a.nombre}</option>{/each}
          {/await}
        </select>
      </label>
    {/if}
    <label class="campo">
      <span>Qué se mide</span>
      <input required maxlength="120" placeholder="Vibración del rodamiento lado acoplamiento" bind:value={nombre} />
    </label>
    {#await Promise.all([activos, taxonomia]) then [lista, t]}
      {@const claseId = lista.find((a) => a.id === activo_id)?.clase_id ?? null}
      {@const clase = t.clases.find((c) => c.id === claseId)}
      <label class="campo">
        <span>Elemento</span>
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
      <span>Magnitud</span>
      <select required bind:value={magnitud}>
        <option value="" disabled>Elige…</option>
        {#await magnitudes then m}
          {#each m.filas.filter((x) => x.activo || x.codigo === magnitud) as x (x.codigo)}
            <option value={x.codigo}>{x.nombre} ({x.detalle})</option>
          {/each}
        {/await}
      </select>
    </label>
    <label class="campo">
      <span>Empeora cuando</span>
      <select bind:value={sentido}>
        <option value="sube">Sube (vibración, temperatura…)</option>
        <option value="baja">Baja (aislamiento, presión, espesor…)</option>
      </select>
    </label>
    <label class="campo">
      <span>Valor de alerta</span>
      <input type="number" step="any" bind:value={valor_alerta} />
    </label>
    <label class="campo">
      <span>Valor de alarma</span>
      <input type="number" step="any" required bind:value={valor_alarma} />
    </label>
    <label class="campo">
      <span>Medir cada (días)</span>
      <input type="number" min="1" max="3650" required bind:value={frecuencia_dias} />
    </label>
    <label class="campo">
      <span>Avisar con antelación (días)</span>
      <input type="number" min="0" max="3650" required bind:value={antelacion_dias} />
    </label>
    <label class="campo">
      <span>Especialidad</span>
      <select bind:value={especialidad}>
        <option value="">Cualquiera</option>
        {#await especialidades then m}
          {#each m.filas.filter((x) => x.activo || x.codigo === especialidad) as x (x.codigo)}
            <option value={x.codigo}>{x.nombre}</option>
          {/each}
        {/await}
      </select>
    </label>
  </div>
  <label class="campo">
    <span>Cómo medir (instrumento, posición, condiciones de la máquina)</span>
    <textarea bind:value={instrucciones}></textarea>
  </label>
  {#if p}<label class="fila"><input type="checkbox" bind:checked={activo} /> En uso</label>{/if}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>{p ? 'Guardar' : 'Crear'}</button>
    <button class="btn sutil" type="button" onclick={alCancelar}>Cancelar</button>
  </div>
</form>
