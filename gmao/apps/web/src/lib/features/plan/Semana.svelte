<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal, numero, sumarDias } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Si la semana está acordada, cómo va, y cuánto se ha ido en urgencias. Quien lo usa lo monta de nuevo al cambiar. */
  let { lunes, alCambiar }: { lunes: string; alCambiar: () => void } = $props();
  const datos = $derived(api('GET', '/api/plan/semana', { query: { dia: lunes } }).catch(() => null));
  const RESULTADO = {
    hecha: ['bien', 'Hecha'],
    tarde: ['aviso', 'Hecha después'],
    cancelada: ['gris', 'Cancelada'],
    pendiente: ['', 'Sin terminar'],
  } as const;
  const pasada = $derived(sumarDias(lunes, 6) < fechaLocal());
  const form = new EstadoForm();
  const acordar = () =>
    form.run(async () => {
      const { ordenes } = await api('POST', '/api/plan/semana', { body: { dia: lunes } });
      avisos.ok(ordenes === 1 ? 'Semana acordada con 1 orden' : `Semana acordada con ${ordenes} órdenes`);
      alCambiar();
    });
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
        {:else}
          <span class="muted">{pasada ? 'Esa semana no se acordó.' : 'Semana sin acordar.'}</span>
        {/if}
        {#if d.horas.total}
          <span class="muted">
            Averías urgentes: {numero(d.horas.urgentes, 1)} h de {numero(d.horas.total, 1)} h trabajadas ({d.horas
              .parte} %)
          </span>
        {/if}
        {#if !pasada}
          <button class="btn peq" type="button" disabled={form.ocupado} onclick={() => void acordar()}>
            {vale ? 'Volver a acordarla' : 'Acordar la semana'}
          </button>
        {/if}
      </div>
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      {#if vale}
        <details>
          <summary>Lo acordado y lo hecho</summary>
          <p class="muted">
            La acordó {vale.usuario ?? 'alguien'} el {fecha(vale.creada)}. {d.en_su_dia} en su día o antes.
            {#if d.acuerdos.length > 1}
              Se ha acordado {d.acuerdos.length} veces: se mide con la que valía al empezar la semana.
            {/if}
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
</style>
