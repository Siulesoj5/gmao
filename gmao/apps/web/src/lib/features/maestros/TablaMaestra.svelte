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
  import { DETALLE_OPCIONAL, detallesDe, EN_MINUSCULAS, olvidarLista } from './listas.ts';

  type Lista = Parameters<typeof api<'GET', '/api/maestros/{lista}'>>[2]['params']['lista'];

  /**
   * Una tabla maestra sencilla (código, nombre y, en algunas, un dato más). El administrador añade códigos, cambia los
   * nombres en la misma fila y los da de baja con el interruptor; un código que no se ha usado nunca se puede borrar.
   * El código no cambia, porque lo guardan las órdenes y las averías.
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
  const form = new EstadoForm();
  // Las filas ya leídas, para avisar de códigos y nombres repetidos mientras se escribe, sin esperar al servidor.
  let leidas = $state.raw<Awaited<typeof datos>['filas']>([]);
  let detalles = $state.raw<string[]>([]);
  $effect(() => {
    void datos
      .then(async (d) => {
        leidas = d.filas;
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

  async function guardar(f: Fila, activo: boolean, n = nombre, d = detalle, num?: number | null) {
    const l = lista;
    const codigo = f.codigo;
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
  /** El clic derecho de una fila: cambiarla, darla de baja o volver a ponerla, borrarla si no se usa y copiar. */
  const menuFila = (f: Fila): EntradaMenu[] => [
    { titulo: f.nombre },
    editable && {
      texto: 'Cambiar',
      icono: 'pencil',
      hacer: () => {
        editando = f.codigo;
        nombre = f.nombre;
        detalle = f.detalle ?? '';
        numero = f.numero;
      },
    },
    editable && {
      texto: f.activo ? 'Dar de baja' : 'Volver a poner en uso',
      icono: f.activo ? 'eye-off' : 'eye',
      hacer: () => guardar(f, !f.activo, f.nombre, f.detalle ?? ''),
    },
    editable && f.usos === 0 && { texto: 'Borrar', icono: 'trash-2', peligro: true, hacer: () => borrar(f) },
    'raya',
    { texto: 'Copiar el código', icono: 'hash', hacer: () => copiar(f.codigo, 'Código copiado') },
    { texto: 'Copiar el nombre', icono: 'copy', hacer: () => copiar(f.nombre, 'Nombre copiado') },
  ];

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
      await api('POST', '/api/maestros/{lista}', {
        params: { lista },
        body: {
          codigo: nuevoCodigo.trim(),
          nombre: nuevoNombre.trim(),
          ...(nuevoDetalle ? { detalle: nuevoDetalle.trim() } : {}),
          ...(nuevoNumero ? { numero: nuevoNumero } : {}),
        },
      });
      avisos.ok('Añadido');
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
      (f) => (verBajas || f.activo) && `${f.codigo} ${f.nombre} ${f.detalle ?? ''}`.toLowerCase().includes(q),
    )}
    {@const maxUsos = Math.max(1, ...d.filas.map((f) => f.usos))}
    {@const bajas = d.filas.filter((f) => !f.activo).length}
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
    <div class="tabla-ancha">
      <table class="fija">
        <colgroup>
          <col style:width="125px" /><col />{#if d.detalle}<col style:width="135px" />{/if}{#if d.numero}<col
              style:width="105px"
            />{/if}<col style:width="110px" /><col style:width="72px" />{#if editable}<col style:width="160px" />{/if}
        </colgroup>
        <thead>
          <tr>
            <th>Código</th><th>Nombre</th>{#if d.detalle}<th>{d.detalle}</th>{/if}{#if d.numero}<th class="num">
                {d.numero}
              </th>{/if}<th>Dónde se usa</th><th>En uso</th>
            {#if editable}<th></th>{/if}
          </tr>
        </thead>
        <tbody>
          {#each filas as f (f.codigo)}
            <tr
              class:inactiva={!f.activo}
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
                <td class="nombre">{f.nombre}</td>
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
                  disabled={!editable}
                  cambiar={(v) => guardar(f, v, f.nombre, f.detalle ?? '')}
                />
              </td>
              {#if editable}
                <td class="acciones">
                  {#if editando === f.codigo}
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
        {#if editable}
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
              <td colspan="2"></td>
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
    {#if editable && cogido}
      <p class="error" role="status">El código {cogido.codigo} ya es de «{cogido.nombre}».</p>
    {:else if editable && yaEstan.length}
      <p class="aviso" role="status">
        Ya hay algo parecido: {yaEstan.map((f) => `«${f.nombre}»${f.activo ? '' : ' (de baja)'}`).join(', ')}.
      </p>
    {/if}
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <p class="muted nota">
      <Icono nombre="info" tamano={14} />El código no se puede cambiar porque lo guardan las órdenes y las averías.
    </p>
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
  .nota {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    margin-top: 10px;
  }
</style>
