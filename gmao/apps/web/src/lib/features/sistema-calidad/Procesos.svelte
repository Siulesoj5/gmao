<script lang="ts">
  import { resolve } from '$app/paths';
  import { type Proceso, recibeDe, type Sistema, TIPOS_PROCESO } from './vista.ts';

  /** El mapa: los procesos por tipos, con lo que se dan unos a otros. */
  let { datos, alElegir }: { datos: Sistema; alElegir: (p: Proceso) => void } = $props();
  const vivos = $derived(datos.procesos.filter((p) => !p.retirado));
  const retirados = $derived(datos.procesos.filter((p) => p.retirado));
  const nombre = (id: number) => datos.procesos.find((p) => p.id === id)?.nombre ?? '';
</script>

{#each Object.entries(TIPOS_PROCESO) as [tipo, t] (tipo)}
  {@const suyos = vivos.filter((p) => p.tipo === tipo)}
  {#if suyos.length}
    <section class="banda" aria-label="Procesos {t.nombre.toLowerCase()}">
      <h2>{t.nombre}</h2>
      <p class="muted">{t.que}</p>
      <div class="cajas">
        {#each suyos as p (p.id)}{@render caja(p)}{/each}
      </div>
    </section>
  {/if}
{/each}
{#if retirados.length}
  <details>
    <summary>Ya no se hacen ({retirados.length})</summary>
    <div class="cajas">
      {#each retirados as p (p.id)}{@render caja(p)}{/each}
    </div>
  </details>
{/if}

{#snippet caja(p: Proceso)}
  {@const recibe = recibeDe(p.id, vivos)}
  <article>
    <h3>{p.nombre}</h3>
    <p class="muted">{p.responsable ? `Lo lleva ${p.responsable}` : 'Nadie lo lleva todavía'}</p>
    {#if p.para_que}<p>{p.para_que}</p>{/if}
    <dl>
      {#if p.entradas || recibe.length}
        <dt>Recibe</dt>
        <dd>
          {#if p.entradas}<div class="texto">{p.entradas}</div>{/if}
          {#each recibe as r (r.de.id)}<div>{r.que} <span class="muted">de {r.de.nombre}</span></div>{/each}
        </dd>
      {/if}
      {#if p.salidas || p.da_a.length}
        <dt>Da</dt>
        <dd>
          {#if p.salidas}<div class="texto">{p.salidas}</div>{/if}
          {#each p.da_a as d (d.proceso_id)}
            <div>{d.que} <span class="muted">a {nombre(d.proceso_id)}</span></div>
          {/each}
        </dd>
      {/if}
      {#if p.recursos || p.habilitacion_nombre}
        <dt>Hace falta</dt>
        <dd>
          {#if p.recursos}<div class="texto">{p.recursos}</div>{/if}
          {#if p.habilitacion_nombre}<div>Formación: {p.habilitacion_nombre}</div>{/if}
        </dd>
      {/if}
      {#if p.documentos.length}
        <dt>Procedimientos</dt>
        <dd>
          {#each p.documentos as d (d.id)}
            <div><a href={resolve('/documentos/[id]', { id: String(d.id) })}>{d.nombre}</a></div>
          {/each}
        </dd>
      {/if}
    </dl>
    <div class="fila pie">
      {#if p.requisitos}
        <a href="{resolve('/sistema-calidad')}?ver=requisitos&proceso={p.id}">
          {p.requisitos === 1 ? '1 requisito' : `${p.requisitos} requisitos`}
        </a>
      {/if}
      {#if p.riesgos}
        <a href="{resolve('/sistema-calidad')}?ver=riesgos&proceso={p.id}">
          {p.riesgos === 1 ? '1 riesgo u oportunidad' : `${p.riesgos} riesgos y oportunidades`}
        </a>
      {/if}
      {#if datos.puede}<button class="btn sutil" type="button" onclick={() => alElegir(p)}>Cambiar</button>{/if}
    </div>
  </article>
{/snippet}

<style>
  .banda {
    margin-bottom: 24px;
  }
  .banda > p {
    margin-top: 0;
  }
  .cajas {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr));
    gap: 12px;
  }
  article {
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--hoja);
    padding: 14px 16px;
    display: flex;
    flex-direction: column;
  }
  h3,
  article p {
    margin: 0 0 6px;
  }
  dl {
    margin: 6px 0;
  }
  dt {
    color: var(--muted);
    font-size: 13px;
    margin-top: 6px;
  }
  dd {
    margin: 0;
  }
  .texto {
    white-space: pre-line;
  }
  .pie {
    margin-top: auto;
    padding-top: 8px;
  }
  summary {
    cursor: pointer;
    margin-bottom: 10px;
  }
</style>
