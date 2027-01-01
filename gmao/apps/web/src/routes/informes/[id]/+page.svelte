<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { ESTADOS_INFORME } from '#lib/features/informe/informes.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { descargarCsv, fecha, fechaHora, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Un informe: sus cifras guardadas, lo que han escrito las personas y su visto bueno. */
  type D = Respuesta<'/api/informes/{id}'>;
  const params = $derived({ id: Number(page.params.id) });
  let vez = $state(0);
  const datos = $derived((void vez, api('GET', '/api/informes/{id}', { params })));
  let abierto = $state<'' | 'conclusiones' | 'devolver' | 'rectificar' | `comentar:${string}`>('');
  let texto = $state('');
  const form = new EstadoForm();

  const abrir = (que: typeof abierto, con = '') => {
    [abierto, texto] = [que, con];
    form.error = '';
  };
  const paso = (que: 'revisar' | 'devolver' | 'aprobar') =>
    form.run(async () => {
      await api('POST', '/api/informes/{id}/estado', { params, body: { paso: que, motivo: texto.trim() } });
      avisos.ok({ revisar: 'Mandado a revisar', devolver: 'Devuelto', aprobar: 'Aprobado' }[que]);
      abierto = '';
      vez++;
    });
  function enviar(e: SubmitEvent) {
    e.preventDefault();
    if (abierto === 'devolver') return void paso('devolver');
    void form.run(async () => {
      const t = texto.trim();
      if (abierto === 'rectificar') {
        const { id } = await api('POST', '/api/informes/{id}/rectificar', { params, body: { motivo: t } });
        abierto = '';
        await goto(resolve('/informes/[id]', { id: String(id) }));
        return;
      }
      if (abierto === 'conclusiones') await api('PUT', '/api/informes/{id}', { params, body: { conclusiones: t } });
      else
        await api('POST', '/api/informes/{id}/comentarios', {
          params,
          body: { apartado: abierto.slice('comentar:'.length), texto: t },
        });
      abierto = '';
      vez++;
    });
  }
  const celda = (v: string | number | null) =>
    v === null || v === '' ? '—' : typeof v === 'number' ? numero(v, 2) : /^\d{4}-\d\d-\d\d$/.test(v) ? fecha(v) : v;
  /** Todo el informe en una hoja de cálculo, con qué es y de cuándo son las cifras. */
  function descargar(d: D) {
    const i = d.informe;
    const filas: (string | number | null)[][] = [
      ['Días', i.desde, i.hasta],
      ['Revisión', i.revision, ESTADOS_INFORME[i.estado].nombre],
      ['Cifras calculadas el (hora UTC)', i.creado],
    ];
    for (const a of d.apartados)
      filas.push(
        [],
        [a.nombre, a.nota],
        a.columnas.map((c) => c.nombre),
        ...a.filas,
      );
    if (i.conclusiones) filas.push([], ['Conclusiones', i.conclusiones]);
    descargarCsv(`informe-${i.id}-${i.desde}.csv`, [i.nombre, i.organizacion], filas);
  }
</script>

{#snippet escribir(etiqueta: string, boton: string)}
  <form class="formulario no-imprimir" onsubmit={enviar}>
    <label>
      {etiqueta}
      <textarea
        rows="3"
        maxlength={abierto === 'conclusiones' ? 5000 : 500}
        required={abierto !== 'conclusiones'}
        bind:value={texto}></textarea>
    </label>
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <div class="fila">
      <button class="btn primario" disabled={form.ocupado}>{boton}</button>
      <button class="btn sutil" type="button" onclick={() => (abierto = '')}>Cancelar</button>
    </div>
  </form>
{/snippet}

<nav class="migas no-imprimir" aria-label="Dónde estás">
  <a href={resolve('/informes')}><Icono nombre="file-text" tamano={15} />Informes a medida</a>
</nav>
<Cargando promesa={datos}>
  {#snippet children(d)}
    {@const i = d.informe}
    <div class="cabecera">
      <h1>{i.nombre}</h1>
      <div class="herramientas no-imprimir">
        <button class="btn" type="button" onclick={() => descargar(d)}>Hoja de cálculo</button>
        <button class="btn" type="button" onclick={() => window.print()}>
          <Icono nombre="printer" tamano={15} />Imprimir o PDF
        </button>
        {#if d.puede_gestionar}
          {#if i.estado === 'borrador'}
            <button class="btn primario" type="button" disabled={form.ocupado} onclick={() => paso('revisar')}>
              Mandar a revisar
            </button>
          {:else if i.estado === 'revision'}
            <button class="btn" type="button" onclick={() => abrir('devolver')}>Devolver</button>
            <button class="btn primario" type="button" disabled={form.ocupado} onclick={() => paso('aprobar')}>
              Aprobar
            </button>
          {:else if i.estado === 'aprobado'}
            <button class="btn" type="button" onclick={() => abrir('rectificar')}>Rectificar</button>
          {/if}
        {/if}
      </div>
    </div>
    <p>
      <span class="chapa {ESTADOS_INFORME[i.estado].tono}">{ESTADOS_INFORME[i.estado].nombre}</span>
      {i.organizacion} · {i.desde === i.hasta ? fecha(i.desde) : `del ${fecha(i.desde)} al ${fecha(i.hasta)}`}
    </p>
    <p class="muted">
      Cifras del {fechaHora(i.creado)}{i.prepara ? `, las preparó ${i.prepara}` : ', preparado por el programa'}.
      {i.aprobado ? `Aprobado el ${fechaHora(i.aprobado)}${i.aprueba ? ` por ${i.aprueba}` : ''}.` : ''}
      {i.motivo ? `Se rectificó: ${i.motivo}.` : ''}
    </p>
    {#if form.error && !abierto}<p class="error" role="alert">{form.error}</p>{/if}
    {#if abierto === 'devolver'}{@render escribir('Qué hay que cambiar', 'Devolver')}{/if}
    {#if abierto === 'rectificar'}
      {@render escribir('Por qué hay que volver a calcularlo. Este se conserva', 'Calcular otra vez')}
    {/if}
    {#if d.revisiones.length > 1}
      <p class="no-imprimir">
        Revisiones:
        {#each d.revisiones as r, n (r.id)}{n ? ', ' : ''}
          {#if r.id === i.id}<strong>{r.revision}</strong>
          {:else}<a href={resolve('/informes/[id]', { id: String(r.id) })}>{r.revision}</a>{/if}
        {/each}
      </p>
    {/if}
    {#if i.introduccion}<p class="texto">{i.introduccion}</p>{/if}

    {#each d.apartados as a (a.clave)}
      <section>
        <h2>{a.nombre}</h2>
        {#if a.filas.length}
          <div class="tabla-ancha">
            <table>
              <thead>
                <tr>
                  {#each a.columnas as c (c.nombre)}<th class:num={c.numero}>{c.nombre}</th>{/each}
                </tr>
              </thead>
              <tbody>
                {#each a.filas as f, n (n)}
                  <tr>
                    {#each f as v, k (k)}<td class:num={a.columnas[k]?.numero}>{celda(v)}</td>{/each}
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {:else}<p>Nada que contar.</p>{/if}
        {#if a.nota}<p class="muted nota">{a.nota}</p>{/if}
        {#each d.comentarios.filter((x) => x.apartado === a.clave) as x (x.id)}
          <blockquote>
            <span class="texto">{x.texto}</span>
            <small class="muted">{x.usuario ?? 'Alguien que ya no está'}, {fechaHora(x.creado)}</small>
          </blockquote>
        {/each}
        {#if d.puede_gestionar && (i.estado === 'borrador' || i.estado === 'revision')}
          {#if abierto === `comentar:${a.clave}`}{@render escribir('Comentario', 'Guardar')}
          {:else}
            <button class="btn sutil no-imprimir" type="button" onclick={() => abrir(`comentar:${a.clave}`)}>
              Comentar
            </button>
          {/if}
        {/if}
      </section>
    {/each}
    {#if d.ocultos}
      <p class="muted">
        {d.ocultos === 1 ? 'Hay un apartado que no puedes ver.' : `Hay ${d.ocultos} apartados que no puedes ver.`}
      </p>
    {/if}
    <section>
      <h2>Conclusiones</h2>
      {#if abierto === 'conclusiones'}{@render escribir('Conclusiones', 'Guardar')}
      {:else}
        <p class="texto">{i.conclusiones || 'Sin escribir.'}</p>
        {#if d.puede_gestionar && i.estado === 'borrador'}
          <button class="btn no-imprimir" type="button" onclick={() => abrir('conclusiones', i.conclusiones)}>
            {i.conclusiones ? 'Cambiar' : 'Escribir'} las conclusiones
          </button>
        {/if}
      {/if}
    </section>
  {/snippet}
</Cargando>

<style>
  section {
    margin-top: 22px;
    break-inside: avoid;
  }
  .texto {
    white-space: pre-line;
  }
  .nota {
    font-size: 13px;
  }
  .num {
    text-align: right;
  }
  blockquote {
    margin: 8px 0;
    padding-left: 12px;
    border-left: 3px solid var(--border);
  }
  blockquote small {
    display: block;
  }
  label {
    display: grid;
    gap: 4px;
  }
  textarea {
    width: 100%;
  }
</style>
