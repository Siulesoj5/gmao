<script lang="ts">
  import PaginaFormulario from '#lib/ui/PaginaFormulario.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { untrack } from 'svelte';
  import { api, type Esquema, type Respuesta } from '#lib/api/client.ts';
  import { creadorPara } from '#lib/features/maestros/alta-rapida.svelte.ts';
  import SelectorMaestro from '#lib/features/maestros/SelectorMaestro.svelte';
  import SelectorUbicacion from '#lib/features/maestros/SelectorUbicacion.svelte';
  import SelectorProveedor from '#lib/features/proveedores/SelectorProveedor.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import CampoCodigo from '#lib/ui/CampoCodigo.svelte';
  import CampoSugerido from '#lib/ui/CampoSugerido.svelte';
  import { conAlta } from '#lib/ui/desplegable.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { normalizar } from '#lib/ui/texto.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { CRITICIDADES, ESTADOS_ACTIVO, TITULARIDADES } from './etiquetas.ts';
  import { restricciones } from '#lib/features/restricciones/mias.svelte.ts';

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
  let clase_id = $state<number | ''>(a?.clase_id ?? '');
  let fabricante = $state(a?.fabricante ?? '');
  let modelo = $state(a?.modelo ?? '');
  let modelo_id = $state(a?.modelo_id ?? 0);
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
  let responsable_id = $state(a?.responsable_id ?? 0);
  let operativo_id = $state(a?.operativo_id ?? 0);
  let titularidad = $state<keyof typeof TITULARIDADES>(a?.titularidad ?? '');
  let fecha_compra = $state(a?.fecha_compra ?? '');
  let vendedor_id = $state(a?.vendedor_id ?? 0);
  let coste_compra = $state<number | null>(a?.coste_compra ?? null);
  let serie_motivo = $state(a?.serie_motivo ?? '');
  const personas = api('GET', '/api/asignables').catch(() => []);
  let motivo = $state('');
  /** Trasladarla o cambiarle el código queda en su historial, con el porqué. */
  const pideMotivo = $derived(
    a !== null && (codigo.trim().toUpperCase() !== a.codigo || (ubicacion_id || null) !== a.ubicacion_id),
  );
  const form = new EstadoForm();
  const sesion = leerSesion();
  let clases = $state.raw<Respuesta<'/api/taxonomia'>['clases']>([]);
  const leerClases = async () => {
    clases = (await api('GET', '/api/taxonomia').catch(() => null))?.clases ?? clases;
  };
  void leerClases();
  const altaClase = conAlta(() =>
    creadorPara(
      sesion,
      { tipo: 'clase' },
      async (x) => {
        await leerClases();
        clase_id = x.id;
      },
      leerClases,
    ),
  );
  let maquinas = $state.raw<Respuesta<'/api/activos'>>([]);
  void api('GET', '/api/activos')
    .then((l) => (maquinas = l))
    .catch(() => undefined);
  const distintos = (l: string[]) => [...new Set(l.filter(Boolean))].sort((x, y) => x.localeCompare(y, 'es'));
  const fabricantes = $derived(distintos(maquinas.map((x) => x.fabricante)));
  // Con el fabricante puesto, solo se proponen sus modelos.
  const modelos = $derived(
    distintos(
      maquinas
        .filter((x) => !fabricante.trim() || normalizar(x.fabricante) === normalizar(fabricante))
        .map((x) => x.modelo),
    ),
  );
  let deTabla = $state.raw<Respuesta<'/api/modelos'>>([]);
  void api('GET', '/api/modelos')
    .then((l) => (deTabla = l))
    .catch(() => undefined);
  /** El modelo de la tabla trae su fabricante, su clase y su valor de reposición (si no se había puesto otro). */
  function elegirModelo() {
    const m = deTabla.find((x) => x.id === modelo_id);
    if (!m) return;
    [fabricante, modelo, clase_id] = [m.fabricante, m.nombre, m.clase_id];
    valor_reposicion ??= m.valor_reposicion;
  }
  const otras = $derived(maquinas.filter((x) => x.id !== a?.id));
  /** Otra del mismo fabricante con el mismo número: suele ser la misma apuntada dos veces. */
  const gemela = $derived(
    numero_serie.trim()
      ? otras.find(
          (x) =>
            x.estado !== 'baja' &&
            x.numero_serie === numero_serie.trim() &&
            x.fabricante.toLowerCase() === fabricante.trim().toLowerCase(),
        )
      : undefined,
  );
  const ANIO_MAX = new Date().getFullYear() + 1;

  const cuerpo = () => ({
    codigo: codigo.trim(),
    nombre: nombre.trim(),
    clase_id: clase_id || null,
    fabricante: fabricante.trim(),
    modelo: modelo.trim(),
    modelo_id: modelo_id || null,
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
    ...{ responsable_id: responsable_id || null, operativo_id: operativo_id || null, titularidad },
    ...{ fecha_compra: fecha_compra || null, vendedor_id: vendedor_id || null, coste_compra: coste_compra ?? null },
    serie_motivo: serie_motivo.trim(),
  });
  /** Lo que había al abrir el formulario, para poder deshacer. */
  const antes = cuerpo();

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    const recargar = alGuardar;
    void form.run(async () => {
      const body = cuerpo();
      if (a) {
        await api('PUT', '/api/activos/{id}', {
          params: { id: a.id },
          body: { ...body, version: a.version, ...(pideMotivo ? { motivo: motivo.trim() } : {}) },
        });
        avisos.hecho(
          'Máquina guardada',
          () =>
            api('PUT', '/api/activos/{id}', {
              params: { id: a.id },
              body: { ...antes, motivo: 'Se deshace el cambio' },
            }),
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
  void restricciones.cargar();
</script>

<PaginaFormulario
  icono="activos"
  seccion={a ? undefined : 'Máquinas'}
  titulo={a ? 'Cambiar la ficha' : 'Nueva máquina'}
  accion={a ? 'Guardar' : 'Dar de alta'}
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
      placeholder="Nombre de la máquina"
      aria-label="Nombre de la máquina"
      bind:value={nombre}
    />
    <CampoCodigo max={40} existentes={maquinas} propio={a?.codigo ?? ''} bind:valor={codigo} />
  {/snippet}
  <h2 class="doc-seccion">
    <Icono nombre="tag" tamano={17} />Identificación <span class="n">los datos de la placa</span>
  </h2>
  {#if deTabla.length}
    <label class="campo">
      <span><Icono nombre="blocks" tamano={16} />Modelo de la tabla</span>
      <select bind:value={modelo_id} onchange={elegirModelo}>
        <option value={0}>Ninguno: lo escribo a mano</option>
        {#each deTabla.filter((m) => m.activo || m.id === modelo_id) as m (m.id)}
          <option value={m.id}>{m.fabricante} {m.nombre}</option>
        {/each}
      </select><small class="muted">
        {a ? 'Desde la ficha se traen después sus repuestos y planes.' : 'Trae su clase, sus repuestos y sus planes.'}
      </small>
    </label>
  {/if}
  <label class="campo">
    <span><Icono nombre="shapes" tamano={16} />Clase de equipo</span>
    <select required bind:value={clase_id} {@attach altaClase}>
      <option value="">Elige la clase</option>
      {#each clases.filter((c) => c.activo || c.id === clase_id) as c (c.id)}
        <option value={c.id}>{c.nombre}</option>
      {/each}
    </select><small class="muted">Decide qué elementos se ofrecen al clasificar sus averías.</small>
  </label>
  {#if !modelo_id}
    <label class="campo">
      <span><Icono nombre="factory" tamano={16} />Fabricante</span><CampoSugerido
        placeholder="Añadir"
        maxlength={120}
        opciones={fabricantes}
        bind:valor={fabricante}
      />
    </label>
    <label class="campo">
      <span><Icono nombre="package" tamano={16} />Modelo</span><CampoSugerido
        placeholder="Añadir"
        maxlength={120}
        opciones={modelos}
        bind:valor={modelo}
      />
    </label>
  {/if}
  <label class="campo">
    <span><Icono nombre="calendar" tamano={16} />Año de fabricación</span><input
      placeholder="Añadir"
      type="number"
      min="1900"
      max={ANIO_MAX}
      step="1"
      bind:value={anio}
    />
  </label>
  <label class="campo">
    <span><Icono nombre="hash" tamano={16} />N.º de serie</span><input
      placeholder={restricciones.oculto('activos', 'numero_serie') ? 'Restringido' : 'Añadir'}
      maxlength="80"
      disabled={restricciones.fijo('activos', 'numero_serie')}
      title={restricciones.fijo('activos', 'numero_serie') ? 'Restringido en esta organización' : undefined}
      bind:value={numero_serie}
    />
  </label>
  {#if gemela || serie_motivo || form.error.includes('mismo número de serie')}
    <label class="campo">
      <span><Icono nombre="circle-alert" tamano={16} />Por qué es el mismo número</span>
      <input
        maxlength="300"
        required={!!gemela}
        placeholder="Si son dos máquinas distintas"
        bind:value={serie_motivo}
      />
      {#if gemela}<small class="muted">{gemela.codigo} · {gemela.nombre} tiene ese número de serie.</small>{/if}
    </label>
  {/if}
  <h2 class="doc-seccion">
    <Icono nombre="receipt-euro" tamano={17} />Compra y uso <span class="n">se puede rellenar más tarde</span>
  </h2>
  <label class="campo">
    <span><Icono nombre="key-round" tamano={16} />De quién es</span>
    <select bind:value={titularidad}>
      {#each Object.entries(TITULARIDADES) as [v, n] (v)}<option value={v}>{n}</option>{/each}
    </select>
  </label>
  <label class="campo">
    <span><Icono nombre="calendar" tamano={16} />Comprada el</span><CampoFecha bind:value={fecha_compra} />
  </label>
  {#if sesion.puede('proveedores.ver')}
    <label class="campo">
      <span><Icono nombre="externos" tamano={16} />A quién se compró</span>
      <SelectorProveedor vacio="Sin decir" bind:valor={vendedor_id} />
    </label>
  {/if}
  <label class="campo">
    <span><Icono nombre="euro" tamano={16} />Lo que costó (€)</span>
    <input
      placeholder={restricciones.oculto('activos', 'coste_compra') ? 'Restringido' : 'Añadir'}
      type="number"
      max="100000000"
      min="0"
      step="0.01"
      disabled={restricciones.fijo('activos', 'coste_compra')}
      title={restricciones.fijo('activos', 'coste_compra') ? 'Restringido en esta organización' : undefined}
      bind:value={coste_compra}
    />
  </label>
  <label class="campo">
    <span><Icono nombre="circle-play" tamano={16} />Puesta en servicio</span><CampoFecha
      bind:value={fecha_puesta_servicio}
    />
  </label>
  <label class="campo">
    <span><Icono nombre="shield-check" tamano={16} />Garantía hasta</span><CampoFecha bind:value={garantia_hasta} />
  </label>
  {#if sesion.puede('proveedores.ver')}
    <label class="campo">
      <span><Icono nombre="truck" tamano={16} />Servicio técnico</span>
      <SelectorProveedor servicio vacio="Ninguno" bind:valor={proveedor_id} />
    </label>
  {/if}
  <label class="campo">
    <span><Icono nombre="euro" tamano={16} />Valor de reposición (€)</span>
    <input
      placeholder={restricciones.oculto('activos', 'valor_reposicion') ? 'Restringido' : 'Añadir'}
      type="number"
      max="100000000"
      min="0"
      step="0.01"
      disabled={restricciones.fijo('activos', 'valor_reposicion')}
      title={restricciones.fijo('activos', 'valor_reposicion') ? 'Restringido en esta organización' : undefined}
      bind:value={valor_reposicion}
    />
  </label>
  <label class="campo">
    <span><Icono nombre="timer" tamano={16} />Ciclo ideal por pieza (s)</span>
    <input placeholder="Añadir" type="number" max="1000000" min="0.1" step="0.1" bind:value={ciclo_ideal_s} /><small
      class="muted"
    >
      Con él se calcula el OEE.
    </small>
  </label>
  {#snippet lado()}
    <h2 class="doc-seccion"><Icono nombre="map-pin" tamano={17} />Situación</h2>
    <div class="hoja-campos">
      <SelectorUbicacion bind:valor={ubicacion_id} />
      <label class="campo">
        <span><Icono nombre="list-tree" tamano={16} />Forma parte de</span>
        <select bind:value={padre_id}>
          <option value={0}>Ninguna: está suelta</option>
          {#each otras as x (x.id)}<option value={x.id}>{x.codigo} · {x.nombre}</option>{/each}
        </select>
      </label>
      <label class="campo">
        <span><Icono nombre="wrench" tamano={16} />Quién la mantiene</span>
        <select bind:value={responsable_id}>
          <option value={0}>Nadie en concreto</option>
          {#await personas then l}
            {#if a?.responsable_id && !l.some((p) => p.id === a.responsable_id)}<option value={a.responsable_id}>
                {a.responsable}
              </option>{/if}
            {#each l as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
          {/await}
        </select>
      </label>
      <label class="campo">
        <span><Icono nombre="user" tamano={16} />Quién responde de su uso</span>
        <select bind:value={operativo_id}>
          <option value={0}>Nadie en concreto</option>
          {#await personas then l}
            {#if a?.operativo_id && !l.some((p) => p.id === a.operativo_id)}<option value={a.operativo_id}>
                {a.operativo}
              </option>{/if}
            {#each l as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
          {/await}
        </select>
      </label>
      <label class="campo">
        <span><Icono nombre="wallet" tamano={16} />Centro de coste</span>
        <SelectorMaestro lista="centros_coste" vacio="Ninguno" bind:valor={centro_coste} />
      </label>
      <label class="campo">
        <span><Icono nombre="gauge" tamano={16} />Criticidad</span>
        <select bind:value={criticidad} disabled={!!a?.criticidad_nivel}>
          {#each Object.entries(CRITICIDADES) as [v, n] (v)}<option value={v}>{n}</option>{/each}
        </select>
        {#if a?.criticidad_nivel}<small class="muted">Sale de su evaluación, en la ficha.</small>{/if}
      </label>
      {#if a}
        {#if pideMotivo}
          <label class="campo">
            <span><Icono nombre="file-text" tamano={16} />Por qué cambia</span>
            <input required maxlength="300" placeholder="De sitio o de código" bind:value={motivo} />
          </label>
        {/if}
        <label class="campo">
          <span><Icono nombre="activity" tamano={16} />Estado</span>
          <select bind:value={estado}>
            {#each Object.entries(ESTADOS_ACTIVO).filter(([v]) => (v === 'baja') === (a.estado === 'baja')) as [v, n] (v)}<option
                value={v}
              >
                {n}
              </option>{/each}
          </select>
        </label>
      {/if}
    </div>
    <h2 class="doc-seccion"><Icono nombre="file-text" tamano={17} />Notas</h2>
    <textarea
      aria-label="Notas"
      placeholder="Lo que convenga saber de esta máquina"
      maxlength="2000"
      rows="4"
      bind:value={notas}></textarea>
    <p class="muted nota">El número de serie se queda en este programa: nunca se envía a la base de datos global.</p>
  {/snippet}
</PaginaFormulario>

<style>
  .nota {
    font-size: 13px;
    margin: 0;
  }
</style>
