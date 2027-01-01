<script lang="ts">
  import Icono from '#lib/features/marco/Icono.svelte';
  import { api } from '#lib/api/client.ts';
  import { TIPOS_PROVEEDOR } from '#lib/features/proveedores/etiquetas.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import CampoSugerido from '#lib/ui/CampoSugerido.svelte';
  import { codigoDeNombre } from '#lib/ui/codigos.ts';
  import CampoCodigo from '#lib/ui/CampoCodigo.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { normalizar, parecidos } from '#lib/ui/texto.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { type Anadido, altaRapida, direccionDe, nombreDe } from './alta-rapida.svelte.ts';
  import { DETALLE_OPCIONAL, detallesDe, EN_MINUSCULAS, leerLista, olvidarLista } from './listas.ts';
  import SelectorMaestro from './SelectorMaestro.svelte';
  import SelectorUbicacion from './SelectorUbicacion.svelte';
  import { type QueAlta, tablaDe } from './tablas.ts';

  /**
   * La ventana para añadir a una tabla maestra lo que falta, sin perder lo que se lleva escrito en el formulario de
   * detrás. Propone un código libre y, si ya hay algo que se llama casi igual, lo ofrece para no repetirlo.
   */
  let { que, texto }: { que: QueAlta; texto: string } = $props();
  // La ventana se vuelve a crear cada vez que se abre: lo de fuera no cambia mientras está abierta.
  // svelte-ignore state_referenced_locally
  const q = que;
  // svelte-ignore state_referenced_locally
  let nombre = $state(texto);
  let codigo = $state('');
  let codigoTocado = $state(false);
  let detalle = $state('');
  let ubicacion_id = $state(0);
  let subunidad_id = $state(0);
  let unidad = $state('ud');
  let parecido_motivo = $state('');
  let tipoProveedor = $state<keyof typeof TIPOS_PROVEEDOR>(
    q.tipo === 'proveedor' && q.servicio ? 'servicio_tecnico' : 'repuestos',
  );
  let homologado = $state(q.tipo === 'proveedor' && Boolean(q.homologado));
  const tabla = tablaDe(leerSesion(), q);
  const form = new EstadoForm();

  interface Existente extends Anadido {
    detalle?: string | null;
  }
  interface Datos {
    existentes: Existente[];
    /** Cómo se llama el dato de más de la tabla (norma, unidad, grupo…), o null. */
    detalle: string | null;
    subunidades: { id: number; nombre: string; clase: string }[];
  }
  const SIN = { detalle: null, subunidades: [] };
  async function leer(): Promise<Datos> {
    if (q.tipo === 'maestro') {
      const t = await leerLista(q.lista);
      return { ...SIN, detalle: t.detalle, existentes: t.filas.filter((f) => f.activo).map((f) => ({ ...f, id: 0 })) };
    }
    if (q.tipo === 'ubicacion') {
      const l = await api('GET', '/api/ubicaciones');
      return { ...SIN, existentes: l.filter((u) => u.activo).map((u) => ({ id: u.id, codigo: '', nombre: u.ruta })) };
    }
    if (q.tipo === 'proveedor')
      return { ...SIN, existentes: (await api('GET', '/api/proveedores')).filter((p) => p.activo) };
    if (q.tipo === 'repuesto') {
      const l = await api('GET', '/api/almacen/repuestos');
      return {
        ...SIN,
        existentes: l.filter((r) => r.activo).map((r) => ({ id: r.id, codigo: r.codigo, nombre: r.descripcion })),
      };
    }
    const t = await api('GET', '/api/taxonomia');
    if (q.tipo === 'clase') return { ...SIN, existentes: t.clases.filter((c) => c.activo) };
    const clases = t.clases.filter((c) => c.activo && (!q.clase_id || c.id === q.clase_id));
    const subs = clases.flatMap((c) =>
      c.subunidades.filter((s) => s.activo).map((s) => ({ id: s.id, nombre: s.nombre, clase: c.nombre, s })),
    );
    return {
      detalle: null,
      subunidades: subs,
      existentes: subs.flatMap((x) => x.s.elementos.filter((e) => e.activo)),
    };
  }
  let datos = $state.raw<Datos>({ ...SIN, existentes: [] });
  // Los códigos de baja también cuentan como ocupados: el servidor no deja repetirlos.
  let ocupados = $state.raw<{ codigo: string; nombre: string }[]>([]);
  let listo = $state(false);
  void form.run(async () => {
    datos = await leer();
    ocupados =
      q.tipo === 'maestro'
        ? (await leerLista(q.lista)).filas
        : q.tipo === 'proveedor'
          ? await api('GET', '/api/proveedores')
          : datos.existentes;
    if (q.tipo === 'maestro') detalles = await detallesDe(q.lista, datos.existentes);
    listo = true;
  });

  const conCodigo = q.tipo !== 'ubicacion';
  const max = q.tipo === 'clase' || q.tipo === 'elemento' ? 10 : q.tipo === 'repuesto' ? 40 : 20;
  const detalleOpcional = q.tipo === 'maestro' && DETALLE_OPCIONAL.includes(q.lista);
  const minusculas = q.tipo === 'maestro' && EN_MINUSCULAS.includes(q.lista);
  $effect(() => {
    if (codigoTocado) return;
    const c = codigoDeNombre(
      nombre,
      ocupados.map((o) => o.codigo),
      max,
    );
    codigo = minusculas ? c.toLowerCase() : c;
  });
  const yaEstan = $derived(parecidos(nombre, datos.existentes, (x) => x.nombre));
  let detalles = $state.raw<string[]>([]);

  function usar(x: Existente) {
    altaRapida.cerrar({ id: x.id, codigo: x.codigo, nombre: x.nombre });
  }

  /** Lo propuesto al catálogo común queda pendiente de validar: no se elige hasta que esté en uso. */
  let pendiente = false;
  async function crear(): Promise<number> {
    const b = { codigo: codigo.trim(), nombre: nombre.trim() };
    pendiente = false;
    if (q.tipo === 'maestro') {
      const r = await api('POST', '/api/maestros/{lista}', {
        params: { lista: q.lista },
        body: { ...b, ...(datos.detalle ? { detalle: detalle.trim() } : {}) },
      });
      pendiente = r.estado !== 'activo';
      olvidarLista(q.lista);
      return 0;
    }
    if (q.tipo === 'ubicacion')
      return (await api('POST', '/api/ubicaciones', { body: { nombre: b.nombre, padre_id: ubicacion_id || null } })).id;
    if (q.tipo === 'proveedor')
      return (await api('POST', '/api/proveedores', { body: { ...b, tipo: tipoProveedor, homologado } })).id;
    if (q.tipo === 'clase') return (await api('POST', '/api/taxonomia/clases', { body: b })).id;
    if (q.tipo === 'elemento')
      return (await api('POST', '/api/taxonomia/elementos', { body: { ...b, subunidad_id } })).id;
    return (
      await api('POST', '/api/almacen/repuestos', {
        body: { codigo: b.codigo, descripcion: b.nombre, unidad, precio: 0, parecido_motivo: parecido_motivo.trim() },
      })
    ).id;
  }

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const id = await crear();
      if (pendiente) {
        avisos.ok('Propuesto: se podrá elegir cuando otra persona lo valide');
        altaRapida.cerrar(null);
        return;
      }
      avisos.ok('Añadido a la lista');
      altaRapida.cerrar({ id, codigo: codigo.trim(), nombre: nombre.trim() });
    });
  }

  let caja = $state<HTMLElement>();
  $effect(() => caja?.querySelector<HTMLInputElement>('input')?.focus());
  function teclas(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      altaRapida.cerrar(null);
    } else if (e.key === 'Tab' && caja) {
      // El foco no sale de la ventana.
      const f = [...caja.querySelectorAll<HTMLElement>('input, select, button')].filter((x) => x.tabIndex >= 0);
      const borde = e.shiftKey ? f[0] : f.at(-1);
      if (document.activeElement === borde) {
        e.preventDefault();
        (e.shiftKey ? f.at(-1) : f[0])?.focus();
      }
    }
  }
</script>

<div class="fondo" role="presentation">
  <div
    class="ventana"
    role="dialog"
    aria-modal="true"
    aria-labelledby="titulo-alta-rapida"
    tabindex="-1"
    bind:this={caja}
    onkeydown={teclas}
  >
    <form class="formulario" onsubmit={guardar}>
      <h2 id="titulo-alta-rapida">Añadir {nombreDe(q)}</h2>
      <label class="campo">
        <span><Icono nombre="tag" tamano={16} />{q.tipo === 'repuesto' ? 'Descripción' : 'Nombre'}</span>
        <input
          placeholder="Obligatorio"
          required
          maxlength={q.tipo === 'ubicacion' ? 80 : 120}
          autocomplete="off"
          bind:value={nombre}
        />
      </label>
      {#if yaEstan.length}
        <div class="parecidos" role="status">
          <span>Ya hay algo parecido. ¿Es alguno de estos?</span>
          {#each yaEstan as x (`${x.id}-${x.codigo}`)}
            <button class="btn" type="button" onclick={() => usar(x)}>
              Usar «{x.nombre}»{normalizar(x.nombre) === normalizar(nombre) ? ' (es el mismo)' : ''}
            </button>
          {/each}
        </div>
      {/if}
      {#if conCodigo}
        <CampoCodigo
          bind:valor={codigo}
          existentes={ocupados}
          {max}
          {minusculas}
          alEscribir={() => (codigoTocado = true)}
        />
      {/if}
      {#if datos.detalle}
        <label class="campo">
          <span><Icono nombre="info" tamano={16} />{datos.detalle}{detalleOpcional ? ' (opcional)' : ''}</span>
          <CampoSugerido
            placeholder="Añadir"
            required={!detalleOpcional}
            maxlength={60}
            opciones={detalles}
            bind:valor={detalle}
          />
        </label>
      {/if}
      {#if q.tipo === 'ubicacion'}
        <SelectorUbicacion
          etiqueta="Dentro de"
          vacio="En ninguna: es una nave o un edificio"
          fijo
          bind:valor={ubicacion_id}
        />
      {:else if q.tipo === 'elemento'}
        <label class="campo">
          <span><Icono nombre="list-tree" tamano={16} />Parte de la máquina</span>
          <select required bind:value={subunidad_id}>
            <option value={0} disabled>Elige…</option>
            {#each datos.subunidades as s (s.id)}
              <option value={s.id}>{q.clase_id ? s.nombre : `${s.clase} › ${s.nombre}`}</option>
            {/each}
          </select>
        </label>
      {:else if q.tipo === 'repuesto'}
        <label class="campo">
          <span><Icono nombre="ruler" tamano={16} />Unidad</span><SelectorMaestro
            lista="unidades"
            guarda="detalle"
            fijo
            bind:valor={unidad}
          />
        </label>
        {#if parecido_motivo || form.error.startsWith('Se parece a')}
          <label class="campo">
            <span><Icono nombre="info" tamano={16} />En qué se diferencia</span>
            <input placeholder="Obligatorio si es otro" maxlength="300" bind:value={parecido_motivo} />
          </label>
        {/if}
        <p class="muted">El precio, el proveedor y los mínimos se ponen luego en su ficha del almacén.</p>
      {:else if q.tipo === 'proveedor'}
        <label class="campo">
          <span><Icono nombre="shapes" tamano={16} />Tipo</span>
          <select bind:value={tipoProveedor}>
            {#each Object.entries(TIPOS_PROVEEDOR) as [v, n] (v)}<option value={v}>{n}</option>{/each}
          </select>
        </label>
        <label class="fila"><input type="checkbox" bind:checked={homologado} /> Está homologado</label>
        {#if q.homologado && !homologado}
          <p class="aviso">Sin homologar se guarda, pero no se le pueden encargar trabajos.</p>
        {/if}
        <p class="muted">El NIF, el contacto y el resto se completan luego en su ficha.</p>
      {/if}
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      <div class="fila">
        <button class="btn primario" disabled={form.ocupado || !listo}>Añadir</button>
        <button class="btn sutil" type="button" onclick={() => altaRapida.cerrar(null)}>Cancelar</button>
        {#if tabla}
          <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- la dirección sale de resolve() -->
          <a class="tabla" href={direccionDe(tabla)} target="_blank" rel="noopener">Abrir {tabla.nombre}</a>
        {/if}
      </div>
    </form>
  </div>
</div>

<style>
  /* Por debajo del menú de los desplegables (1000), que también se usa dentro de la ventana. */
  .fondo {
    position: fixed;
    inset: 0;
    z-index: 900;
    display: grid;
    place-items: center;
    padding: 16px;
    background: rgb(2 6 23 / 0.5);
  }
  .ventana {
    width: min(460px, 100%);
    max-height: 100%;
    overflow-y: auto;
    padding: 20px 22px;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 12px;
    outline: none;
  }
  form {
    margin: 0;
  }
  .ventana :global(.formulario .campo) {
    grid-template-columns: 145px minmax(0, 1fr);
  }
  .tabla {
    margin-left: auto;
    font-size: 13.5px;
  }
  .muted {
    font-size: 13px;
  }
  .parecidos {
    margin-top: 10px;
    display: grid;
    gap: 6px;
    justify-items: start;
    font-size: 13.5px;
  }
</style>
