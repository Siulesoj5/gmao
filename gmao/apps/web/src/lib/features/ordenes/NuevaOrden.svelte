<script lang="ts">
  import { noEsta } from '#lib/features/usuarios/personas.ts';
  import PaginaFormulario from '#lib/ui/PaginaFormulario.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { onDestroy, untrack } from 'svelte';
  import { resolve } from '$app/paths';
  import { api, type Esquema, type Respuesta } from '#lib/api/client.ts';
  import { MAX_FOTOS, separar } from '#lib/features/adjuntos/elegidos.ts';
  import { subirArchivo } from '#lib/features/adjuntos/subir.ts';
  import SelectorMaestro from '#lib/features/maestros/SelectorMaestro.svelte';
  import ZonaSoltar from '#lib/features/adjuntos/ZonaSoltar.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaLocal, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { ESTADOS, ESTADOS_MAQUINA, fechaCorta, PERMISOS_TRABAJO, PRIORIDADES, TIPOS } from './etiquetas.ts';
  import ElegirSintomas from './ElegirSintomas.svelte';
  import { alternar, type Canal, CANALES, type Impacto, IMPACTOS, porParecido, tituloDe } from './sintomas.ts';

  /**
   * Avisar de una avería (operador, técnico) o crear una orden (responsable).
   *
   * Quien avisa no elige una prioridad: dice cómo está la máquina (parada, con fallos o bien), que es lo que sabe, y
   * de ahí sale la prioridad. Puede escribir el aviso con un toque (lo que se nota) y añadir fotos. Antes de
   * enviar ve si ya hay avisos abiertos de esa máquina, para no duplicarlos.
   *
   * Quien planifica elige además el tipo, la prioridad, la gama, el día, las horas, el permiso de trabajo y a quién
   * se asigna (viendo cuánto trabajo tiene ya cada persona).
   */
  let {
    planifica,
    activos,
    activoFijo = null,
    activoInicial = null,
    alCrear,
    alCancelar,
    seccion = 'Órdenes de trabajo',
  }: {
    planifica: boolean;
    activos: Esquema<'Activo'>[];
    activoFijo?: number | null;
    /** La máquina que sale elegida al abrir (desde el clic derecho de una máquina). */
    activoInicial?: number | null;
    alCrear: (id: number) => void;
    alCancelar?: () => void;
    /** De dónde se viene, para las migas. */
    seccion?: string;
  } = $props();

  let activo_id = $state<number | ''>(untrack(() => activoInicial) ?? '');
  let titulo = $state('');
  let descripcion = $state('');
  let detectada = $state('');
  let riesgo = $state(false);
  let estadoMaquina = $state<(typeof ESTADOS_MAQUINA)[number]['valor'] | ''>('');
  let tipo = $state<'correctiva' | 'preventiva' | 'mejora'>('correctiva');
  let prioridad = $state(3);
  let asignado_id = $state(0);
  // Correctivo inmediato o diferido (UNE-EN 13306:2018, 7.7 y 7.8). Vacío: lo decide el servidor por la prioridad.
  let modalidad = $state<'' | 'inmediato' | 'diferido'>('');
  let especialidad = $state('');
  let gama_id = $state(0);
  let fecha_programada = $state('');
  let horas_estimadas = $state<number | null>(null);
  let permiso = $state<keyof typeof PERMISOS_TRABAJO>('');
  let sintomas = $state<string[]>([]);
  let impacto = $state<Impacto[]>([]);
  let alarma = $state('');
  let otras = $state<number[]>([]);
  // Solo quien planifica: apuntar lo que le cuentan por teléfono o de palabra.
  let canal = $state<Canal | ''>('');
  let avisado_por = $state(0);
  let quien = $state('');
  let fotos = $state<{ archivo: File; url: string }[]>([]);
  const form = new EstadoForm();

  // Avisos a medias: lo escrito se puede dejar guardado y seguir otro día o en otro aparato. Las fotos no.
  type Borradores = Respuesta<'/api/ordenes/borradores'>;
  let borradores = $state.raw<Borradores>([]);
  let borrador = $state(0);
  const cargarBorradores = () =>
    api('GET', '/api/ordenes/borradores').then(
      (l) => (borradores = l.filter((b) => activoFijo === null || b.datos.activo_id === activoFijo)),
      () => undefined,
    );
  void cargarBorradores();
  const otros = $derived(borradores.filter((b) => b.id !== borrador));

  function seguir(b: Borradores[number]) {
    const d = b.datos;
    borrador = b.id;
    activo_id = activos.some((a) => a.id === d.activo_id) ? d.activo_id! : '';
    titulo = d.titulo ?? '';
    descripcion = d.descripcion ?? '';
    detectada = d.detectada ?? '';
    riesgo = d.riesgo ?? false;
    estadoMaquina = ESTADOS_MAQUINA.find((e) => e.valor === d.estado)?.valor ?? '';
    tipo = planifica && d.tipo && d.tipo in TIPOS ? (d.tipo as typeof tipo) : 'correctiva';
    prioridad = d.prioridad ?? 3;
    asignado_id = d.asignado_id ?? 0;
    modalidad = d.modalidad === 'inmediato' || d.modalidad === 'diferido' ? d.modalidad : '';
    especialidad = d.especialidad ?? '';
    gama_id = d.gama_id ?? 0;
    fecha_programada = d.fecha_programada ?? '';
    horas_estimadas = d.horas_estimadas ?? null;
    permiso = d.permiso && d.permiso in PERMISOS_TRABAJO ? (d.permiso as typeof permiso) : '';
    sintomas = d.sintomas ?? [];
    impacto = (d.impacto ?? []).filter((x): x is Impacto => x in IMPACTOS);
    alarma = d.alarma ?? '';
    otras = (d.otras ?? []).filter((x) => activos.some((a) => a.id === x));
    canal = d.canal && d.canal in CANALES ? (d.canal as Canal) : '';
    avisado_por = d.avisado_por ?? 0;
    quien = d.quien ?? '';
  }

  function guardarBorrador() {
    void form.run(async () => {
      const body = {
        ...{ activo_id: maquina ? Number(maquina) : null, titulo, descripcion, detectada, riesgo, tipo, prioridad },
        ...{ estado: estadoMaquina, sintomas, impacto, alarma, otras, asignado_id, modalidad, especialidad, gama_id },
        ...{ fecha_programada, horas_estimadas, permiso, canal, avisado_por, quien },
      };
      if (borrador) await api('PUT', '/api/ordenes/borradores/{borrador}', { params: { borrador }, body });
      else borrador = (await api('POST', '/api/ordenes/borradores', { body })).id;
      avisos.ok('Guardado a medias. Todavía no lo ha recibido nadie');
      await cargarBorradores();
    });
  }

  function borrarBorrador(id: number) {
    void form.run(async () => {
      await api('DELETE', '/api/ordenes/borradores/{borrador}', { params: { borrador: id } });
      if (borrador === id) borrador = 0;
      await cargarBorradores();
    });
  }

  const maquina = $derived(activoFijo ?? (activo_id || null));
  const asignables = $derived(planifica ? api('GET', '/api/asignables') : Promise.resolve([]));
  const personas = $derived(
    canal
      ? api('GET', '/api/turnos')
          .then((t) => t.personas)
          .catch(() => [])
      : Promise.resolve([]),
  );
  const gamas = $derived(
    planifica
      ? api('GET', '/api/gamas')
          .then((l) => l.filter((g) => g.activo))
          .catch(() => [])
      : Promise.resolve([]),
  );
  // Avisos abiertos de la máquina elegida: si ya hay uno de lo mismo, mejor completarlo que duplicarlo.
  const abiertas = $derived(
    maquina && tipo === 'correctiva'
      ? api('GET', '/api/ordenes/en-maquina/{activo}', { params: { activo: maquina } }).catch(() => [])
      : Promise.resolve([]),
  );

  /** Mientras nadie escriba el título, sale de lo elegido. */
  let tituloPuesto = '';
  function elegirSintomas(codigos: string[], nombres: string[]) {
    sintomas = codigos;
    if (titulo.trim() && titulo !== tituloPuesto) return;
    titulo = tituloPuesto = tituloDe(nombres);
  }

  function elegirFotos(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    anadirFotos([...(input.files ?? [])]);
    input.value = '';
  }

  /** Vienen del botón o arrastradas: se ven en pequeño y se suben al enviar. */
  function anadirFotos(archivos: File[]) {
    const { validos, rechazados } = separar(archivos, false);
    const caben = validos.slice(0, MAX_FOTOS - fotos.length);
    fotos = [...fotos, ...caben.map((archivo) => ({ archivo, url: URL.createObjectURL(archivo) }))];
    if (rechazados.length) avisos.error('Aquí solo se pueden añadir fotos');
    if (caben.length < validos.length) avisos.error(`Como mucho ${MAX_FOTOS} fotos: el resto, desde la orden`);
  }
  function quitarFoto(url: string) {
    URL.revokeObjectURL(url);
    fotos = fotos.filter((f) => f.url !== url);
  }
  function vaciarFotos() {
    for (const f of fotos) URL.revokeObjectURL(f.url);
    fotos = [];
  }
  onDestroy(vaciarFotos);

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    if (!planifica && !estadoMaquina) {
      form.error = 'Di cómo está la máquina';
      return;
    }
    void form.run(async () => {
      const estado = ESTADOS_MAQUINA.find((x) => x.valor === estadoMaquina);
      const { id } = await api('POST', '/api/ordenes', {
        body: {
          activo_id: Number(maquina),
          ...(borrador ? { borrador_id: borrador } : {}),
          titulo: titulo.trim(),
          descripcion: descripcion.trim(),
          prioridad: planifica ? prioridad : (estado?.prioridad ?? 3),
          ...(tipo === 'correctiva' ? { riesgo, estado_observado: estadoMaquina, detectada: detectada || null } : {}),
          ...(tipo === 'correctiva' ? { sintomas, impacto, alarma: alarma.trim(), maquinas: otras } : {}),
          ...(planifica && tipo === 'correctiva' && canal
            ? { canal, ...(avisado_por ? { avisado_por } : { quien: quien.trim() }) }
            : {}),
          ...(tipo === 'correctiva' && estadoMaquina === 'parada' ? { maquina_parada: true } : {}),
          ...(planifica
            ? {
                tipo,
                ...(asignado_id ? { asignado_id } : {}),
                ...(tipo === 'correctiva' && modalidad ? { modalidad } : {}),
                ...(especialidad ? { especialidad } : {}),
                ...(gama_id ? { gama_id } : {}),
                ...(fecha_programada ? { fecha_programada } : {}),
                ...(horas_estimadas !== null ? { horas_estimadas } : {}),
                ...(permiso ? { permiso } : {}),
              }
            : {}),
        },
      });
      let fallidas = 0;
      for (const f of fotos) await subirArchivo('orden', id, f.archivo).catch(() => fallidas++);
      avisos.ok(planifica ? 'Orden creada' : 'Aviso enviado: mantenimiento lo revisará');
      if (fallidas) avisos.error(`${fallidas} foto(s) no se han podido subir: añádelas desde la orden`);
      titulo = '';
      descripcion = '';
      riesgo = false;
      sintomas = [];
      impacto = [];
      otras = [];
      alarma = '';
      vaciarFotos();
      alCrear(id);
    });
  }
</script>

{#snippet opciones()}
  <h2 class="doc-seccion"><Icono nombre="calendar" tamano={17} />Cuándo y quién</h2>
  <div class="hoja-campos">
    <label class="campo">
      <span><Icono nombre="gauge" tamano={16} />Prioridad</span>
      <select bind:value={prioridad}>
        {#each Object.entries(PRIORIDADES) as [valor, nombre] (valor)}<option value={Number(valor)}>
            {nombre}
          </option>{/each}
      </select>
    </label>
    <label class="campo">
      <span><Icono nombre="calendar" tamano={16} />Día programado</span><CampoFecha
        min={fechaLocal()}
        bind:value={fecha_programada}
      />
    </label>
    {#await asignables then personas}
      <label class="campo">
        <span><Icono nombre="user" tamano={16} />Asignar a</span>
        <select bind:value={asignado_id}>
          <option value={0}>Sin asignar todavía</option>
          {#each personas as p (p.id)}
            <option value={p.id}>
              {p.nombre}{p.especialidad ? ` (${p.especialidad.replaceAll('_', ' ')})` : ''} · {p.ordenes_abiertas}
              {p.ordenes_abiertas === 1 ? 'orden' : 'órdenes'}{p.horas_pendientes
                ? `, ${numero(p.horas_pendientes)} h`
                : ''}{noEsta(p.no_esta)}
            </option>
          {/each}
        </select>
      </label>
    {/await}
    <label class="campo">
      <span><Icono nombre="wrench" tamano={16} />Especialidad</span>
      <SelectorMaestro lista="especialidades" vacio="Cualquiera" bind:valor={especialidad} />
    </label>
    <label class="campo">
      <span><Icono nombre="timer" tamano={16} />Horas estimadas{gama_id ? ' (vacío: las de la gama)' : ''}</span>
      <input placeholder="Añadir" type="number" max="1000" min="0" step="0.25" bind:value={horas_estimadas} />
    </label>
  </div>
  {#if tipo === 'correctiva'}
    <h2 class="doc-seccion"><Icono nombre="message-square" tamano={17} />Quién ha avisado</h2>
    <div class="hoja-campos">
      <label class="campo">
        <span><Icono nombre="message-square" tamano={16} />Cómo</span>
        <select bind:value={canal}>
          <option value="">Lo he visto yo</option>
          {#each Object.entries(CANALES) as [v, n] (v)}<option value={v}>Me han avisado {n}</option>{/each}
        </select>
      </label>
      {#if canal}
        {#await personas then lista}
          <label class="campo">
            <span><Icono nombre="user" tamano={16} />Quién</span>
            <select bind:value={avisado_por}>
              <option value={0}>Alguien sin cuenta</option>
              {#each lista as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
            </select>
          </label>
        {/await}
        {#if !avisado_por}
          <label class="campo">
            <span><Icono nombre="user" tamano={16} />Su nombre</span>
            <input required maxlength="120" placeholder="Obligatorio" bind:value={quien} />
          </label>
        {/if}
      {/if}
    </div>
  {/if}
  <h2 class="doc-seccion"><Icono nombre="list-checks" tamano={17} />Cómo</h2>
  <div class="hoja-campos">
    {#await gamas then lista}
      {#if lista.length}
        <label class="campo">
          <span><Icono nombre="list-checks" tamano={16} />Gama</span>
          <select bind:value={gama_id}>
            <option value={0}>Sin gama</option>
            {#each lista as g (g.id)}<option value={g.id}>{g.codigo} · {g.nombre}</option>{/each}
          </select><small class="muted">Pone la lista de pasos y los repuestos.</small>
        </label>
      {/if}
    {/await}
    {#if tipo === 'correctiva'}
      <label class="campo">
        <span><Icono nombre="shapes" tamano={16} />Modalidad</span>
        <select bind:value={modalidad}>
          <option value="">Según la prioridad (urgente y alta: inmediato)</option>
          <option value="inmediato">Correctivo inmediato</option>
          <option value="diferido">Correctivo diferido</option>
        </select>
      </label>
    {/if}
    <label class="campo">
      <span><Icono nombre="shield" tamano={16} />Permiso de trabajo</span>
      <select bind:value={permiso}>
        {#each Object.entries(PERMISOS_TRABAJO) as [v, n] (v)}<option value={v}>{n}</option>{/each}
      </select>
    </label>
  </div>
{/snippet}

{#snippet guardarAMedias()}
  <button class="btn" type="button" disabled={form.ocupado} onclick={guardarBorrador}>Guardar a medias</button>
{/snippet}

<PaginaFormulario
  icono="ordenes"
  seccion={activoFijo === null ? seccion : undefined}
  dentro={activoFijo !== null}
  lado={planifica ? opciones : undefined}
  titulo={planifica ? 'Nueva orden de trabajo' : 'Avisar de una avería'}
  accion={planifica ? 'Crear orden' : 'Enviar aviso'}
  ocupado={form.ocupado}
  error={form.error}
  onsubmit={enviar}
  {alCancelar}
  otra={guardarAMedias}
>
  {#if borrador}
    <p class="ya-avisado" role="status">
      <strong>Esto está guardado a medias: nadie lo ha recibido todavía.</strong>
      Cuando lo termines, pulsa «{planifica ? 'Crear orden' : 'Enviar aviso'}».
      {#if fotos.length}Las fotos no se guardan: añádelas al enviarlo.{/if}
      {#if riesgo}Si hay peligro, avisa ahora mismo de palabra.{/if}
    </p>
  {/if}
  {#if otros.length}
    <div class="ya-avisado" role="status">
      <strong>
        Tienes {otros.length === 1 ? 'un aviso a medias' : `${otros.length} avisos a medias`} sin enviar.
      </strong>
      <ul>
        {#each otros as b (b.id)}
          <li class="a-medias">
            <span>
              {b.datos.titulo || 'Sin título'}
              <span class="muted">{b.activo ?? 'Sin máquina'} · {fechaCorta(b.cambiado)}</span>
            </span>
            <button class="btn" type="button" disabled={form.ocupado} onclick={() => seguir(b)}>Seguir</button>
            <button class="btn sutil" type="button" disabled={form.ocupado} onclick={() => borrarBorrador(b.id)}>
              Borrar
            </button>
          </li>
        {/each}
      </ul>
    </div>
  {/if}
  {#if activoFijo === null}
    <label class="campo">
      <span><Icono nombre="activos" tamano={16} />Máquina</span>
      <select required bind:value={activo_id}>
        <option value="" disabled>Elige…</option>
        {#each activos as a (a.id)}<option value={a.id}>{a.codigo} · {a.nombre}</option>{/each}
      </select>
    </label>
  {/if}
  {#if planifica}
    <label class="campo">
      <span><Icono nombre="shapes" tamano={16} />Tipo</span>
      <select bind:value={tipo}>
        {#each Object.entries(TIPOS) as [valor, nombre] (valor)}<option value={valor}>{nombre}</option>{/each}
      </select>
    </label>
  {/if}
  {#if tipo === 'correctiva'}
    {#if maquina}<ElegirSintomas activo={maquina} elegidos={sintomas} cambiar={elegirSintomas} />{/if}
  {/if}
  <label class="campo">
    <span><Icono nombre="circle-alert" tamano={16} />Qué pasa</span><input
      placeholder="Obligatorio"
      required
      maxlength="160"
      bind:value={titulo}
    />
  </label>
  {#await abiertas then lista}
    {#if lista.length}
      <div class="ya-avisado" role="status">
        <strong>
          Ya hay {lista.length === 1 ? 'un aviso abierto' : `${lista.length} avisos abiertos`} de esta máquina.
        </strong>
        Si es lo mismo, ábrelo y añade lo que sepas en vez de avisar otra vez:
        <ul>
          {#each porParecido(lista, sintomas) as o (o.id)}
            <li>
              <a href={resolve('/ordenes/[id]', { id: String(o.id) })}>OT {o.id} · {o.titulo}</a>
              <span class="muted">({ESTADOS[o.estado].toLowerCase()}{o.maquina_parada ? ', máquina parada' : ''})</span>
              {#if o.iguales}<span class="chapa aviso sin-punto">Se nota lo mismo</span>{/if}
            </li>
          {/each}
        </ul>
      </div>
    {/if}
  {/await}
  {#if tipo === 'correctiva'}
    <fieldset class="estado-maquina">
      <legend>¿Cómo está la máquina?</legend>
      {#each ESTADOS_MAQUINA as e (e.valor)}
        <label class="opcion" class:parada={e.valor === 'parada'}>
          <input
            type="radio"
            name="estado-maquina"
            value={e.valor}
            bind:group={estadoMaquina}
            onchange={() => planifica && (prioridad = e.prioridad)}
          />
          {e.texto}
        </label>
      {/each}
    </fieldset>
    <label class="opcion parada">
      <input type="checkbox" bind:checked={riesgo} />
      Hay peligro para alguien o para el medio ambiente
    </label>
    {#if riesgo}
      <p class="peligro" role="alert">
        <strong>Aléjate y avisa ahora mismo de palabra a la persona responsable.</strong>
        Sigue las normas de emergencia del centro: este aviso no las sustituye.
      </p>
    {/if}
    <fieldset class="afecta">
      <legend>¿A qué afecta?</legend>
      {#each Object.entries(IMPACTOS) as [v, n] (v)}
        <label>
          <input type="checkbox" value={v} bind:group={impacto} />
          {n}
        </label>
      {/each}
    </fieldset>
    <label class="campo">
      <span><Icono nombre="circle-alert" tamano={16} />Alarma que sale</span>
      <input maxlength="200" placeholder="El número o el texto, si sale alguna" bind:value={alarma} />
    </label>
    {#if activos.length > 1}
      <label class="campo">
        <span><Icono nombre="activos" tamano={16} />Le pasa también a</span>
        <select bind:value={() => 0, (v) => v && (otras = [...otras, v])} disabled={otras.length >= 10}>
          <option value={0}>Añadir otra máquina…</option>
          {#each activos.filter((a) => a.id !== maquina && !otras.includes(a.id)) as a (a.id)}
            <option value={a.id}>{a.codigo} · {a.nombre}</option>
          {/each}
        </select>
      </label>
      {#each otras as id (id)}
        <button class="btn sutil" type="button" onclick={() => (otras = alternar(otras, id))}>
          Quitar {activos.find((a) => a.id === id)?.codigo ?? id}
        </button>
      {/each}
    {/if}
    <label class="campo">
      <span><Icono nombre="calendar" tamano={16} />Desde qué día</span><CampoFecha
        max={fechaLocal()}
        bind:value={detectada}
      /><small class="muted">Si no lo sabes, déjalo vacío.</small>
    </label>
  {/if}
  <label class="campo">
    <span><Icono nombre="file-text" tamano={16} />Detalles</span><textarea placeholder="Añadir" bind:value={descripcion}
    ></textarea><small class="muted">Cuándo empezó, ruidos, qué estabas haciendo…</small>
  </label>
  <div class="campo">
    <span><Icono nombre="camera" tamano={16} />Fotos</span>
    <ZonaSoltar activa={!form.ocupado} alSoltar={anadirFotos}>
      <div class="fila">
        <label class="btn">
          Hacer o elegir foto
          <input type="file" accept="image/*" multiple hidden onchange={elegirFotos} disabled={form.ocupado} />
        </label>
        <span class="muted solo-raton">o arrástralas aquí</span>
      </div>
      {#if fotos.length}
        <ul class="fotos">
          {#each fotos as f (f.url)}
            <li>
              <img src={f.url} alt={f.archivo.name} />
              <button
                type="button"
                class="btn sutil"
                aria-label={`Quitar ${f.archivo.name}`}
                disabled={form.ocupado}
                onclick={() => quitarFoto(f.url)}
              >
                Quitar
              </button>
            </li>
          {/each}
        </ul>
      {/if}
    </ZonaSoltar>
  </div>
</PaginaFormulario>

<style>
  .estado-maquina {
    display: grid;
    gap: 6px;
    border: 0;
    padding: 0;
    margin: 18px 0;
  }
  .estado-maquina legend {
    font-weight: 600;
    margin-bottom: 4px;
  }
  .opcion {
    display: flex;
    gap: 10px;
    align-items: center;
    padding: 10px 12px;
    border-radius: var(--radius);
    background: var(--panel-2);
    cursor: pointer;
  }
  .opcion:has(input:checked) {
    outline: 2px solid var(--accent);
  }
  .opcion.parada:has(input:checked) {
    outline-color: var(--danger);
  }
  .peligro {
    color: var(--danger);
  }
  .afecta {
    border: 0;
    padding: 0;
    margin: 18px 0;
    display: flex;
    flex-wrap: wrap;
    gap: 6px 16px;
  }
  .afecta legend {
    font-weight: 600;
    margin-bottom: 4px;
  }
  .fotos {
    list-style: none;
    padding: 0;
    margin: 12px 0 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
    gap: 10px;
  }
  .fotos li {
    display: grid;
    gap: 4px;
  }
  .fotos img {
    width: 100%;
    aspect-ratio: 4 / 3;
    object-fit: cover;
    border-radius: 6px;
    background: var(--panel-2);
    font-size: 12px;
  }
  .ya-avisado {
    margin: 10px 0;
    background: var(--accent-soft);
    padding: 10px 14px;
    border-radius: var(--radius);
  }
  .a-medias {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 10px;
    align-items: center;
  }
  .a-medias > span {
    flex: 1 1 220px;
  }
  .ya-avisado ul {
    margin: 6px 0 0;
    padding-left: 18px;
  }
</style>
