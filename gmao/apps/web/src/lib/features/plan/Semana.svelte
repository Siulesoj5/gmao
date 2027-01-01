<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal, numero, sumarDias } from '#lib/ui/formato.ts';
  import AcordarSemana from './AcordarSemana.svelte';
  import { FALTA, faltaEnPalabras } from './cambio.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Si la semana está acordada, cómo va, y cuánto se ha ido en urgencias. Quien lo usa lo monta de nuevo al cambiar. */
  let {
    lunes,
    plan,
    alCambiar,
  }: {
    lunes: string;
    /** Las órdenes como están ahora, para decir si a lo acordado con condición le sigue faltando algo. */
    plan: { id: number; falta: (keyof typeof FALTA)[]; material_llega: string | null }[];
    alCambiar: () => void;
  } = $props();
  const datos = $derived(api('GET', '/api/plan/semana', { query: { dia: lunes } }).catch(() => null));
  const RESULTADO = {
    hecha: ['bien', 'Hecha'],
    tarde: ['aviso', 'Hecha después'],
    cancelada: ['gris', 'Cancelada'],
    pendiente: ['', 'Sin terminar'],
  } as const;
  const pasada = $derived(sumarDias(lunes, 6) < fechaLocal());
  const form = new EstadoForm();
  let antes = $state.raw<Respuesta<'/api/plan/semana/antes'> | null>(null);
  const acordada = ({ ordenes, firmes }: { ordenes: number; firmes: number }) => {
    avisos.ok(
      `${ordenes === 1 ? 'Semana acordada con 1 orden' : `Semana acordada con ${ordenes} órdenes`}${firmes < ordenes ? `, ${ordenes - firmes} con condición` : ''}`,
    );
    alCambiar();
  };
  /** Si no falta nada ni hay nada que mirar, se acuerda sin preguntar. */
  const acordar = () =>
    form.run(async () => {
      // Sin lo recordado: puede que otra persona acabe de arreglar lo que faltaba.
      const d = await api('GET', '/api/plan/semana/antes', { query: { dia: lunes }, fetcher: fetch });
      if (d.avisos.length || d.ordenes.some((o) => o.compromiso !== 'firme')) antes = d;
      else acordada(await api('POST', '/api/plan/semana', { body: { dia: lunes } }));
    });
  const horas = (l: { horas: number }[]) =>
    numero(
      l.reduce((s, o) => s + o.horas, 0),
      1,
    );
</script>

{#await datos then d}
  {#if d}
    {@const vale = d.acuerdos.find((a) => a.vale)}
    <section>
      <div class="linea">
        {#if vale}
          <span class="chapa bien">Semana acordada</span>
          <span>
            <b>{d.hechas} de {d.ordenes.length}</b> hechas{d.cumplimiento === null ? '' : ` (${d.cumplimiento} %)`}
          </span>
          {@const con = d.ordenes.filter((o) => o.falta?.length)}
          {#if con.length}
            <span class="muted">
              {horas(d.ordenes.filter((o) => !o.falta?.length))} h firmes y {horas(con)} h con condición
            </span>
          {/if}
        {:else}
          <span class="muted">{pasada ? 'Esa semana no se acordó.' : 'Semana sin acordar.'}</span>
        {/if}
        {#if d.horas.total}
          <span class="muted">
            Averías urgentes: {numero(d.horas.urgentes, 1)} h de {numero(d.horas.total, 1)} h trabajadas ({d.horas
              .parte} %)
          </span>
        {/if}
        {#if !pasada && !antes}
          <button class="btn peq" type="button" disabled={form.ocupado} onclick={() => void acordar()}>
            {vale ? 'Volver a acordarla' : 'Acordar la semana'}
          </button>
        {/if}
      </div>
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      {#if antes}<AcordarSemana datos={antes} {acordada} cancelar={() => (antes = null)} />{/if}
      {#if vale}
        <details>
          <summary>Lo acordado y lo hecho</summary>
          <p class="muted">
            La acordó {vale.usuario ?? 'alguien'} el {fecha(vale.creada)}. {d.en_su_dia} en su día o antes.
            {#if d.acuerdos.length > 1}
              Se ha acordado {d.acuerdos.length} veces: se mide con la que valía al empezar la semana.
            {/if}
            {#if vale.nota}«{vale.nota}»{/if}
          </p>
          <ul>
            {#each d.ordenes as o (o.id)}
              {@const [tono, nombre] = RESULTADO[o.resultado]}
              <li>
                <span class="chapa {tono}">{nombre}</span>
                <a href={resolve('/ordenes/[id]', { id: String(o.id) })}>{o.id} · {o.titulo}</a>
                <span class="muted">
                  {o.activo_codigo}, {o.persona ?? 'sin nadie'}, {fecha(o.fecha)}{o.resultado === 'pendiente' &&
                  o.ahora !== o.fecha
                    ? o.ahora
                      ? `. Ahora está el ${fecha(o.ahora)}`
                      : '. Ahora está sin día'
                    : ''}
                </span>
                {#if o.falta?.length}
                  {@const ahora = plan.find((x) => x.id === o.id)}
                  {@const sigue = ahora?.falta.filter((f) => o.falta?.includes(f)) ?? []}
                  <div class="muted">
                    Con condición: {faltaEnPalabras(o.falta, null)}. La sigue {o.responsable ?? 'nadie'}{o.control
                      ? ` y se mira el ${fecha(o.control)}`
                      : ''}. {o.riesgo}.
                    {#if o.resultado === 'pendiente' && ahora}
                      <b class={sigue.length ? 'rojo' : ''}>
                        {sigue.length
                          ? `Sigue faltando: ${faltaEnPalabras(sigue, ahora.material_llega)}.`
                          : 'Ya no le falta.'}
                      </b>
                    {/if}
                  </div>
                {/if}
              </li>
            {/each}
          </ul>
          {#if d.motivos.length}
            <p>
              Por qué se han movido órdenes: {d.motivos.map((m) => `${m.motivo.toLowerCase()} (${m.n})`).join(', ')}.
            </p>
          {/if}
        </details>
      {/if}
    </section>
  {/if}
{/await}

<style>
  section {
    margin: 0 0 14px;
  }
  .linea {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 14px;
  }
  details {
    margin-top: 6px;
  }
  summary {
    cursor: pointer;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 0 0 8px;
  }
  li {
    padding: 6px 0;
    border-bottom: 1px solid var(--border);
  }
  .rojo {
    color: var(--danger);
  }
</style>
