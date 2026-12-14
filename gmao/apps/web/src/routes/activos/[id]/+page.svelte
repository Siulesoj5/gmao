<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import { CRITICIDADES, ESTADOS_ACTIVO } from '#lib/features/activos/etiquetas.ts';
  import IconoMaquina from '#lib/features/activos/IconoMaquina.svelte';
  import { averiasPorMes, iconoClase, ultimoNivel } from '#lib/features/activos/vistas.ts';
  import BarrasHorizontales from '#lib/features/indicadores/BarrasHorizontales.svelte';
  import ColumnasMes from '#lib/features/indicadores/ColumnasMes.svelte';
  import Indicador from '#lib/features/indicadores/Indicador.svelte';
  import { comparar, periodos } from '#lib/features/inicio/resumen.ts';
  import RegistrarUso from '#lib/features/activos/RegistrarUso.svelte';
  import { ESTADOS, fechaCorta, tonoEstado, TIPOS } from '#lib/features/ordenes/etiquetas.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';

  const sesion = leerSesion();
  const id = $derived(Number(page.params.id));
  let version = $state(0);
  const activo = $derived.by(() => {
    void version;
    return api('GET', '/api/activos/{id}', { params: { id } });
  });
  const ordenes = $derived(api('GET', '/api/ordenes', { query: { activo_id: id } }));
  let todas = $state(false);
  // Indicadores de esta máquina: el último año frente al anterior, y qué le falla más en los últimos tres años.
  const anio = periodos(365);
  const indicadores = $derived(
    sesion.puede('indicadores.ver')
      ? Promise.all([
          api('GET', '/api/indicadores/resumen', { query: { ...anio.actual, activo_id: id } }),
          api('GET', '/api/indicadores/resumen', { query: { ...anio.anterior, activo_id: id } }),
          api('GET', '/api/indicadores/pareto', {
            query: { ...periodos(3 * 365).actual, activo_id: id, dimension: 'elemento', medida: 'numero' },
          }),
        ])
      : null,
  );
  /** La dirección que va en la etiqueta QR pegada a la máquina. */
  const enlaceQr = (codigo: string) => `${location.origin}${resolve('/m/[codigo]', { codigo })}`;
</script>

<p><a href={resolve('/activos')}>← Máquinas</a></p>
<Cargando promesa={activo}>
  {#snippet children(a)}
    <div class="titulo {a.estado}">
      <span class="dibujo"><IconoMaquina icono={iconoClase(a.clase)} /></span>
      <div>
        <h1>{a.codigo} · {a.nombre}</h1>
        <span class="chapa" class:alerta={a.estado === 'parada'} class:bien={a.estado === 'servicio'}>
          {ESTADOS_ACTIVO[a.estado]}
        </span>
      </div>
    </div>
    <dl class="rejilla">
      <div>
        <dt>Clase</dt>
        <dd>{a.clase ?? 'Sin clase'}</dd>
      </div>
      <div>
        <dt>Criticidad</dt>
        <dd>{CRITICIDADES[a.criticidad]}</dd>
      </div>
      <div>
        <dt>Horas de uso</dt>
        <dd>{a.horas_uso.toLocaleString('es-ES')} h</dd>
      </div>
      <div>
        <dt>Fabricante y modelo</dt>
        <dd>{[a.fabricante, a.modelo, a.anio].filter(Boolean).join(' · ') || '—'}</dd>
      </div>
      <div>
        <dt>Ubicación</dt>
        <dd>{a.ubicacion || '—'}</dd>
      </div>
    </dl>
    <p class="muted qr">
      Etiqueta QR: <a href={resolve('/m/[codigo]', { codigo: a.codigo })}>{enlaceQr(a.codigo)}</a>
    </p>
  {/snippet}
</Cargando>

{#if indicadores}
  <h2>Cómo va <span class="muted sub">· últimos 12 meses</span></h2>
  <Cargando promesa={indicadores}>
    {#snippet children([ahora, antes, elementos])}
      <div class="rejilla kpis">
        <Indicador
          nombre="Disponibilidad"
          valor={ahora.disponibilidad}
          unidad="%"
          ayuda="Funcionamiento / (funcionamiento + parada)"
          medidor
          cambio={comparar(ahora.disponibilidad, antes.disponibilidad, true, 'puntos', 'que el año anterior')}
        />
        <Indicador
          nombre="Averías"
          valor={ahora.fallos}
          unidad=""
          ayuda="Correctivas terminadas"
          cambio={comparar(ahora.fallos, antes.fallos, false, '', 'que el año anterior')}
        />
        <Indicador
          nombre="MTBF"
          valor={ahora.mtbf}
          unidad="h"
          ayuda="Tiempo medio entre fallos"
          cambio={comparar(ahora.mtbf, antes.mtbf, true, 'h', 'que el año anterior')}
        />
        <Indicador
          nombre="MTTR"
          valor={ahora.mttr}
          unidad="h"
          ayuda="Tiempo medio de reparación"
          cambio={comparar(ahora.mttr, antes.mttr, false, 'h', 'que el año anterior')}
        />
      </div>
      <div class="graficas">
        {#await ordenes then lista}
          <ColumnasMes meses={averiasPorMes(lista)} titulo="Averías de cada mes" />
        {/await}
        <BarrasHorizontales
          barras={elementos.barras.slice(0, 6)}
          unidad={['avería', 'averías']}
          titulo="Qué falla más (3 años)"
          nombre={ultimoNivel}
          apilada
        />
      </div>
    {/snippet}
  </Cargando>
{/if}

{#if sesion.puede('uso.registrar')}
  <div class="uso"><RegistrarUso activoId={id} alRegistrar={() => version++} /></div>
{/if}

<h2>Órdenes de esta máquina</h2>
<Cargando promesa={ordenes}>
  {#snippet children(lista)}
    {#if lista.length === 0}
      <p class="muted">Ninguna.</p>
    {:else}
      <table>
        <thead><tr><th>N.º</th><th>Qué pasa</th><th>Tipo</th><th>Estado</th><th>Creada</th></tr></thead>
        <tbody>
          {#each todas ? lista : lista.slice(0, 15) as o (o.id)}
            <tr>
              <td><a href={resolve('/ordenes/[id]', { id: String(o.id) })}>{o.id}</a></td>
              <td>{o.titulo}</td>
              <td>{TIPOS[o.tipo]}</td>
              <td><span class="chapa {tonoEstado(o.estado)}">{ESTADOS[o.estado]}</span></td>
              <td>{fechaCorta(o.creada)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
      {#if lista.length > 15 && !todas}
        <p><button class="btn" type="button" onclick={() => (todas = true)}>Ver las {lista.length}</button></p>
      {/if}
    {/if}
  {/snippet}
</Cargando>

<style>
  .titulo {
    display: flex;
    gap: 16px;
    align-items: center;
    margin-bottom: 20px;
  }
  .titulo h1 {
    margin: 0 0 4px;
  }
  .dibujo {
    color: var(--accent);
  }
  .parada .dibujo {
    color: var(--danger);
  }
  .baja .dibujo {
    color: var(--muted);
  }
  dl {
    margin: 0;
  }
  dt {
    font-size: 13px;
    color: var(--muted);
  }
  dd {
    margin: 2px 0 0;
  }
  .sub {
    font-weight: 400;
    font-size: 15px;
  }
  .kpis {
    margin-bottom: 32px;
  }
  .graficas {
    display: grid;
    gap: 32px 48px;
    grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
  }
  @media (max-width: 900px) {
    .graficas {
      grid-template-columns: 1fr;
    }
  }
  .uso {
    margin-top: 36px;
    max-width: 560px;
  }
  .qr {
    margin: 12px 0 16px;
    word-break: break-all;
  }
</style>
