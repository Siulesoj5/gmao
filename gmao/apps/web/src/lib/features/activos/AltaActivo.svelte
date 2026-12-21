<script lang="ts">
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
  const otras = $derived(maquinas.filter((x) => x.id !== a?.id));
  const ANIO_MAX = new Date().getFullYear() + 1;

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const body = {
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
      };
      if (a) {
        await api('PUT', '/api/activos/{id}', { params: { id: a.id }, body });
        avisos.ok('Máquina guardada');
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
    <CampoCodigo
      etiqueta="Código (el de la etiqueta)"
      max={40}
      existentes={maquinas}
      propio={a?.codigo ?? ''}
      bind:valor={codigo}
    />
    <label class="campo"><span>Nombre</span><input required maxlength="120" bind:value={nombre} /></label>
    <label class="campo">
      <span>Clase de equipo</span>
      <select bind:value={clase_id} {@attach altaClase}>
        <option value={0}>Sin clase</option>
        {#each clases.filter((c) => c.activo || c.id === clase_id) as c (c.id)}
          <option value={c.id}>{c.nombre}</option>
        {/each}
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
        {#each otras as x (x.id)}<option value={x.id}>{x.codigo} · {x.nombre}</option>{/each}
      </select>
    </label>
    <label class="campo">
      <span>Centro de coste</span>
      <SelectorMaestro lista="centros_coste" vacio="Ninguno" bind:valor={centro_coste} />
    </label>
    <label class="campo">
      <span>Fabricante</span><CampoSugerido maxlength={120} opciones={fabricantes} bind:valor={fabricante} />
    </label>
    <label class="campo">
      <span>Modelo</span><CampoSugerido maxlength={120} opciones={modelos} bind:valor={modelo} />
    </label>
    <label class="campo">
      <span>Año de fabricación</span><input type="number" min="1900" max={ANIO_MAX} step="1" bind:value={anio} />
    </label>
    <label class="campo"><span>N.º de serie</span><input maxlength="80" bind:value={numero_serie} /></label>
    <label class="campo">
      <span>Puesta en servicio</span><CampoFecha bind:value={fecha_puesta_servicio} />
    </label>
    <label class="campo"><span>Garantía hasta</span><CampoFecha bind:value={garantia_hasta} /></label>
    {#if sesion.puede('proveedores.ver')}
      <label class="campo">
        <span>Servicio técnico</span>
        <SelectorProveedor servicio vacio="Ninguno" bind:valor={proveedor_id} />
      </label>
    {/if}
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
