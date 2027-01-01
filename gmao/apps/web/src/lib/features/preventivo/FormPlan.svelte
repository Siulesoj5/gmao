<script lang="ts">
  import { untrack } from 'svelte';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import SelectorMaestro from '#lib/features/maestros/SelectorMaestro.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import SelectorProveedor from '#lib/features/proveedores/SelectorProveedor.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import PaginaFormulario from '#lib/ui/PaginaFormulario.svelte';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { cuerpoDe, EMISIONES, ORIGENES } from './planes.ts';

  /** Un plan nuevo o los cambios de uno: qué hay que hacer, por qué y cuándo toca. */
  type Plan = Respuesta<'/api/planes'>[number];
  let {
    plan = null,
    alGuardar,
    alCancelar,
  }: { plan?: Plan | null; alGuardar: (id: number) => void; alCancelar: () => void } = $props();
  const p = untrack(() => plan);
  let activo_id = $state(p?.activo_id ?? 0);
  let titulo = $state(p?.titulo ?? '');
  let instrucciones = $state(p?.instrucciones ?? '');
  let especialidad = $state(p?.especialidad ?? '');
  let gama_id = $state(p?.gama_id ?? 0);
  let proveedor_id = $state(p?.proveedor_id ?? 0);
  let coste_servicio = $state<number | null>(p?.coste_servicio ?? null);
  const sesion = leerSesion();
  const conProveedores = sesion.puede('proveedores.ver');
  const veCostes = sesion.puede('costes.ver');
  let origen = $state(p?.origen ?? '');
  let evita = $state(p?.evita ?? '');
  let frecuencia_tipo = $state(p?.frecuencia_tipo ?? 'dias');
  let frecuencia_valor = $state<number | null>(p?.frecuencia_valor ?? null);
  let cada_horas = $state<number | null>(p?.cada_horas ?? null);
  let fija = $state(p?.fija === 1);
  let antelacion_dias = $state<number | null>(p?.antelacion_dias ?? 0);
  let margen_dias = $state<number | null>(p?.margen_dias ?? 0);
  let ultima_fecha = $state(p?.ultima_fecha ?? '');
  let emision = $state<keyof typeof EMISIONES>(p?.emision ?? '');
  /** Se queda en el puesto de la máquina aunque esta se cambie. */
  let en_puesto = $state(p ? p.posicion_id !== null : false);
  let motivo = $state('');
  let desde = $state('');
  const porHoras = $derived(frecuencia_tipo === 'horas');
  const form = new EstadoForm();
  const activos = p ? Promise.resolve([]) : api('GET', '/api/activos');
  let puesto = $state.raw<{ codigo: string; nombre: string } | null>(null);
  $effect(() => {
    const id = activo_id;
    puesto = null;
    if (id)
      void api('GET', '/api/posiciones/maquina/{id}', { params: { id } }).then(
        (l) => id === activo_id && (puesto = l.find((x) => x.hasta === null) ?? null),
        () => undefined,
      );
  });
  const gamas = api('GET', '/api/gamas')
    .then((l) => l.filter((g) => g.activo || g.id === p?.gama_id))
    .catch(() => []);

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const body = {
        ...(p ? cuerpoDe(p) : {}),
        ...{ titulo: titulo.trim(), instrucciones, especialidad, gama_id: gama_id || null, origen, evita },
        ...(conProveedores ? { proveedor_id: proveedor_id || null } : {}),
        ...(veCostes ? { coste_servicio: proveedor_id ? coste_servicio : null } : {}),
        ...{ frecuencia_tipo, frecuencia_valor: frecuencia_valor ?? 0, margen_dias: margen_dias ?? 0 },
        emision: emision || null,
        en_puesto: en_puesto && Boolean(puesto),
        ...(porHoras ? {} : { cada_horas, fija, antelacion_dias: antelacion_dias ?? 0 }),
        ...(ultima_fecha && !porHoras ? { ultima_fecha } : {}),
      };
      if (p) {
        const params = { id: p.id };
        const r = await api('PUT', '/api/planes/{id}', { params, body: { ...body, motivo, desde: desde || null } });
        avisos.ok(r.por_aprobar ? 'Enviado para que lo apruebe otra persona' : 'Plan guardado');
        return alGuardar(p.id);
      }
      const { id } = await api('POST', '/api/planes', { body: { ...body, activo_id } });
      avisos.ok('Plan creado');
      alGuardar(id);
    });
  }
</script>

<PaginaFormulario
  icono="planes"
  seccion={p ? undefined : 'Planes de mantenimiento'}
  titulo={p ? 'Cambiar el plan' : 'Nuevo plan'}
  accion={p ? 'Guardar' : 'Crear plan'}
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
      placeholder="Qué hay que hacer"
      aria-label="Qué hay que hacer"
      bind:value={titulo}
    />
  {/snippet}
  <h2 class="doc-seccion"><Icono nombre="list-checks" tamano={17} />Trabajo</h2>
  {#if !p}
    <label class="campo">
      <span><Icono nombre="activos" tamano={16} />Máquina</span>
      <select required bind:value={activo_id}>
        <option value={0} disabled>Elige…</option>
        {#await activos then lista}
          {#each lista as a (a.id)}<option value={a.id}>{a.codigo} · {a.nombre}</option>{/each}
        {/await}
      </select>
    </label>
  {/if}
  {#if puesto}
    <label class="campo">
      <span><Icono nombre="arrow-left-right" tamano={16} />Si se cambia la máquina</span>
      <select bind:value={en_puesto}>
        <option value={false}>el plan va con ella</option>
        <option value={true}>el plan se queda en el puesto {puesto.codigo}</option>
      </select>
    </label>
  {/if}
  {#await gamas then lista}
    {#if lista.length}
      <label class="campo">
        <span><Icono nombre="list-checks" tamano={16} />Gama</span>
        <select bind:value={gama_id}>
          <option value={0}>Sin gama</option>
          {#each lista as g (g.id)}<option value={g.id}>{g.codigo} · {g.nombre}</option>{/each}
        </select><small class="muted">Pone los pasos, las horas y los repuestos de cada orden.</small>
      </label>
    {/if}
  {/await}
  <label class="campo">
    <span><Icono nombre="wrench" tamano={16} />Especialidad</span>
    <SelectorMaestro lista="especialidades" vacio="Cualquiera" bind:valor={especialidad} />
  </label>
  {#if conProveedores}
    <label class="campo">
      <span><Icono nombre="externos" tamano={16} />Lo hace</span>
      <SelectorProveedor servicio vacio="Nuestro equipo" bind:valor={proveedor_id} />
    </label>
  {/if}
  {#if proveedor_id && veCostes}
    <label class="campo">
      <span><Icono nombre="wallet" tamano={16} />Cobra cada vez (€)</span>
      <input type="number" min="0" step="any" placeholder="No se sabe" bind:value={coste_servicio} />
    </label>
  {/if}
  <label class="campo">
    <span><Icono nombre="list-checks" tamano={16} />Instrucciones</span><textarea
      placeholder="Añadir"
      bind:value={instrucciones}></textarea>
  </label>
  <label class="campo">
    <span><Icono nombre="shield-check" tamano={16} />Qué evita</span>
    <input maxlength="300" placeholder="Por ejemplo: que se gripen las guías" bind:value={evita} />
  </label>
  <label class="campo">
    <span><Icono nombre="file-text" tamano={16} />De dónde sale</span>
    <select bind:value={origen}>
      {#each Object.entries(ORIGENES) as [v, n] (v)}<option value={v}>{n}</option>{/each}
    </select>
  </label>
  {#if p}
    <label class="campo">
      <span><Icono nombre="pencil" tamano={16} />Por qué se cambia</span>
      <input maxlength="300" placeholder="Queda apuntado en el plan" bind:value={motivo} />
    </label>
    <label class="campo">
      <span><Icono nombre="calendar" tamano={16} />Vale desde</span>
      <CampoFecha bind:value={desde} />
      <small class="muted">Vacía, cuanto antes. La última vez que se hizo cambia ya.</small>
    </label>
  {/if}
  {#snippet lado()}
    <h2 class="doc-seccion"><Icono nombre="calendar" tamano={17} />Cuándo</h2>
    <div class="hoja-campos">
      <div class="campo">
        <span><Icono nombre="timer" tamano={16} />Cada</span>
        <span class="fila">
          <input
            aria-label="Cada cuánto"
            placeholder="Cuánto"
            type="number"
            min="1"
            required
            bind:value={frecuencia_valor}
          />
          <select aria-label="Unidad de tiempo" bind:value={frecuencia_tipo}>
            <option value="dias">días</option>
            <option value="meses">meses</option>
            <option value="horas">horas de uso</option>
          </select>
        </span>
      </div>
      {#if !porHoras}
        <label class="campo">
          <span><Icono nombre="gauge" tamano={16} />O cada tantas horas</span>
          <input type="number" min="1" max="100000" step="any" placeholder="No" bind:value={cada_horas} />
          <small class="muted">Horas de uso de la máquina. Toca con lo que llegue antes.</small>
        </label>
        <label class="campo">
          <span><Icono nombre="calendar" tamano={16} />Última vez</span>
          <CampoFecha bind:value={ultima_fecha} />
          {#if !p}<small class="muted">Vacía: hoy.</small>{/if}
        </label>
        <label class="campo">
          <span><Icono nombre="repeat" tamano={16} />La siguiente cuenta</span>
          <select bind:value={fija}>
            <option value={false}>desde que se hace</option>
            <option value={true}>desde el día que tocaba</option>
          </select>
        </label>
        <label class="campo">
          <span><Icono nombre="arrow-left-right" tamano={16} />Días de antelación</span>
          <input type="number" min="0" max="180" step="1" bind:value={antelacion_dias} />
          <small class="muted">La orden se crea esos días antes.</small>
        </label>
      {/if}
      <label class="campo">
        <span><Icono nombre="clock" tamano={16} />Días de margen</span>
        <input type="number" min="0" max="180" step="1" bind:value={margen_dias} />
        <small class="muted">Hasta cuántos días después cuenta como hecho a tiempo.</small>
      </label>
      <label class="campo">
        <span><Icono nombre="ordenes" tamano={16} />Su orden</span>
        <select bind:value={emision}>
          {#each Object.entries(EMISIONES) as [v, n] (v)}<option value={v}>{n}</option>{/each}
        </select>
      </label>
    </div>
  {/snippet}
</PaginaFormulario>
