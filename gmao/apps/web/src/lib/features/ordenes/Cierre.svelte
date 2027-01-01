<script lang="ts">
  import Icono from '#lib/features/marco/Icono.svelte';
  import { untrack } from 'svelte';
  import { api, type Esquema, type Respuesta } from '#lib/api/client.ts';
  import { creadorPara } from '#lib/features/maestros/alta-rapida.svelte.ts';
  import SelectorMaestro from '#lib/features/maestros/SelectorMaestro.svelte';
  import SelectorProveedor from '#lib/features/proveedores/SelectorProveedor.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { conAlta } from '#lib/ui/desplegable.ts';
  import Interruptor from '#lib/ui/Interruptor.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { numero } from '#lib/ui/formato.ts';
  import { horasDesde, RESULTADOS_INSPECCION } from './etiquetas.ts';

  type Taxonomia = Awaited<ReturnType<typeof cargarTaxonomia>>;
  const cargarTaxonomia = () => api('GET', '/api/taxonomia');

  /**
   * El parte de cierre del técnico. En una avería hay que clasificar el fallo con la taxonomía (elemento, modo,
   * mecanismo, causa y cómo se detectó): son los datos con los que luego se calcula la fiabilidad. Solo se ofrecen
   * los elementos de la clase de equipo de la máquina, y el mecanismo esperado del elemento se propone de entrada.
   * Los códigos dados de baja en la codificación de averías no se ofrecen. Los repuestos del almacén se apuntan en
   * la orden (salidas de material) y se suman solos; aquí va solo lo comprado aparte y el trabajo de un proveedor.
   */
  let {
    orden,
    alTerminar,
  }: {
    orden: Esquema<'Orden'> & { clase_id?: number | null; partes?: { horas: number }[] };
    alTerminar: (datos: Record<string, unknown>) => Promise<void>;
  } = $props();

  const averia = $derived(orden.tipo === 'correctiva');
  // Si hay partes de horas, las horas de trabajo son su suma y no se vuelven a escribir.
  const horasPartes = $derived(
    orden.partes?.length ? Math.round(orden.partes.reduce((s, p) => s + p.horas, 0) * 100) / 100 : null,
  );
  let trabajo_realizado = $state('');
  let horas_trabajo = $state<number | null>(null);
  // Con la máquina parada desde el aviso, se propone ese tiempo (se puede corregir).
  let horas_parada = $state<number | null>(untrack(() => (orden.maquina_parada ? horasDesde(orden.creada) : null)));
  let resultado_inspeccion = $state('');
  let coste_materiales = $state<number | null>(null);
  let proveedor_id = $state(0);
  let coste_externo = $state<number | null>(null);
  let factura_pendiente = $state(false);
  let elemento_id = $state<number | ''>('');
  let modo = $state('');
  let mecanismo = $state('');
  let causa = $state('');
  let deteccion = $state('');
  let tipo_reparacion = $state('');
  // Las piezas que lleva puestas la máquina, para apuntar cuál se ha cambiado.
  let piezas = $state.raw<Respuesta<'/api/componentes'>>([]);
  let componente_id = $state(0);
  let componente_nuevo = $state(true);
  void untrack(() => api('GET', '/api/componentes', { query: { activo_id: orden.activo_id } }))
    .then((l) => (piezas = l.filter((p) => !p.desmontado)))
    .catch(() => undefined);
  const form = new EstadoForm();
  const sesion = leerSesion();
  let taxonomia = $state.raw(cargarTaxonomia());
  async function releer() {
    const nueva = cargarTaxonomia();
    await nueva;
    taxonomia = nueva;
  }
  // Si el elemento que ha fallado no está en la lista, se añade sin perder el parte.
  const altaElemento = conAlta(() =>
    creadorPara(
      sesion,
      { tipo: 'elemento', clase_id: orden.clase_id ?? null },
      async (x) => {
        await releer();
        elemento_id = x.id;
      },
      releer,
    ),
  );
  const vigente = <T extends { activo: 0 | 1 }>(l: T[]) => l.filter((x) => x.activo);

  /** Los elementos de la clase de la máquina, agrupados por subunidad. */
  const elementosDe = (t: Taxonomia, claseId: number | null | undefined) =>
    (t.clases.find((c) => c.id === claseId)?.subunidades ?? t.clases.flatMap((c) => c.subunidades)).filter(
      (s) => s.activo,
    );

  function elegirElemento(t: Taxonomia, id: number | '') {
    const e = t.clases.flatMap((c) => c.subunidades.flatMap((s) => s.elementos)).find((x) => x.id === id);
    if (e?.mecanismo_esperado && !mecanismo) mecanismo = e.mecanismo_esperado;
  }

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(() =>
      alTerminar({
        trabajo_realizado: trabajo_realizado.trim(),
        horas_trabajo: horasPartes ?? horas_trabajo ?? undefined,
        ...(orden.tipo_inspeccion ? { resultado_inspeccion } : {}),
        horas_parada: horas_parada ?? undefined,
        coste_materiales: coste_materiales ?? undefined,
        ...(proveedor_id ? { proveedor_id, coste_externo: coste_externo ?? 0, factura_pendiente } : {}),
        ...(elemento_id ? { elemento_id } : {}),
        ...(modo ? { modo } : {}),
        ...(mecanismo ? { mecanismo } : {}),
        ...(causa ? { causa } : {}),
        ...(deteccion ? { deteccion } : {}),
        ...(tipo_reparacion ? { tipo_reparacion } : {}),
        ...(tipo_reparacion === 'SUS' && componente_id ? { componente_id, componente_nuevo } : {}),
      }),
    );
  }
</script>

<form class="formulario cierre" onsubmit={enviar}>
  <h2>Parte de cierre</h2>
  <label class="campo">
    <span><Icono nombre="wrench" tamano={16} />Trabajo realizado</span><textarea
      placeholder="Obligatorio"
      required
      bind:value={trabajo_realizado}></textarea>
  </label>
  <div class="rejilla">
    {#if horasPartes !== null}
      <div class="campo">
        <span><Icono nombre="timer" tamano={16} />Horas de trabajo</span>
        <span>{numero(horasPartes)} h <span class="muted">(suma de los partes)</span></span>
      </div>
    {:else}
      <label class="campo">
        <span><Icono nombre="timer" tamano={16} />Horas de trabajo</span><input
          placeholder="Obligatorio"
          type="number"
          max="1000"
          min="0"
          step="0.25"
          required
          bind:value={horas_trabajo}
        />
      </label>
    {/if}
    <label class="campo">
      <span><Icono nombre="circle-pause" tamano={16} />Horas de máquina parada{averia ? '' : ' (si hubo)'}</span>
      <input
        placeholder="Añadir"
        type="number"
        max="10000"
        min="0"
        step="0.25"
        required={averia}
        bind:value={horas_parada}
      />
    </label>
    <label class="campo">
      <span><Icono nombre="euro" tamano={16} />Otros materiales (€)</span>
      <input
        placeholder="Añadir"
        type="number"
        max="10000000"
        min="0"
        step="0.01"
        bind:value={coste_materiales}
      /><small class="muted"> Los que no salieron del almacén. </small>
    </label>
    {#if sesion.puede('proveedores.ver')}
      <label class="campo">
        <span><Icono nombre="truck" tamano={16} />Proveedor que intervino</span>
        <SelectorProveedor servicio vacio="Ninguno (solo personal propio)" bind:valor={proveedor_id} />
      </label>
      {#if proveedor_id}
        <label class="campo">
          <span>
            <Icono nombre="euro" tamano={16} />{factura_pendiente
              ? 'Lo que calculas que cobrará (€)'
              : 'Importe del proveedor (€)'}
          </span>
          <input
            placeholder="Obligatorio"
            type="number"
            max="10000000"
            min="0"
            step="0.01"
            required
            bind:value={coste_externo}
          />
        </label>
        <Interruptor texto="La factura todavía no ha llegado" bind:marcado={factura_pendiente} />
      {/if}
    {/if}
  </div>
  {#await taxonomia then t}
    <fieldset>
      <legend>Qué falló y por qué {averia ? '' : '(si se encontró algo)'}</legend>
      <label class="campo">
        <span><Icono nombre="list-tree" tamano={16} />Elemento</span>
        <select
          required={averia}
          bind:value={elemento_id}
          onchange={() => elegirElemento(t, elemento_id)}
          {@attach altaElemento}
        >
          <option value="">Elige…</option>
          {#each elementosDe(t, orden.clase_id) as s (s.id)}
            <optgroup label={s.nombre}>
              {#each vigente(s.elementos) as e (e.id)}<option value={e.id}>{e.nombre}</option>{/each}
            </optgroup>
          {/each}
        </select>
      </label>
      <div class="rejilla">
        <label class="campo">
          <span><Icono nombre="activity" tamano={16} />Modo de fallo</span>
          <SelectorMaestro
            lista="modos"
            texto={(m) => `${m.codigo} · ${m.nombre}`}
            required={averia}
            bind:valor={modo}
          /><small class="muted">Cómo se notó.</small>
        </label>
        <label class="campo">
          <span><Icono nombre="settings-2" tamano={16} />Mecanismo</span>
          <SelectorMaestro
            lista="mecanismos"
            texto={(m) => `${m.codigo} · ${m.detalle}: ${m.nombre}`}
            required={averia}
            bind:valor={mecanismo}
          /><small class="muted">Qué le pasó a la pieza.</small>
        </label>
        <label class="campo">
          <span><Icono nombre="search-check" tamano={16} />Causa</span>
          <SelectorMaestro
            lista="causas"
            texto={(m) => `${m.codigo} · ${m.detalle}: ${m.nombre}`}
            required={averia}
            bind:valor={causa}
          />
        </label>
        <label class="campo">
          <span><Icono nombre="eye" tamano={16} />Cómo se detectó</span>
          <SelectorMaestro lista="deteccion" required={averia} bind:valor={deteccion} />
        </label>
      </div>
    </fieldset>
  {/await}
  <div class="rejilla">
    <label class="campo">
      <span><Icono nombre="settings-2" tamano={16} />Qué se hizo con la pieza</span>
      <SelectorMaestro lista="reparaciones" required={averia} bind:valor={tipo_reparacion} /><small class="muted">
        Solo al sustituirla empieza de cero su vida.
      </small>
    </label>
    {#if tipo_reparacion === 'SUS' && piezas.length}
      <label class="campo">
        <span><Icono nombre="repeat" tamano={16} />Pieza que se ha quitado</span>
        <select bind:value={componente_id}>
          <option value={0}>No está en la lista</option>
          {#each piezas as p (p.id)}<option value={p.id}>{p.nombre} · {numero(p.horas)} h</option>{/each}
        </select>
      </label>
      {#if componente_id}
        <div class="campo">
          <span><Icono nombre="check" tamano={16} />Se ha puesto otra igual</span>
          <Interruptor
            bind:marcado={componente_nuevo}
            texto={componente_nuevo ? 'Sí' : 'No'}
            etiqueta="Se ha puesto otra igual"
          />
        </div>
      {/if}
    {/if}
  </div>
  {#if orden.tipo_inspeccion}
    <label class="campo">
      <span><Icono nombre="clipboard-check" tamano={16} />Resultado de la inspección</span>
      <select required bind:value={resultado_inspeccion}>
        <option value="">Elige…</option>
        {#each Object.entries(RESULTADOS_INSPECCION) as [v, n] (v)}<option value={v}>{n}</option>{/each}
      </select>
    </label>
  {/if}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div><button class="btn primario" disabled={form.ocupado}>Terminar</button></div>
</form>

<style>
  .cierre {
    margin-top: 28px;
  }
  fieldset {
    margin-top: 20px;
  }
</style>
