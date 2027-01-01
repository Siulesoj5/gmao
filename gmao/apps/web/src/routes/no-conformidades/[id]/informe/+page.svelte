<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import { PASOS } from '#lib/features/calidad/ocho.ts';
  import { DISPOSICIONES, type Ficha } from '#lib/features/calidad/vista.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fecha } from '#lib/ui/formato.ts';

  /** El informe de los ocho pasos, para mandarlo al cliente. Sin lo que ha costado ni comentarios internos. */
  const params = $derived({ id: Number(page.params.id) });
  const ficha = $derived(api('GET', '/api/no-conformidades/{id}', { params }));
  const EFICACIA: Record<string, string> = { eficaz: 'Ha funcionado', no_eficaz: 'No ha funcionado' };
  const vivas = (x: Ficha) => x.acciones.filter((a) => a.estado !== 'descartada');
</script>

<p class="no-imprimir">
  <a href={resolve('/no-conformidades/[id]', { id: String(page.params.id) })}>← La no conformidad</a>
</p>
<Cargando promesa={ficha}>
  {#snippet children(x)}
    <h1>Informe 8D · {x.titulo}</h1>
    {#if !x.ocho}
      <p>Esta no conformidad no se lleva en ocho pasos.</p>
    {:else}
      {@const o = x.ocho}
      <p>
        N.º {x.referencia} · vista el {fecha(x.detectada)}{x.activo_codigo ? ` · ${x.activo_codigo}` : ''} ·
        {x.estado === 'cerrada' && x.cerrada ? `cerrada el ${fecha(x.cerrada.slice(0, 10))}` : 'sin cerrar todavía'}
      </p>
      {#each x.reclamaciones.filter((r) => r.de === 'cliente') as r (r.id)}
        <p>Reclamación de {r.quien}{r.referencia ? `, ${r.referencia}` : ''}, del {fecha(r.fecha)}.</p>
      {/each}
      <button class="btn no-imprimir" type="button" onclick={() => window.print()}>Imprimir o guardar en PDF</button>

      {@render paso(1)}
      <ul>
        {#each o.equipo as p (p.usuario_id)}
          <li>{p.nombre}{p.papel ? `: ${p.papel}` : ''}{p.lidera ? ' (lleva el equipo)' : ''}</li>
        {:else}<li>Sin apuntar</li>{/each}
      </ul>
      {@render paso(2)}
      {@render texto(x.descripcion)}
      <p class="texto"><strong>Qué se incumple:</strong> {x.requisito}</p>
      {#if x.evidencia}<p class="texto"><strong>Cómo se sabe:</strong> {x.evidencia}</p>{/if}
      {@render paso(3)}
      {@render texto(x.contencion)}
      {#if x.disposicion}
        <p class="texto">
          <strong>Con lo que estaba mal:</strong>
          {DISPOSICIONES[x.disposicion]}{x.disposicion_detalle ? `: ${x.disposicion_detalle}` : ''}
        </p>
      {/if}
      {@render paso(4)}
      {@render texto(o.causa)}
      {@render paso(5)}
      <ul>
        {#each vivas(x) as a (a.id)}
          <li>
            {a.titulo}{a.responsable ? `, ${a.responsable}` : ''}{a.fecha_limite
              ? `, para el ${fecha(a.fecha_limite)}`
              : ''}
            {#if a.criterio}<div>Habrá funcionado si: {a.criterio}</div>{/if}
          </li>
        {:else}<li>Sin apuntar</li>{/each}
      </ul>
      {@render paso(6)}
      <ul>
        {#each vivas(x) as a (a.id)}
          <li>
            {a.titulo}: {a.estado === 'hecha'
              ? (EFICACIA[a.eficacia] ?? 'hecha, sin comprobar todavía')
              : 'sin terminar'}
          </li>
        {:else}<li>Sin apuntar</li>{/each}
      </ul>
      {@render paso(7)}
      {@render texto(o.prevencion)}
      {@render paso(8)}
      {@render texto(o.lecciones)}
    {/if}
  {/snippet}
</Cargando>

{#snippet paso(n: number)}<h2>{n}. {PASOS[n - 1]}</h2>{/snippet}
{#snippet texto(t: string)}<p class="texto">{t || 'Sin apuntar'}</p>{/snippet}

<style>
  .texto {
    max-width: 760px;
    white-space: pre-line;
  }
  h2 {
    break-after: avoid;
  }
</style>
