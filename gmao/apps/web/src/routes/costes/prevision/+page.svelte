<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import {
    calcular,
    CAMPOS,
    CONCEPTOS,
    DE_PARTIDA,
    type Escenario,
    loSupuesto,
  } from '#lib/features/costes/prevision.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { descargarCsv, eurosRedondos, fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Lo que costará el mantenimiento los próximos años, y qué pasa si suben los precios o hay más averías. */
  const sesion = leerSesion();
  const gestiona = sesion.puede('costes.gestionar');
  let version = $state(0);
  const datos = $derived.by(() => {
    void version;
    return api('GET', '/api/costes/prevision');
  });
  type Datos = Respuesta<'/api/costes/prevision'>;

  let casos = $state<Escenario[]>(DE_PARTIDA.map((e) => ({ ...e })));
  let notas = $state('');
  const form = new EstadoForm();
  /** Un campo a medio escribir cuenta como cero. */
  const limpio = (e: Escenario): Escenario => ({
    nombre: e.nombre,
    mano_obra: Number(e.mano_obra) || 0,
    materiales: Number(e.materiales) || 0,
    externo: Number(e.externo) || 0,
    averias: Number(e.averias) || 0,
    imprevistos: Number(e.imprevistos) || 0,
  });
  const esteAnio = (d: { hoy: string }) => Number(d.hoy.slice(0, 4));

  function guardar(ev: SubmitEvent) {
    ev.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/costes/prevision', { body: { notas, escenarios: casos.map(limpio) } });
      avisos.ok('Previsión guardada');
      notas = '';
      version++;
    });
  }
  const usar = (anio: number, importe: number, caso: string) =>
    void form.run(async () => {
      await api('PUT', '/api/costes/presupuestos', {
        body: { anio, activo_id: null, importe, notas: `De la previsión «${caso}»` },
      });
      avisos.ok(`Presupuesto de ${anio} puesto`);
      version++;
    });
  const quitar = (id: number) =>
    void form.run(async () => {
      if (!confirm('¿Quitar esta previsión guardada? No se puede deshacer.')) return;
      await api('DELETE', '/api/costes/prevision/{id}', { params: { id } });
      version++;
    });
  const descargar = (d: Datos) =>
    descargarCsv(
      'prevision-de-gasto.csv',
      ['Caso', 'Lo que se supone', 'Año', 'De qué', 'Importe (€)'],
      casos.map(limpio).flatMap((e) =>
        d.anios.flatMap((a) => {
          const r = calcular(a, e, esteAnio(d));
          const fila = (que: string, importe: number) => [e.nombre, loSupuesto(e), a.anio, que, importe];
          return [
            ...r.lineas.map((l) => fila(CONCEPTOS[l.concepto], l.importe)),
            fila('Imprevistos', r.imprevistos),
            fila('Total', r.total),
          ];
        }),
      ),
    );
</script>

{#snippet sinDatos(l: Datos['sin_precio'], uno: string, varios: string)}
  {#if l.length}
    <details>
      <summary>{l.length === 1 ? uno : `${l.length} ${varios}`}</summary>
      <ul>
        {#each l as p (p.id)}<li>{p.activo_codigo} · {p.titulo}</li>{/each}
      </ul>
    </details>
  {/if}
{/snippet}

<h1>Lo que costará</h1>
<Cargando promesa={datos}>
  {#snippet children(d)}
    {@const este = esteAnio(d)}
    <p>Una cuenta para los tres próximos años. No cambia ningún precio ni el presupuesto.</p>

    <h2>A precios de hoy</h2>
    <div class="tabla-ancha">
      <table>
        <thead>
          <tr>
            <th>De qué</th>
            {#each d.anios as a (a.anio)}<th class="num">{a.anio}</th>{/each}
          </tr>
        </thead>
        <tbody>
          {#each d.anios[0]!.lineas as l, i (l.concepto)}
            <tr>
              <td>{CONCEPTOS[l.concepto]}</td>
              {#each d.anios as a (a.anio)}
                {@const x = a.lineas[i]!}
                <td class="num">{eurosRedondos(x.mano_obra + x.materiales + x.externo)}</td>
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    <p class="muted nota">
      El preventivo sale de los planes en uso, y las cuotas, de los contratos.
      {#if d.mirados.length}
        Las averías, las mejoras y los otros gastos son la media de {d.mirados.join(', ')}, sin inversiones.
        {#if d.preventivo_medio}En preventivo se gastó de media {eurosRedondos(d.preventivo_medio)} al año.{/if}
      {:else}
        Como no hay gastos de años anteriores, las averías, las mejoras y los otros gastos salen a cero.
      {/if}
    </p>
    {@render sinDatos(
      d.sin_precio,
      'De un plan no se sabe todo lo que cuesta, así que será más',
      'planes sin todos sus precios, así que será más',
    )}
    {@render sinDatos(
      d.sin_fecha,
      'Un plan no cuenta porque no se sabe cuándo tocará',
      'planes no cuentan porque no se sabe cuándo tocarán',
    )}

    <h2>¿Y si…?</h2>
    <p class="muted nota">Cambia los números: los que salen son solo un ejemplo.</p>
    <form onsubmit={guardar}>
      <div class="casos">
        {#each casos as e, i (i)}
          <fieldset>
            <legend class="oculto">{e.nombre}</legend>
            <input class="nombre" required maxlength="60" aria-label="Nombre del caso {i + 1}" bind:value={e.nombre} />
            {#each CAMPOS as c (c.clave)}
              <label>
                <span>{c.nombre}</span>
                <input type="number" min={c.min} max={c.max} step="any" bind:value={e[c.clave]} />
                <span class="muted">{c.unidad}</span>
              </label>
            {/each}
            <table>
              <tbody>
                {#each d.anios as a, k (a.anio)}
                  {@const r = calcular(a, limpio(e), este)}
                  {@const pres = d.presupuestos[k]!.importe}
                  <tr>
                    <td>{a.anio}</td>
                    <td class="num"><b>{eurosRedondos(r.total)}</b></td>
                    <td class="num">
                      {#if gestiona && Math.round(r.total) !== pres && r.total > 0}
                        <button
                          class="btn sutil"
                          type="button"
                          disabled={form.ocupado}
                          aria-label="Poner {eurosRedondos(r.total)} de presupuesto para {a.anio}"
                          onclick={() => usar(a.anio, Math.round(r.total), e.nombre)}
                        >
                          Usar
                        </button>
                      {:else if pres && Math.round(r.total) === pres}<span class="chapa bien">Puesto</span>{/if}
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </fieldset>
        {/each}
      </div>
      {#if gestiona}
        <p class="muted nota">
          «Usar» pone esa cantidad como <a href={resolve('/costes')}>presupuesto</a> de ese año.
          {#each d.presupuestos.filter((p) => p.importe) as p (p.anio)}
            El de {p.anio} es ahora de {eurosRedondos(p.importe)}.
          {/each}
        </p>
      {/if}
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      {#if gestiona}
        <label class="notas">De dónde salen los números <input maxlength="500" bind:value={notas} /></label>
      {/if}
      <div class="fila">
        {#if gestiona}<button class="btn primario" disabled={form.ocupado}>Guardar los tres casos</button>{/if}
        <button class="btn" type="button" onclick={() => descargar(d)}>Exportar</button>
      </div>
    </form>

    {#if d.guardadas.length}
      <h2>Guardadas</h2>
      {#each d.guardadas as g (g.id)}
        {@const suyo = Number(g.creado.slice(0, 4))}
        <article>
          <p>
            <b>{fechaHora(g.creado)}</b> <span class="muted">{g.usuario ?? 'Alguien'}</span>
            {#if g.notas}· {g.notas}{/if}
          </p>
          <div class="tabla-ancha">
            <table>
              <thead>
                <tr>
                  <th>Caso</th>
                  {#each g.anios as a (a.anio)}<th class="num">{a.anio}</th>{/each}
                </tr>
              </thead>
              <tbody>
                {#each g.escenarios as e, i (i)}
                  <tr>
                    <td class="caso">{e.nombre}<br /><span class="muted">{loSupuesto(e)}</span></td>
                    {#each g.anios as a (a.anio)}
                      <td class="num">{eurosRedondos(calcular(a, e, suyo).total)}</td>
                    {/each}
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
          {#if gestiona}
            <button class="btn sutil" type="button" disabled={form.ocupado} onclick={() => quitar(g.id)}>Quitar</button>
          {/if}
        </article>
      {/each}
    {/if}
  {/snippet}
</Cargando>

<style>
  .nota {
    max-width: 760px;
  }
  .casos {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 275px), 1fr));
    gap: 20px 16px;
    max-width: 1100px;
  }
  fieldset {
    border: 0;
    margin: 0;
    padding: 0;
    min-width: 0;
    display: grid;
    gap: 8px;
    align-content: start;
  }
  .oculto {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  .nombre {
    font-weight: 600;
  }
  fieldset label {
    display: grid;
    grid-template-columns: 1fr 104px 52px;
    gap: 8px;
    align-items: center;
    font-size: 13px;
  }
  fieldset table {
    display: table;
    width: 100%;
  }
  .caso {
    white-space: normal;
    min-width: 150px;
  }
  fieldset input {
    width: 100%;
    min-width: 0;
  }
  .notas {
    display: grid;
    gap: 4px;
    max-width: 560px;
    margin: 12px 0;
    font-size: 13px;
  }
  article {
    border-top: 1px solid var(--border);
    padding: 12px 0;
    max-width: 820px;
  }
</style>
