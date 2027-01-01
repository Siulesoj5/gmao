<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import CampoSugerido from '#lib/ui/CampoSugerido.svelte';
  import { codigoDeNombre } from '#lib/ui/codigos.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { descargarCsv } from '#lib/ui/formato.ts';
  import Interruptor from '#lib/ui/Interruptor.svelte';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { menuContextual } from '#lib/ui/clic-derecho.ts';
  import type { EntradaMenu } from '#lib/ui/menu.svelte.ts';
  import { copiar } from '#lib/ui/portapapeles.ts';
  import { parecidos } from '#lib/ui/texto.ts';
  import GobiernoMaestro from './GobiernoMaestro.svelte';
  import RenombresPropuestos from './RenombresPropuestos.svelte';
  import { DETALLE_OPCIONAL, detallesDe, EN_MINUSCULAS, olvidarLista } from './listas.ts';
  import { ESTADO_MAESTRO, pasosDe } from './gobierno.ts';

  type Lista = Parameters<typeof api<'GET', '/api/maestros/{lista}'>>[2]['params']['lista'];

  /**
   * Una tabla maestra sencilla (código, nombre y, en algunas, un dato más). El administrador añade códigos, cambia los
   * nombres en la misma fila y los da de baja con el interruptor; un código que no se ha usado nunca se puede borrar.
   * El código no cambia, porque lo guardan las órdenes y las averías.
   *
   * Cada código tiene su estado: lo propuesto queda pendiente hasta que otra persona lo valida, y lo que deja de
   * usarse queda obsoleto sin perder lo que ya lo usaba. Quien administra una organización propone códigos al catálogo
   * común o añade los suyos propios (`local`), que solo ven ella y las de debajo. Cada fila dice si se puede cambiar.
   */
  let {
    lista,
    editable,
    titulo = true,
    uso = '',
    alCambiar,
  }: { lista: Lista; editable: boolean; titulo?: boolean; uso?: string; alCambiar?: () => void } = $props();
  let version = $state(0);
  const datos = $derived.by(() => {
    void version;
    return api('GET', '/api/maestros/{lista}', { params: { lista } });
  });
  let verBajas = $state(false);
  let buscar = $state('');
  let editando = $state<string | null>(null);
  let nombre = $state('');
  let detalle = $state('');
  let nuevoCodigo = $state('');
  let nuevoNombre = $state('');
  let nuevoDetalle = $state('');
  let numero = $state<number | null>(null);
  let nuevoNumero = $state<number | null>(null);
  let nuevoLocal = $state(false);
  /** Un cambio de estado que pide motivo, mientras se escribe. */
  let pidiendo = $state<{ f: Fila; estado: Estado; titulo: string; motivo: string } | null>(null);
  /** Un nombre nuevo que se propone (lo acepta otra persona), mientras se escribe. */
  let proponiendo = $state<{ f: Fila; nombre: string; motivo: string } | null>(null);
  /** Si la tabla pide validar los cambios (lo dice el servidor al leerla). */
  let validar = $state(false);
  let puedeProponer = $state(false);
  const form = new EstadoForm();
  // Las filas ya leídas, para avisar de códigos y nombres repetidos mientras se escribe, sin esperar al servidor.
  let leidas = $state.raw<Awaited<typeof datos>['filas']>([]);
  let detalles = $state.raw<string[]>([]);
  $effect(() => {
    void datos
      .then(async (d) => {
        leidas = d.filas;
        validar = d.validar;
        puedeProponer = d.puede_proponer;
        detalles = await detallesDe(lista, d.filas);
      })
      .catch(() => undefined);
  });
  const cogido = $derived(leidas.find((f) => f.codigo.toUpperCase() === nuevoCodigo.trim().toUpperCase()));
  const yaEstan = $derived(parecidos(nuevoNombre, leidas, (f) => f.nombre));
  // El código sale solo del nombre hasta que alguien lo escribe.
  let codigoTocado = $state(false);
  $effect(() => {
    if (codigoTocado) return;
    const c = codigoDeNombre(
      nuevoNombre,
      leidas.map((f) => f.codigo),
    );
    nuevoCodigo = EN_MINUSCULAS.includes(lista) ? c.toLowerCase() : c;
  });
  const cambiado = () => {
    olvidarLista(lista);
    version++;
    alCambiar?.();
  };

  /** Deja una fila como estaba. */
  const reponer = (l: Lista, f: Fila) =>
    api('PUT', '/api/maestros/{lista}/{codigo}', {
      params: { lista: l, codigo: f.codigo },
      body: {
        nombre: f.nombre,
        ...(f.detalle ? { detalle: f.detalle } : {}),
        numero: f.numero,
        activo: Boolean(f.activo),
      },
    });

  /** Un código que ya se usa, si la instalación pide validar, no cambia de nombre directamente: se propone. */
  const pideProponer = (f: Fila) => validar && f.usos > 0;

  async function guardar(f: Fila, activo: boolean, n = nombre, d = detalle, num?: number | null) {
    const l = lista;
    const codigo = f.codigo;
    if (pideProponer(f) && n.trim() !== f.nombre) {
      proponiendo = { f, nombre: n.trim(), motivo: '' };
      editando = null;
      return;
    }
    try {
      await api('PUT', '/api/maestros/{lista}/{codigo}', {
        params: { lista, codigo },
        body: {
          nombre: n.trim(),
          ...(d ? { detalle: d.trim() } : {}),
          ...(num === undefined ? {} : { numero: num }),
          activo,
        },
      });
      avisos.hecho(activo ? 'Guardado' : 'Dado de baja', () => reponer(l, f), cambiado);
      editando = null;
      cambiado();
    } catch (e) {
      avisos.error(e instanceof Error ? e.message : 'No se ha podido guardar');
    }
  }

  type Fila = Awaited<typeof datos>['filas'][number];
  type Estado = Fila['estado'];
  /** Lo que ya no se usa; lo propuesto, aunque aún no se ofrezca, se ve siempre para validarlo. */
  const deBaja = (f: Fila) => !f.activo && f.estado !== 'pendiente' && f.estado !== 'borrador';

  async function cambiarEstado(f: Fila, estado: Estado, motivo = '') {
    try {
      await api('POST', '/api/maestros/{lista}/{codigo}/estado', {
        params: { lista, codigo: f.codigo },
        body: { estado, ...(motivo ? { motivo } : {}) },
      });
      avisos.ok(`«${f.nombre}»: ${ESTADO_MAESTRO[estado].texto.toLowerCase()}`);
      pidiendo = null;
      cambiado();
    } catch (e) {
      avisos.error(e instanceof Error ? e.message : 'No se ha podido cambiar');
    }
  }
  /** El clic derecho de una fila: cambiarla, darla de baja o volver a ponerla, borrarla si no se usa y copiar. */
  const menuFila = (f: Fila): EntradaMenu[] => [
    { titulo: f.nombre },
    f.puede_cambiar && {
      texto: 'Cambiar',
      icono: 'pencil',
      hacer: () => {
        editando = f.codigo;
        nombre = f.nombre;
        detalle = f.detalle ?? '';
        numero = f.numero;
      },
    },
    // Quien no puede cambiar un código del catálogo común, o uno en uso si se pide validar, propone otro nombre.
    ((f.puede_cambiar && pideProponer(f)) || (!f.puede_cambiar && !f.local && puedeProponer)) && {
      texto: 'Proponer otro nombre',
      icono: 'message-square',
      hacer: () => (proponiendo = { f, nombre: f.nombre, motivo: '' }),
    },
    f.puede_cambiar &&
      (f.estado === 'activo' || f.estado === 'suspendido') && {
        texto: f.activo ? 'Dar de baja' : 'Volver a poner en uso',
        icono: f.activo ? 'eye-off' : 'eye',
        hacer: () => guardar(f, !f.activo, f.nombre, f.detalle ?? ''),
      },
    ...(f.puede_cambiar
      ? pasosDe(f.estado).map((p) => ({
          texto: p.texto,
          icono: p.icono,
          hacer: () =>
            p.motivo ? (pidiendo = { f, estado: p.estado, titulo: p.texto, motivo: '' }) : cambiarEstado(f, p.estado),
        }))
      : []),
    f.puede_cambiar && f.usos === 0 && { texto: 'Borrar', icono: 'trash-2', peligro: true, hacer: () => borrar(f) },
    'raya',
    { texto: 'Copiar el código', icono: 'hash', hacer: () => copiar(f.codigo, 'Código copiado') },
    { texto: 'Copiar el nombre', icono: 'copy', hacer: () => copiar(f.nombre, 'Nombre copiado') },
  ];

  async function proponer(p: { f: Fila; nombre: string; motivo: string }) {
    try {
      await api('POST', '/api/maestros/{lista}/{codigo}/renombre', {
        params: { lista, codigo: p.f.codigo },
        body: { nombre: p.nombre.trim(), motivo: p.motivo.trim() },
      });
      avisos.ok('Propuesto: el nombre cambia cuando otra persona lo acepte');
      proponiendo = null;
      cambiado();
    } catch (e) {
      avisos.error(e instanceof Error ? e.message : 'No se ha podido proponer');
    }
  }

  async function borrar(f: Fila) {
    const l = lista;
    try {
      await api('DELETE', '/api/maestros/{lista}/{codigo}', { params: { lista: l, codigo: f.codigo } });
      avisos.hecho(
        'Borrado',
        async () => {
          await api('POST', '/api/maestros/{lista}', {
            params: { lista: l },
            body: {
              codigo: f.codigo,
              nombre: f.nombre,
              ...(f.detalle ? { detalle: f.detalle } : {}),
              ...(f.numero ? { numero: f.numero } : {}),
            },
          });
          if (!f.activo) await reponer(l, f);
        },
        cambiado,
      );
      cambiado();
    } catch (e) {
      avisos.error(e instanceof Error ? e.message : 'No se ha podido borrar');
    }
  }

  function anadir(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const r = await api('POST', '/api/maestros/{lista}', {
        params: { lista },
        body: {
          codigo: nuevoCodigo.trim(),
          nombre: nuevoNombre.trim(),
          ...(nuevoDetalle ? { detalle: nuevoDetalle.trim() } : {}),
          ...(nuevoNumero ? { numero: nuevoNumero } : {}),
          ...(nuevoLocal ? { local: true } : {}),
        },
      });
      avisos.ok(r.estado === 'pendiente' ? 'Propuesto: queda pendiente de que otra persona lo valide' : 'Añadido');
      nuevoCodigo = nuevoNombre = nuevoDetalle = '';
      nuevoNumero = null;
      codigoTocado = false;
      cambiado();
    });
  }
</script>

<Cargando promesa={datos}>
  {#snippet children(d)}
    {@const q = buscar.trim().toLowerCase()}
    {@const filas = d.filas.filter(
      (f) =>
        (verBajas || !deBaja(f)) &&
        `${f.codigo} ${f.nombre} ${f.detalle ?? ''} ${f.sinonimos.join(' ')}`.toLowerCase().includes(q),
    )}
    {@const maxUsos = Math.max(1, ...d.filas.map((f) => f.usos))}
    {@const bajas = d.filas.filter(deBaja).length}
    {@const anade = editable || d.puede_proponer || d.puede_local}
    {@const conAcciones = anade || d.filas.some((f) => f.puede_cambiar)}
    <div class="cabeza-tabla">
      <div>
        {#if titulo}<h2>{d.nombre}</h2>{/if}
        {#if uso}<p class="muted uso">{uso} Un código usado no se borra: se da de baja.</p>{/if}
      </div>
      <div class="herramientas">
        <input type="search" placeholder="Buscar código o nombre" aria-label="Buscar" bind:value={buscar} />
        {#if bajas}<Interruptor bind:marcado={verBajas} texto="Ver de baja ({bajas})" borde />{/if}
        <button
          class="btn"
          type="button"
          onclick={() =>
            descargarCsv(
              `${lista}.csv`,
              [
                'Código',
                'Nombre',
                ...(d.detalle ? [d.detalle] : []),
                ...(d.numero ? [d.numero] : []),
                'Usos',
                'En uso',
              ],
              d.filas.map((f) => [
                f.codigo,
                f.nombre,
                ...(d.detalle ? [f.detalle ?? ''] : []),
                ...(d.numero ? [f.numero ?? ''] : []),
                f.usos,
                f.activo ? 'sí' : 'no',
              ]),
            )}
        >
          <Icono nombre="download" tamano={15} />Exportar
        </button>
      </div>
    </div>
    {#if pidiendo}
      {@const p = pidiendo}
      <form
        class="pidiendo"
        onsubmit={(e) => {
          e.preventDefault();
          void cambiarEstado(p.f, p.estado, p.motivo.trim());
        }}
      >
        <strong>{p.titulo}: «{p.f.nombre}»</strong>
        <input bind:value={p.motivo} maxlength="300" required placeholder="Motivo (queda en la auditoría)" />
        <button class="btn primario peq" disabled={!p.motivo.trim()}>Hecho</button>
        <button class="btn sutil peq" type="button" onclick={() => (pidiendo = null)}>Cancelar</button>
      </form>
    {/if}
    {#if proponiendo}
      {@const p = proponiendo}
      <form
        class="pidiendo"
        onsubmit={(e) => {
          e.preventDefault();
          void proponer(p);
        }}
      >
        <strong>Otro nombre para «{p.f.nombre}» ({p.f.codigo})</strong>
        <input bind:value={p.nombre} maxlength="120" required aria-label="Nombre nuevo" placeholder="Nombre nuevo" />
        <input bind:value={p.motivo} maxlength="300" required placeholder="Por qué (lo ve quien lo acepta)" />
        <button
          class="btn primario peq"
          disabled={!p.motivo.trim() || !p.nombre.trim() || p.nombre.trim() === p.f.nombre}
        >
          Proponer
        </button>
        <button class="btn sutil peq" type="button" onclick={() => (proponiendo = null)}>Cancelar</button>
        <span class="muted pequeno ancho">
          El código no cambia. {p.f.usos ? `Se usa ${p.f.usos} ${p.f.usos === 1 ? 'vez' : 'veces'}: ` : ''}el nombre
          nuevo vale cuando otra persona que pueda cambiarlo lo acepte.
        </span>
      </form>
    {/if}
    <RenombresPropuestos {lista} {version} alCambiar={cambiado} />
    <div class="tabla-ancha">
      <table class="fija">
        <colgroup>
          <col style:width="125px" /><col />{#if d.detalle}<col style:width="135px" />{/if}{#if d.numero}<col
              style:width="105px"
            />{/if}<col style:width="110px" /><col style:width="72px" />{#if conAcciones}<col
              style:width="160px"
            />{/if}
        </colgroup>
        <thead>
          <tr>
            <th>Código</th><th>Nombre</th>{#if d.detalle}<th>{d.detalle}</th>{/if}{#if d.numero}<th class="num">
                {d.numero}
              </th>{/if}<th>Dónde se usa</th><th>En uso</th>
            {#if conAcciones}<th></th>{/if}
          </tr>
        </thead>
        <tbody>
          {#each filas as f (f.codigo)}
            <tr
              class:inactiva={deBaja(f)}
              class:editando={editando === f.codigo}
              use:menuContextual={() => (editando === f.codigo ? [] : menuFila(f))}
            >
              <td class="recorta" title={f.codigo}><span class="codigo">{f.codigo}</span></td>
              {#if editando === f.codigo}
                <td><input class="en-fila" aria-label="Nombre" maxlength="120" bind:value={nombre} /></td>
                {#if d.detalle}<td>
                    <CampoSugerido
                      class="en-fila"
                      aria-label={d.detalle}
                      maxlength={60}
                      opciones={detalles}
                      bind:valor={detalle}
                    />
                  </td>{/if}
                {#if d.numero}<td>
                    <input
                      class="en-fila"
                      type="number"
                      min="1"
                      max="240"
                      step="1"
                      aria-label={d.numero}
                      bind:value={numero}
                    />
                  </td>{/if}
              {:else}
                <td class="nombre">
                  {f.nombre}
                  {#if f.sinonimos.length}<span class="muted">({f.sinonimos.join(', ')})</span>{/if}
                  {#if f.estado !== 'activo' && f.estado !== 'suspendido'}
                    <span class="chapa {ESTADO_MAESTRO[f.estado].tono}">{ESTADO_MAESTRO[f.estado].texto}</span>
                  {/if}
                  {#if f.sustituido_por}<span class="muted pequeno">→ se usa {f.sustituido_por}</span>{/if}
                  {#if f.local}<span class="chapa violeta" title="Solo lo ven {f.local} y las de debajo">
                      Propio de {f.local}
                    </span>{/if}
                  {#if f.estado === 'pendiente' && f.propuesto_por}
                    <span class="muted pequeno">· propuesto por {f.propuesto_por}</span>
                  {/if}
                </td>
                {#if d.detalle}<td class="muted">{f.detalle}</td>{/if}
                {#if d.numero}<td class="num">{f.numero ?? '—'}</td>{/if}
              {/if}
              <td>
                {#if f.usos}
                  <span class="usos">
                    <span class="barra" style:width="{Math.max(3, (f.usos / maxUsos) * 70)}px"></span>
                    {f.usos}
                    {f.usos === 1 ? 'uso' : 'usos'}
                  </span>
                {:else}<span class="muted">Sin usar</span>{/if}
              </td>
              <td>
                <Interruptor
                  marcado={Boolean(f.activo)}
                  etiqueta="{f.nombre} en uso"
                  disabled={!f.puede_cambiar || (f.estado !== 'activo' && f.estado !== 'suspendido')}
                  cambiar={(v) => guardar(f, v, f.nombre, f.detalle ?? '')}
                />
              </td>
              {#if conAcciones}
                <td class="acciones">
                  {#if !f.puede_cambiar}
                    <!-- Ni la cambia ni la borra quien no puede. -->
                  {:else if editando === f.codigo}
                    <button
                      class="btn primario peq"
                      type="button"
                      onclick={() =>
                        guardar(f, Boolean(f.activo), nombre, detalle, d.numero ? (numero ?? null) : undefined)}
                    >
                      Guardar
                    </button>
                    <button class="btn sutil peq" type="button" onclick={() => (editando = null)}>Cancelar</button>
                  {:else}
                    <button
                      class="icono"
                      type="button"
                      aria-label="Cambiar {f.nombre}"
                      onclick={() => {
                        editando = f.codigo;
                        nombre = f.nombre;
                        detalle = f.detalle ?? '';
                        numero = f.numero;
                      }}
                    >
                      <Icono nombre="pencil" tamano={15} />
                    </button>
                    {#if f.usos === 0}
                      <button class="icono" type="button" aria-label="Borrar {f.nombre}" onclick={() => borrar(f)}>
                        <Icono nombre="x" tamano={15} />
                      </button>
                    {/if}
                  {/if}
                </td>
              {/if}
            </tr>
          {:else}
            <tr>
              <td colspan="7" class="muted">{q ? 'Nada coincide con la búsqueda.' : 'Todavía no hay ninguno.'}</td>
            </tr>
          {/each}
        </tbody>
        {#if anade}
          <tfoot>
            <tr>
              <td>
                <input
                  data-solo="codigo"
                  class="en-fila"
                  form="nuevo-{lista}"
                  placeholder="Código"
                  aria-label="Código nuevo"
                  required
                  maxlength="20"
                  aria-invalid={Boolean(cogido)}
                  oninput={() => (codigoTocado = nuevoCodigo.trim() !== '')}
                  bind:value={nuevoCodigo}
                />
              </td>
              <td>
                <input
                  class="en-fila"
                  form="nuevo-{lista}"
                  placeholder="Nombre"
                  aria-label="Nombre nuevo"
                  required
                  maxlength="120"
                  bind:value={nuevoNombre}
                />
              </td>
              {#if d.detalle}
                <td>
                  <CampoSugerido
                    class="en-fila"
                    form="nuevo-{lista}"
                    placeholder={d.detalle}
                    aria-label="{d.detalle} nuevo"
                    required={!DETALLE_OPCIONAL.includes(lista)}
                    maxlength={60}
                    opciones={detalles}
                    bind:valor={nuevoDetalle}
                  />
                </td>
              {/if}
              {#if d.numero}<td>
                  <input
                    class="en-fila"
                    type="number"
                    min="1"
                    max="240"
                    step="1"
                    form="nuevo-{lista}"
                    placeholder="Meses"
                    aria-label="{d.numero} nuevo"
                    bind:value={nuevoNumero}
                  />
                </td>{/if}
              <td colspan="2">
                {#if d.puede_local}
                  <label class="propio" title="Solo lo verán tu organización y las de debajo">
                    <input type="checkbox" form="nuevo-{lista}" bind:checked={nuevoLocal} />Solo para mi organización
                  </label>
                {/if}
              </td>
              <td class="acciones">
                <form id="nuevo-{lista}" onsubmit={anadir}>
                  <button class="btn peq" disabled={form.ocupado}><Icono nombre="plus" tamano={14} />Añadir</button>
                </form>
              </td>
            </tr>
          </tfoot>
        {/if}
      </table>
    </div>
    {#if anade && !editable && !nuevoLocal}
      <p class="muted pequeno">
        Lo que añadas al catálogo común queda propuesto hasta que la organización central lo valide.
      </p>
    {:else if anade && d.validar && !nuevoLocal}
      <p class="muted pequeno">Los códigos nuevos quedan pendientes hasta que otra persona los valide.</p>
    {/if}
    {#if anade && cogido}
      <p class="error" role="status">El código {cogido.codigo} ya es de «{cogido.nombre}».</p>
    {:else if anade && yaEstan.length}
      <p class="aviso" role="status">
        Ya hay algo parecido: {yaEstan.map((f) => `«${f.nombre}»${f.activo ? '' : ' (de baja)'}`).join(', ')}.
      </p>
    {/if}
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <p class="muted nota">
      <Icono nombre="info" tamano={14} />El código no se puede cambiar porque lo guardan las órdenes y las averías.
    </p>
    <GobiernoMaestro {lista} datos={d} {anade} alCambiar={cambiado} />
  {/snippet}
</Cargando>

<style>
  .cabeza-tabla {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
    flex-wrap: wrap;
    margin-bottom: 12px;
  }
  .cabeza-tabla h2 {
    margin: 0;
    font-size: 18px;
  }
  .uso {
    margin: 4px 0 0;
    font-size: 13.5px;
  }
  .fija {
    table-layout: fixed;
    width: 100%;
  }
  /* Con sitio para el nombre: si no cabe, la tabla se desplaza a los lados. En el móvil las filas van apiladas. */
  @media (min-width: 721px) {
    .fija {
      min-width: 740px;
    }
  }
  .nombre {
    white-space: normal;
  }
  .recorta {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .editando td {
    background: color-mix(in srgb, var(--accent) 6%, transparent);
  }
  td :global(.en-fila) {
    width: 100%;
    border: 0;
    border-bottom: 1.5px solid var(--border);
    background: transparent;
    padding: 4px 2px;
    font: inherit;
  }
  td :global(.en-fila:focus) {
    outline: none;
    border-bottom-color: var(--accent);
  }
  .usos {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    color: var(--muted);
    font-size: 13.5px;
  }
  .barra {
    height: 5px;
    border-radius: 3px;
    background: var(--accent);
  }
  .acciones {
    text-align: right;
    white-space: nowrap;
  }
  .acciones .btn + .btn {
    margin-left: 6px;
  }
  .icono {
    border: 0;
    background: transparent;
    color: var(--muted);
    padding: 4px;
    border-radius: 5px;
    cursor: pointer;
    display: inline-flex;
  }
  .icono:hover {
    color: var(--text);
    background: var(--panel-2);
  }
  tfoot td {
    border-bottom: 0;
    border-top: 1px solid var(--border);
  }
  .pidiendo {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    padding: 8px 10px;
    margin-bottom: 10px;
    border: 1px solid var(--border);
    border-radius: 8px;
  }
  .pidiendo input {
    flex: 1 1 260px;
  }
  .pidiendo .ancho {
    flex-basis: 100%;
  }
  .propio {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
  }
  .pequeno {
    font-size: 12.5px;
  }
  .nombre .chapa {
    margin-left: 6px;
  }
  .nota {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    margin-top: 10px;
  }
</style>
