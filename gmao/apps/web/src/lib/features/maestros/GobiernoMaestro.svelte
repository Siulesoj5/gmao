<script lang="ts">
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import { aObjetos, type Celda, leerCsv, leerXlsx } from '#lib/features/importar/hoja.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { DIMENSIONES, ESTADO_MAESTRO } from './gobierno.ts';
  import type { ListaMaestra, TablaLeida } from './listas.ts';

  /**
   * Lo que gobierna una tabla maestra además de sus filas: los posibles duplicados (para consolidarlos a mano; nunca
   * se juntan solos), los códigos de otros sistemas y los nombres en otros idiomas de cada código, la carga desde una
   * hoja de cálculo (primero se ve qué falla y qué puede estar repetido) y, en las unidades, la conversión entre las
   * de la misma magnitud.
   */
  let {
    lista,
    datos,
    anade,
    alCambiar,
  }: { lista: ListaMaestra; datos: TablaLeida; anade: boolean; alCambiar: () => void } = $props();

  type Panel = 'duplicados' | 'externos' | 'cargar' | 'unidades';
  let abierto = $state<Panel | null>(null);
  const abrir = (p: Panel) => (abierto = abierto === p ? null : p);
  const puede = (codigo: string) => datos.filas.find((f) => f.codigo === codigo)?.puede_cambiar ?? false;
  const nombreDe = (codigo: string) => datos.filas.find((f) => f.codigo === codigo)?.nombre ?? codigo;
  type Corto = Pareja['a'];
  /** Como en el servidor: se consolida uno activo o suspendido en otro activo, y uno común nunca en uno propio. */
  const consolidable = (origen: Corto, en: Corto) =>
    puede(origen.codigo) &&
    (origen.estado === 'activo' || origen.estado === 'suspendido') &&
    en.estado === 'activo' &&
    !(origen.local === null && en.local !== null);

  // ── Posibles duplicados ───────────────────────────────────────────────────────────────────────────────
  type Pareja = Respuesta<'/api/maestros/{lista}/duplicados'>[number];
  let parejas = $state<Pareja[] | null>(null);
  let consolidando = $state<{ origen: string; en: string; motivo: string } | null>(null);
  async function buscarDuplicados() {
    try {
      parejas = await api('GET', '/api/maestros/{lista}/duplicados', { params: { lista } });
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }
  $effect(() => {
    if (abierto === 'duplicados') void buscarDuplicados();
  });
  async function consolidar(e: SubmitEvent) {
    e.preventDefault();
    if (!consolidando) return;
    const { origen, en, motivo } = consolidando;
    try {
      await api('POST', '/api/maestros/{lista}/{codigo}/consolidar', {
        params: { lista, codigo: origen },
        body: { en, motivo: motivo.trim() },
      });
      avisos.ok(`«${nombreDe(origen)}» queda obsoleto: se usa ${en} en su lugar`);
      consolidando = null;
      alCambiar();
      await buscarDuplicados();
    } catch (er) {
      avisos.error(mensajeDeError(er));
    }
  }

  // ── Otros sistemas e idiomas ──────────────────────────────────────────────────────────────────────────
  type Externo = Respuesta<'/api/maestros/{lista}/{codigo}/externos'>[number];
  let elegido = $state('');
  let externos = $state<Externo[]>([]);
  let sistema = $state('');
  let codigoExterno = $state('');
  let idioma = $state('en');
  let traduccion = $state('');
  let sinonimos = $state('');
  const fila = $derived(datos.filas.find((f) => f.codigo === elegido));
  async function leerExternos() {
    if (!elegido) return (externos = []);
    try {
      externos = await api('GET', '/api/maestros/{lista}/{codigo}/externos', { params: { lista, codigo: elegido } });
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }
  $effect(() => {
    void elegido;
    void leerExternos();
    traduccion = fila?.traducciones[idioma] ?? '';
    sinonimos = fila?.sinonimos.join(', ') ?? '';
  });
  async function guardarSinonimos(e: SubmitEvent) {
    e.preventDefault();
    try {
      await api('PUT', '/api/maestros/{lista}/{codigo}/sinonimos', {
        params: { lista, codigo: elegido },
        body: {
          sinonimos: sinonimos
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean),
        },
      });
      avisos.ok('Guardado');
      alCambiar();
    } catch (er) {
      avisos.error(mensajeDeError(er));
    }
  }
  async function anadirExterno(e: SubmitEvent) {
    e.preventDefault();
    try {
      await api('POST', '/api/maestros/{lista}/{codigo}/externos', {
        params: { lista, codigo: elegido },
        body: { sistema: sistema.trim(), codigo_externo: codigoExterno.trim() },
      });
      sistema = codigoExterno = '';
      await leerExternos();
      alCambiar();
    } catch (er) {
      avisos.error(mensajeDeError(er));
    }
  }
  async function quitarExterno(s: string) {
    try {
      await api('DELETE', '/api/maestros/{lista}/{codigo}/externos/{sistema}', {
        params: { lista, codigo: elegido, sistema: s },
      });
      await leerExternos();
      alCambiar();
    } catch (er) {
      avisos.error(mensajeDeError(er));
    }
  }
  async function guardarTraduccion(e: SubmitEvent) {
    e.preventDefault();
    try {
      await api('PUT', '/api/maestros/{lista}/{codigo}/traducciones/{idioma}', {
        params: { lista, codigo: elegido, idioma: idioma.trim().toLowerCase() },
        body: { nombre: traduccion.trim() },
      });
      avisos.ok(traduccion.trim() ? 'Nombre guardado' : 'Nombre quitado');
      alCambiar();
    } catch (er) {
      avisos.error(mensajeDeError(er));
    }
  }

  // ── Cargar desde una hoja de cálculo ──────────────────────────────────────────────────────────────────
  type Carga = Awaited<ReturnType<typeof api<'POST', '/api/maestros/{lista}/importar'>>>;
  const ALIAS: Record<string, string> = { simbolo: 'detalle', descripcion: 'detalle', denominacion: 'nombre' };
  let leidas = $state<Record<string, unknown>[]>([]);
  let archivo = $state('');
  let prueba = $state<Carga | null>(null);
  let local = $state(false);
  let cargando = $state(false);
  async function elegirArchivo(e: Event) {
    const f = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!f) return;
    try {
      const celdas: Celda[][] = f.name.toLowerCase().endsWith('.xlsx')
        ? await leerXlsx(await f.arrayBuffer())
        : leerCsv(await f.text());
      leidas = aObjetos(celdas, ALIAS);
      archivo = f.name;
      await cargar(true);
    } catch (er) {
      avisos.error(mensajeDeError(er));
    }
  }
  async function cargar(validar: boolean) {
    cargando = true;
    try {
      const r = await api('POST', '/api/maestros/{lista}/importar', {
        params: { lista },
        body: { filas: leidas, validar, ...(local ? { local: true } : {}) },
      });
      if (validar) prueba = r;
      else {
        avisos.ok(
          r.estado === 'pendiente' ? `${r.creadas} propuestos, pendientes de validar` : `${r.creadas} añadidos`,
        );
        prueba = null;
        leidas = [];
        archivo = '';
        alCambiar();
      }
    } catch (er) {
      avisos.error(mensajeDeError(er));
    } finally {
      cargando = false;
    }
  }

  // ── Unidades ──────────────────────────────────────────────────────────────────────────────────────────
  let valor = $state('1');
  let desde = $state('');
  let hasta = $state('');
  let resultado = $state('');
  const convertibles = $derived(datos.filas.filter((f) => f.conversion && f.estado !== 'archivado'));
  async function convertir(e: SubmitEvent) {
    e.preventDefault();
    try {
      const r = await api('GET', '/api/maestros/unidades/conversion', { query: { valor, desde, hasta } });
      resultado = `${r.valor} ${r.desde} = ${r.resultado} ${r.hasta}`;
    } catch (er) {
      resultado = '';
      avisos.error(mensajeDeError(er));
    }
  }
  let ajustando = $state<{ codigo: string; dimension: string; factor: string; desplazamiento: string } | null>(null);
  async function guardarConversion(e: SubmitEvent) {
    e.preventDefault();
    if (!ajustando) return;
    const a = ajustando;
    try {
      await api('PUT', '/api/maestros/unidades/{codigo}/conversion', {
        params: { codigo: a.codigo },
        body: {
          dimension: a.dimension,
          factor: a.factor.trim() === '' ? null : Number(a.factor.replace(',', '.')),
          desplazamiento: a.desplazamiento.trim() === '' ? 0 : Number(a.desplazamiento.replace(',', '.')),
        },
      });
      avisos.ok('Conversión guardada');
      ajustando = null;
      alCambiar();
    } catch (er) {
      avisos.error(mensajeDeError(er));
    }
  }
</script>

<div class="gobierno">
  <div class="botones">
    <button class="btn sutil peq" class:activo={abierto === 'duplicados'} onclick={() => abrir('duplicados')}>
      <Icono nombre="copy" tamano={15} />Posibles duplicados
    </button>
    <button class="btn sutil peq" class:activo={abierto === 'externos'} onclick={() => abrir('externos')}>
      <Icono nombre="globe" tamano={15} />Otros nombres, sistemas e idiomas
    </button>
    {#if anade}
      <button class="btn sutil peq" class:activo={abierto === 'cargar'} onclick={() => abrir('cargar')}>
        <Icono nombre="upload" tamano={15} />Cargar desde una hoja
      </button>
    {/if}
    {#if lista === 'unidades'}
      <button class="btn sutil peq" class:activo={abierto === 'unidades'} onclick={() => abrir('unidades')}>
        <Icono nombre="arrow-left-right" tamano={15} />Convertir unidades
      </button>
    {/if}
  </div>

  {#if abierto === 'duplicados'}
    <section>
      <p class="muted">
        Códigos que pueden ser el mismo, por el nombre. Nunca se juntan solos: al consolidar, el que sobra queda
        obsoleto y lo que ya lo usaba no cambia. Uno que aún está pendiente no se consolida: se rechaza desde su fila.
      </p>
      {#if parejas === null}
        <p class="muted">Buscando…</p>
      {:else if parejas.length === 0}
        <p class="muted">No hay nombres que se parezcan.</p>
      {:else}
        <ul class="parejas">
          {#each parejas as p (p.a.codigo + p.b.codigo)}
            <li>
              {#each [p.a, p.b] as x, i (x.codigo)}
                {#if i}<span class="muted">·</span>{/if}
                <span>
                  <strong>{x.codigo}</strong>
                  {x.nombre}
                  <span class="muted">({x.usos} usos{x.local ? `, propio de ${x.local}` : ''})</span>
                  {#if x.estado !== 'activo'}<span class="chapa {ESTADO_MAESTRO[x.estado].tono}">
                      {ESTADO_MAESTRO[x.estado].texto}
                    </span>{/if}
                </span>
              {/each}
              <span class="muted motivo">{p.motivo}</span>
              <span class="acciones">
                {#if consolidable(p.b, p.a)}
                  <button
                    class="btn sutil peq"
                    onclick={() => (consolidando = { origen: p.b.codigo, en: p.a.codigo, motivo: '' })}
                  >
                    Usar {p.a.codigo}
                  </button>
                {/if}
                {#if consolidable(p.a, p.b)}
                  <button
                    class="btn sutil peq"
                    onclick={() => (consolidando = { origen: p.a.codigo, en: p.b.codigo, motivo: '' })}
                  >
                    Usar {p.b.codigo}
                  </button>
                {/if}
              </span>
            </li>
          {/each}
        </ul>
      {/if}
      {#if consolidando}
        <form class="fila-form" onsubmit={consolidar}>
          <span>«{nombreDe(consolidando.origen)}» pasa a obsoleto y se usa <strong>{consolidando.en}</strong></span>
          <input bind:value={consolidando.motivo} required maxlength="300" placeholder="Motivo" />
          <button class="btn primario peq" disabled={!consolidando.motivo.trim()}>Consolidar</button>
          <button class="btn sutil peq" type="button" onclick={() => (consolidando = null)}>Cancelar</button>
        </form>
      {/if}
    </section>
  {:else if abierto === 'externos'}
    <section>
      <p class="muted">
        El código propio no cambia nunca: aquí se apunta de qué otras formas lo llama la gente, qué código tiene en otro
        sistema (el del fabricante, el de un ERP…) y su nombre en otros idiomas.
      </p>
      <label class="campo">
        <span>Código</span>
        <select bind:value={elegido}>
          <option value="">Elige uno…</option>
          {#each datos.filas as f (f.codigo)}
            <option value={f.codigo}>{f.codigo} · {f.nombre}{f.externos ? ` (${f.externos})` : ''}</option>
          {/each}
        </select>
      </label>
      {#if fila}
        <h4>También se llama</h4>
        {#if fila.puede_cambiar}
          <form class="fila-form" onsubmit={guardarSinonimos}>
            <input
              bind:value={sinonimos}
              maxlength="600"
              aria-label="También se llama"
              placeholder="Cojinete, bolillero"
            />
            <button class="btn peq">Guardar</button>
          </form>
          <p class="muted">Separados por comas. Sirven para encontrarlo al buscar, al elegirlo y al traer una hoja.</p>
        {:else}<p class="muted">{fila.sinonimos.join(', ') || 'De ninguna otra forma.'}</p>{/if}
        <h4>En otros sistemas</h4>
        {#if externos.length === 0}<p class="muted">Ninguno.</p>{/if}
        <ul class="externos">
          {#each externos as x (x.sistema)}
            <li>
              <strong>{x.sistema}</strong>: {x.codigo_externo}
              <span class="muted">{x.autor ?? ''}</span>
              {#if fila.puede_cambiar}
                <button class="btn sutil peq" title="Quitar" onclick={() => quitarExterno(x.sistema)}>
                  <Icono nombre="x" tamano={14} />
                </button>
              {/if}
            </li>
          {/each}
        </ul>
        {#if fila.puede_cambiar}
          <form class="fila-form" onsubmit={anadirExterno}>
            <input bind:value={sistema} required maxlength="40" placeholder="Sistema (p. ej. ERP)" />
            <input bind:value={codigoExterno} required maxlength="60" placeholder="Su código allí" />
            <button class="btn peq" disabled={!sistema.trim() || !codigoExterno.trim()}>Apuntar</button>
          </form>
        {/if}
        <h4>Nombre en otro idioma</h4>
        {#if Object.keys(fila.traducciones).length}
          <p class="muted">
            {Object.entries(fila.traducciones)
              .map(([i, n]) => `${i}: ${n}`)
              .join(' · ')}
          </p>
        {/if}
        {#if fila.puede_cambiar}
          <form class="fila-form" onsubmit={guardarTraduccion}>
            <input
              class="idioma"
              bind:value={idioma}
              maxlength="2"
              required
              title="Dos letras (ISO 639-1)"
              oninput={() => (traduccion = fila?.traducciones[idioma] ?? '')}
            />
            <input bind:value={traduccion} maxlength="120" placeholder="Nombre (vacío lo quita)" />
            <button class="btn peq">Guardar</button>
          </form>
        {/if}
      {/if}
    </section>
  {:else if abierto === 'cargar'}
    <section>
      <p class="muted">
        Una hoja (.xlsx o .csv) con las columnas <em>Código</em> (opcional: sale del nombre), <em>Nombre</em>
        {#if datos.detalle}y <em>{datos.detalle}</em>{/if}. Antes de crear nada se ve qué falla; con algún error no se
        crea ninguno.
      </p>
      <div class="fila-form">
        <input type="file" accept=".xlsx,.csv" onchange={elegirArchivo} />
        {#if datos.puede_local}
          <label class="propio"><input type="checkbox" bind:checked={local} />Solo para mi organización</label>
        {/if}
      </div>
      {#if prueba}
        <p>
          <strong>{archivo}</strong>: {prueba.total} filas, {prueba.validas} correctas{#if prueba.estado === 'pendiente'},
            que quedarán pendientes de validar{/if}.
        </p>
        {#if prueba.errores.length}
          <ul class="errores">
            {#each prueba.errores as x (x.fila)}<li>Fila {x.fila}: {x.error}</li>{/each}
          </ul>
        {/if}
        {#if prueba.avisos.length}
          <ul class="avisos">
            {#each prueba.avisos as x, i (i)}<li>Fila {x.fila}: {x.aviso}</li>{/each}
          </ul>
        {/if}
        <button
          class="btn primario peq"
          disabled={cargando || prueba.errores.length > 0 || prueba.validas === 0}
          onclick={() => cargar(false)}
        >
          Cargar {prueba.validas}
        </button>
      {/if}
    </section>
  {:else if abierto === 'unidades'}
    <section>
      <p class="muted">
        Cada unidad dice su magnitud y cómo se pasa a la unidad base del SI (valor en la base = valor × factor +
        desplazamiento). Solo se convierte entre unidades de la misma magnitud.
      </p>
      <form class="fila-form" onsubmit={convertir}>
        <input class="valor" bind:value={valor} inputmode="decimal" required />
        <select bind:value={desde} required>
          <option value="">Desde…</option>
          {#each convertibles as f (f.codigo)}<option value={f.codigo}>{f.detalle ?? f.codigo}</option>{/each}
        </select>
        <span>→</span>
        <select bind:value={hasta} required>
          <option value="">A…</option>
          {#each convertibles.filter((f) => !desde || f.conversion?.dimension === datos.filas.find((x) => x.codigo === desde)?.conversion?.dimension) as f (f.codigo)}
            <option value={f.codigo}>{f.detalle ?? f.codigo}</option>
          {/each}
        </select>
        <button class="btn peq">Convertir</button>
        {#if resultado}<strong>{resultado}</strong>{/if}
      </form>
      <table class="conversiones">
        <thead><tr><th>Unidad</th><th>Magnitud</th><th>Factor</th><th>Desplazamiento</th><th></th></tr></thead>
        <tbody>
          {#each convertibles as f (f.codigo)}
            {@const cv = f.conversion!}
            <tr>
              <td><strong>{f.detalle}</strong> · {f.nombre}</td>
              <td>{DIMENSIONES[cv.dimension]?.nombre ?? cv.dimension}</td>
              <td>
                {cv.factor === null ? '—' : `× ${cv.factor}`}
                <span class="muted">{cv.factor === null ? '' : (DIMENSIONES[cv.dimension]?.base ?? '')}</span>
              </td>
              <td>{cv.desplazamiento || ''}</td>
              <td>
                {#if f.puede_cambiar}
                  <button
                    class="btn sutil peq"
                    title="Cambiar la conversión"
                    onclick={() =>
                      (ajustando = {
                        codigo: f.codigo,
                        dimension: cv.dimension,
                        factor: cv.factor === null ? '' : String(cv.factor),
                        desplazamiento: String(cv.desplazamiento),
                      })}
                  >
                    <Icono nombre="pencil" tamano={14} />
                  </button>
                {/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
      {#if ajustando}
        <form class="fila-form" onsubmit={guardarConversion}>
          <strong>{ajustando.codigo}</strong>
          <select bind:value={ajustando.dimension}>
            {#each Object.entries(DIMENSIONES) as [k, v] (k)}<option value={k}>{v.nombre}</option>{/each}
          </select>
          <input class="valor" bind:value={ajustando.factor} inputmode="decimal" placeholder="Factor" />
          <input class="valor" bind:value={ajustando.desplazamiento} inputmode="decimal" placeholder="Desplazamiento" />
          <button class="btn primario peq">Guardar</button>
          <button class="btn sutil peq" type="button" onclick={() => (ajustando = null)}>Cancelar</button>
        </form>
      {/if}
    </section>
  {/if}
</div>

<style>
  .gobierno {
    margin-top: 14px;
  }
  .botones {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .botones .activo {
    background: var(--hover, rgba(0, 0, 0, 0.06));
  }
  section {
    margin-top: 10px;
    padding: 12px;
    border: 1px solid var(--border);
    border-radius: 8px;
  }
  h4 {
    margin: 12px 0 4px;
    font-size: 13.5px;
  }
  .parejas,
  .externos,
  .errores,
  .avisos {
    list-style: none;
    padding: 0;
    margin: 6px 0;
    display: grid;
    gap: 6px;
  }
  .parejas li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .parejas .acciones {
    margin-left: auto;
    display: flex;
    gap: 4px;
  }
  .motivo,
  .errores,
  .avisos {
    font-size: 12.5px;
  }
  .errores li {
    color: var(--danger, #b42318);
  }
  .fila-form {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-top: 8px;
  }
  .fila-form input:not([type]) {
    flex: 1 1 160px;
  }
  .fila-form .idioma {
    flex: 0 0 52px;
  }
  .fila-form .valor {
    flex: 0 0 110px;
  }
  .propio {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
  }
  .conversiones {
    margin-top: 10px;
    font-size: 13px;
    border-collapse: collapse;
  }
  .conversiones th,
  .conversiones td {
    padding: 4px 10px 4px 0;
    text-align: left;
  }
</style>
