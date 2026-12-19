<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import NuevaOrden from '#lib/features/ordenes/NuevaOrden.svelte';
  import { ESTADOS, PRIORIDADES, type Estado } from '#lib/features/ordenes/etiquetas.ts';
  import { MODALIDADES } from '#lib/features/preventivo/etiquetas.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { euros, fecha, numero } from '#lib/ui/formato.ts';

  /**
   * Mantenimiento correctivo (UNE-EN 13306:2018, 7.6 a 7.8): las averías abiertas, de la más urgente a la menos,
   * separando el correctivo inmediato del diferido, y las cifras de los últimos 12 meses. Debajo, las averías que
   * se repiten en el mismo elemento de la misma máquina, que piden un análisis de causa raíz.
   */
  const sesion = leerSesion();
  let version = $state(0);
  const panel = $derived.by(() => {
    void version;
    return api('GET', '/api/correctivo');
  });
  let aviso = $state(false);
  const activos = $derived(aviso ? api('GET', '/api/activos') : Promise.resolve([]));
  const h = (v: number | null) => (v === null ? '—' : `${numero(v, 1)} h`);
</script>

<div class="fila cabeza">
  <h1>Correctivo</h1>
  <span class="fila">
    <a class="btn" href={resolve('/averias')}>Historial de averías</a>
    {#if sesion.puede('ordenes.avisar')}
      <button class="btn primario" type="button" onclick={() => (aviso = !aviso)}>Avisar de una avería</button>
    {/if}
  </span>
</div>

{#if aviso}
  {#await activos then lista}
    <NuevaOrden
      planifica={sesion.puede('ordenes.planificar')}
      activos={lista}
      alCrear={() => {
        aviso = false;
        version++;
      }}
    />
  {/await}
{/if}

<Cargando promesa={panel}>
  {#snippet children(p)}
    {@const u = p.ultimos_12_meses}
    {@const urgentes = p.abiertas.filter((o) => o.modalidad === 'inmediato')}
    <div class="cifras">
      <div class:alerta={p.abiertas.length > 0}><span class="grande">{p.abiertas.length}</span> averías abiertas</div>
      <div class:alerta={urgentes.length > 0}>
        <span class="grande">{urgentes.length}</span> de correctivo inmediato
      </div>
      <div><span class="grande">{p.por_estado['aviso'] ?? 0}</span> avisos sin aprobar</div>
      <div><span class="grande">{p.por_estado['en_espera'] ?? 0}</span> en espera</div>
    </div>

    <h2>Abiertas</h2>
    <div class="tabla-ancha">
      <table>
        <thead>
          <tr>
            <th>OT</th><th>Máquina</th><th>Avería</th><th>Modalidad</th><th>Prioridad</th><th>Estado</th>
            <th>Asignada a</th><th class="num">Días</th>
          </tr>
        </thead>
        <tbody>
          {#each p.abiertas as o (o.id)}
            <tr>
              <td><a href={resolve('/ordenes/[id]', { id: String(o.id) })}>{o.id}</a></td>
              <td>
                <a href={resolve('/activos/[id]', { id: String(o.activo_id) })}>{o.activo_codigo}</a>
                {#if o.activo_estado === 'parada'}<span class="chapa alerta">Parada</span>{/if}
                {#if o.criticidad === 'A'}<span class="muted"> · crítica</span>{/if}
              </td>
              <td>{o.titulo}</td>
              <td>{MODALIDADES[o.modalidad] ?? o.modalidad}</td>
              <td>{PRIORIDADES[o.prioridad] ?? o.prioridad}</td>
              <td>{ESTADOS[o.estado as Estado] ?? o.estado}</td>
              <td>{o.asignado ?? '—'}</td>
              <td class="num">{numero(o.dias_abierta, 0)}</td>
            </tr>
          {:else}
            <tr><td colspan="8" class="muted">No hay averías abiertas.</td></tr>
          {/each}
        </tbody>
      </table>
    </div>

    <h2>Últimos 12 meses</h2>
    <div class="cifras">
      <div><span class="grande">{u.averias}</span> averías</div>
      <div><span class="grande">{u.inmediatas}</span> inmediatas · {u.diferidas} diferidas</div>
      <div><span class="grande">{h(u.horas_hasta_empezar)}</span> de media hasta empezar</div>
      <div><span class="grande">{numero(u.horas_parada, 1)} h</span> de parada</div>
      <div><span class="grande">{h(u.parada_media_horas)}</span> de parada media</div>
      <div><span class="grande">{euros(u.coste)}</span> de coste</div>
    </div>
    <p class="muted nota">
      Correctivo inmediato: se repara en cuanto se detecta para evitar consecuencias inaceptables. Diferido: se aplaza
      según las reglas dadas (UNE-EN 13306:2018, 7.7 y 7.8). Al avisar, las prioridades urgente y alta se clasifican
      como inmediato y el resto como diferido; el responsable puede cambiarlo.
    </p>

    <h2>Averías que se repiten</h2>
    <p class="muted">Dos o más averías del mismo elemento en la misma máquina con menos de 90 días entre ellas.</p>
    <table>
      <thead><tr><th>Máquina</th><th>Elemento</th><th class="num">Averías</th><th>Última</th><th></th></tr></thead>
      <tbody>
        {#each p.repetitivas as r (`${r.activo_id}-${r.elemento_id}`)}
          <tr>
            <td><a href={resolve('/activos/[id]', { id: String(r.activo_id) })}>{r.activo_codigo}</a></td>
            <td>{r.elemento}</td>
            <td class="num">{r.averias}</td>
            <td>{fecha(r.ultima)}</td>
            <td>
              <a href="{resolve('/averias')}?activo_id={r.activo_id}&elemento_id={r.elemento_id}">Ver historial</a>
            </td>
          </tr>
        {:else}
          <tr><td colspan="5" class="muted">Ninguna avería se repite.</td></tr>
        {/each}
      </tbody>
    </table>
  {/snippet}
</Cargando>

<style>
  .nota {
    font-size: 13px;
  }
</style>
