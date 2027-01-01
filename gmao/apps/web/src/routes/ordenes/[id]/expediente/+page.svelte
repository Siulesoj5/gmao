<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { ESTADOS, TIPOS } from '#lib/features/ordenes/etiquetas.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { descargarCsv, fecha, fechaHora, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Una orden entera en una hoja, para imprimirla o guardarla, y si algo ha cambiado desde que se cerró. */
  type D = Respuesta<'/api/ordenes/{id}/expediente'>;
  type Apartado = D['apartados'][number];
  const params = $derived({ id: Number(page.params.id) });
  let vez = $state(0);
  const datos = $derived((void vez, api('GET', '/api/ordenes/{id}/expediente', { params })));
  let escribiendo = $state(false);
  let texto = $state('');
  const form = new EstadoForm();

  const celda = (v: string | number | null, tipo: string) => {
    if (v === null || v === '') return '—';
    if (typeof v === 'number') return numero(v, 3);
    return tipo === 'momento' ? (v.length > 10 ? fechaHora(v) : fecha(v)) : v;
  };
  const vacia = (a: Apartado, k: number) => a.filas.every((f) => f[k] === null || f[k] === '');
  function anadir(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/ordenes/{id}/adendas', { params, body: { texto: texto.trim() } });
      avisos.ok('Aclaración añadida');
      [escribiendo, texto] = [false, ''];
      vez++;
    });
  }
  function descargar(d: D) {
    const filas: (string | number | null)[][] = [];
    for (const a of d.apartados)
      filas.push(
        [],
        [a.nombre, 'Huella', a.huella],
        a.columnas.map((c) => c.nombre),
        ...a.filas,
      );
    if (d.adendas.length) filas.push([], ['Aclaraciones'], ...d.adendas.map((x) => [x.creado, x.usuario, x.texto]));
    descargarCsv(`orden-${d.id}.csv`, [`Orden ${d.id}`, d.titulo], filas);
  }
</script>

<nav class="migas no-imprimir" aria-label="Dónde estás">
  <a href={resolve('/ordenes/[id]', { id: String(params.id) })}>
    <Icono nombre="arrow-left" tamano={15} />Orden {params.id}
  </a>
</nav>
<Cargando promesa={datos}>
  {#snippet children(d)}
    {@const cambiados = d.apartados.filter((a) => a.cambiado)}
    <div class="cabecera">
      <h1>Orden {d.id} · {d.titulo}</h1>
      <div class="herramientas no-imprimir">
        <button class="btn" type="button" onclick={() => descargar(d)}>Hoja de cálculo</button>
        <button class="btn" type="button" onclick={() => window.print()}>
          <Icono nombre="printer" tamano={15} />Imprimir o PDF
        </button>
      </div>
    </div>
    <p>
      {TIPOS[d.tipo as keyof typeof TIPOS] ?? d.tipo}, {(
        ESTADOS[d.estado as keyof typeof ESTADOS] ?? d.estado
      ).toLowerCase()}{d.sello
        ? ` el ${fechaHora(d.sello.creado)}${d.sello.usuario ? ` por ${d.sello.usuario}` : ''}`
        : ''}.
      {#if cambiados.length}
        <strong class="alerta">
          Desde entonces ha cambiado: {cambiados.map((a) => a.nombre.toLowerCase()).join(', ')}.
        </strong>
      {:else if d.sello}Nada ha cambiado desde entonces.
      {:else if d.estado === 'cerrada'}
        <span class="muted">Se cerró antes de que el programa guardara huellas: no se sabe si ha cambiado algo.</span>
      {/if}
    </p>

    {#each d.apartados as a (a.clave)}
      <section>
        <h2>
          {a.nombre}
          {#if a.cambiado}<span class="chapa aviso">Ha cambiado</span>{/if}
        </h2>
        {#if a.oculto}<p class="muted">No tienes permiso para verlo.</p>
        {:else if !a.filas.length}<p>Ya no hay nada.</p>
        {:else if a.clave === 'trabajo'}
          <dl>
            {#each a.columnas as c, k (c.nombre)}
              {#if !vacia(a, k)}<dt>{c.nombre}</dt>
                <dd>{celda(a.filas[0]![k]!, c.tipo)}</dd>{/if}
            {/each}
          </dl>
        {:else}
          <div class="tabla-ancha">
            <table>
              <thead>
                <tr>
                  {#each a.columnas as c, k (c.nombre)}{#if !vacia(a, k)}<th>{c.nombre}</th>{/if}{/each}
                </tr>
              </thead>
              <tbody>
                {#each a.filas as f, n (n)}
                  <tr>
                    {#each a.columnas as c, k (c.nombre)}
                      {#if !vacia(a, k)}<td class:huella={c.nombre.startsWith('Huella')}>
                          {celda(f[k]!, c.tipo)}
                        </td>{/if}
                    {/each}
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {/if}
      </section>
    {/each}

    {#if d.adendas.length || d.puede_anadir}
      <section>
        <h2>Aclaraciones después de cerrarla</h2>
        {#each d.adendas as x (x.id)}
          <p class="texto">
            {x.texto}<br /><small class="muted">{x.usuario ?? 'Alguien que ya no está'}, {fechaHora(x.creado)}</small>
          </p>
        {/each}
        {#if escribiendo}
          <form class="no-imprimir" onsubmit={anadir}>
            <label>
              Qué hay que aclarar o corregir
              <textarea rows="3" required maxlength="2000" bind:value={texto}></textarea>
            </label>
            <p class="muted">Lo que se apuntó se queda como está. No se puede borrar.</p>
            {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
            <div class="fila">
              <button class="btn primario" disabled={form.ocupado}>Añadir</button>
              <button class="btn sutil" type="button" onclick={() => (escribiendo = false)}>Cancelar</button>
            </div>
          </form>
        {:else if d.puede_anadir}
          <button class="btn no-imprimir" type="button" onclick={() => (escribiendo = true)}>Añadir una</button>
        {/if}
      </section>
    {/if}
  {/snippet}
</Cargando>

<style>
  section {
    margin-top: 20px;
  }
  dl {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 5fr);
    gap: 8px 16px;
    margin: 0;
  }
  dt {
    color: var(--muted);
  }
  dd {
    margin: 0;
    white-space: pre-line;
  }
  .texto {
    white-space: pre-line;
  }
  .huella {
    font-family: monospace;
    font-size: 11px;
    overflow-wrap: anywhere;
    min-width: 140px;
  }
  label {
    display: grid;
    gap: 4px;
  }
  textarea {
    width: 100%;
  }
</style>
