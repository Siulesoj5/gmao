<script lang="ts">
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { untrack } from 'svelte';
  import { api, type Esquema } from '#lib/api/client.ts';
  import SelectorUbicacion from '#lib/features/maestros/SelectorUbicacion.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { CRITICIDADES, ESTADOS_ACTIVO } from './etiquetas.ts';

  /**
   * Alta o cambio de una máquina (ficha de la tabla maestra de activos). La clase de equipo decide qué elementos se
   * ofrecen al clasificar sus averías; la ubicación se elige de la lista; el fabricante sugiere los que ya hay. Una
   * máquina puede formar parte de otra (línea › máquina › conjunto) y se imputa a un centro de coste.
   */
  let {
    activo = null,
    alGuardar,
    alCancelar,
  }: { activo?: Esquema<'Activo'> | null; alGuardar: (id: number) => void; alCancelar?: () => void } = $props();

  const a = untrack(() => activo);
  let codigo = $state(a?.codigo ?? '');
  let nombre = $state(a?.nombre ?? '');
  let clase_id = $state(a?.clase_id ?? 0);
  let fabricante = $state(a?.fabricante ?? '');
  let modelo = $state(a?.modelo ?? '');
  let anio = $state<number | null>(a?.anio ?? null);
  let ubicacion_id = $state(a?.ubicacion_id ?? 0);
  let criticidad = $state<'A' | 'B' | 'C'>(a?.criticidad ?? 'B');
  let estado = $state<'servicio' | 'parada' | 'baja'>(a?.estado ?? 'servicio');
  let numero_serie = $state(a?.numero_serie ?? '');
  let fecha_puesta_servicio = $state(a?.fecha_puesta_servicio ?? '');
  let garantia_hasta = $state(a?.garantia_hasta ?? '');
  let proveedor_id = $state(a?.proveedor_id ?? 0);
  let valor_reposicion = $state<number | null>(a?.valor_reposicion ?? null);
  let ciclo_ideal_s = $state<number | null>(a?.ciclo_ideal_s ?? null);
  let notas = $state(a?.notas ?? '');
  let padre_id = $state(a?.padre_id ?? 0);
  let centro_coste = $state(a?.centro_coste ?? '');
  const form = new EstadoForm();
  const sesion = leerSesion();
  const taxonomia = api('GET', '/api/taxonomia');
  const fabricantes = api('GET', '/api/activos').then((l) =>
    [...new Set(l.map((x) => x.fabricante).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'es')),
  );
  const centros = api('GET', '/api/maestros/{lista}', { params: { lista: 'centros_coste' } })
    .then((m) => m.filas)
    .catch(() => []);
  const otras = api('GET', '/api/activos').then((l) => l.filter((x) => x.id !== a?.id));
  const proveedores = sesion.puede('proveedores.ver') ? api('GET', '/api/proveedores') : Promise.resolve([]);

  const cuerpo = () => ({
    codigo: codigo.trim(),
    nombre: nombre.trim(),
    clase_id: clase_id || null,
    fabricante: fabricante.trim(),
    modelo: modelo.trim(),
    anio: anio || null,
    ubicacion_id: ubicacion_id || null,
    criticidad,
    estado,
    numero_serie: numero_serie.trim(),
    fecha_puesta_servicio: fecha_puesta_servicio || null,
    garantia_hasta: garantia_hasta || null,
    proveedor_id: proveedor_id || null,
    valor_reposicion: valor_reposicion ?? null,
    ciclo_ideal_s: ciclo_ideal_s ?? null,
    notas,
    padre_id: padre_id || null,
    centro_coste: centro_coste || null,
  });
  /** Lo que había al abrir el formulario, para poder deshacer. */
  const antes = cuerpo();

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    const recargar = alGuardar;
    void form.run(async () => {
      const body = cuerpo();
      if (a) {
        await api('PUT', '/api/activos/{id}', { params: { id: a.id }, body });
        avisos.hecho(
          'Máquina guardada',
          () => api('PUT', '/api/activos/{id}', { params: { id: a.id }, body: antes }),
          () => recargar(a.id),
        );
        alGuardar(a.id);
      } else {
        const { id } = await api('POST', '/api/activos', { body });
        avisos.ok('Máquina dada de alta');
        alGuardar(id);
      }
    });
  }
</script>

<form class="formulario" onsubmit={enviar}>
  <h2>{a ? 'Cambiar la ficha' : 'Nueva máquina'}</h2>
  <div class="rejilla">
    <label class="campo">
      <span>Código (el de la etiqueta)</span><input required maxlength="40" bind:value={codigo} />
    </label>
    <label class="campo"><span>Nombre</span><input required maxlength="120" bind:value={nombre} /></label>
    <label class="campo">
      <span>Clase de equipo</span>
      <select bind:value={clase_id}>
        <option value={0}>Sin clase</option>
        {#await taxonomia then t}
          {#each t.clases.filter((c) => c.activo || c.id === clase_id) as c (c.id)}
            <option value={c.id}>{c.nombre}</option>
          {/each}
        {/await}
      </select>
    </label>
    <label class="campo">
      <span>Criticidad</span>
      <select bind:value={criticidad}>
        {#each Object.entries(CRITICIDADES) as [v, n] (v)}<option value={v}>{n}</option>{/each}
      </select>
    </label>
    {#if a}
      <label class="campo">
        <span>Estado</span>
        <select bind:value={estado}>
          {#each Object.entries(ESTADOS_ACTIVO) as [v, n] (v)}<option value={v}>{n}</option>{/each}
        </select>
      </label>
    {/if}
    <SelectorUbicacion bind:valor={ubicacion_id} />
    <label class="campo">
      <span>Forma parte de (árbol de activos)</span>
      <select bind:value={padre_id}>
        <option value={0}>Ninguna: está suelta</option>
        {#await otras then lista}
          {#each lista as x (x.id)}<option value={x.id}>{x.codigo} · {x.nombre}</option>{/each}
        {/await}
      </select>
    </label>
    <label class="campo">
      <span>Centro de coste</span>
      <select bind:value={centro_coste}>
        <option value="">Ninguno</option>
        {#await centros then lista}
          {#each lista.filter((c) => c.activo || c.codigo === centro_coste) as c (c.codigo)}
            <option value={c.codigo}>{c.nombre}</option>
          {/each}
        {/await}
      </select>
    </label>
    <label class="campo">
      <span>Fabricante</span><input list="fabricantes" maxlength="120" bind:value={fabricante} />
    </label>
    <label class="campo"><span>Modelo</span><input maxlength="120" bind:value={modelo} /></label>
    <label class="campo">
      <span>Año de fabricación</span><input type="number" min="1900" max="2100" bind:value={anio} />
    </label>
    <label class="campo"><span>N.º de serie</span><input maxlength="80" bind:value={numero_serie} /></label>
    <label class="campo">
      <span>Puesta en servicio</span><CampoFecha bind:value={fecha_puesta_servicio} />
    </label>
    <label class="campo"><span>Garantía hasta</span><CampoFecha bind:value={garantia_hasta} /></label>
    {#await proveedores then lista}
      {#if lista.length}
        <label class="campo">
          <span>Servicio técnico</span>
          <select bind:value={proveedor_id}>
            <option value={0}>Ninguno</option>
            {#each lista.filter((p) => p.activo || p.id === proveedor_id) as p (p.id)}
              <option value={p.id}>{p.nombre}</option>
            {/each}
          </select>
        </label>
      {/if}
    {/await}
    <label class="campo">
      <span>Valor de reposición (€)</span>
      <input type="number" min="0" step="0.01" bind:value={valor_reposicion} />
    </label>
    <label class="campo">
      <span>Ciclo ideal por pieza (s), para el OEE</span>
      <input type="number" min="0.1" step="0.1" bind:value={ciclo_ideal_s} />
    </label>
  </div>
  <label class="campo"><span>Notas</span><textarea maxlength="2000" bind:value={notas}></textarea></label>
  <p class="muted nota">El número de serie se queda en este programa: nunca se envía a la base de datos global.</p>
  {#await fabricantes then lista}
    <datalist id="fabricantes">
      {#each lista as f (f)}<option value={f}></option>{/each}
    </datalist>
  {/await}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>{a ? 'Guardar' : 'Dar de alta'}</button>
    {#if alCancelar}<button class="btn sutil" type="button" onclick={alCancelar}>Cancelar</button>{/if}
  </div>
</form>

<style>
  .nota {
    font-size: 13px;
    margin: 0;
  }
</style>
