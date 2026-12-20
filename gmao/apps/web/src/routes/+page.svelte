<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import BarrasHorizontales from '#lib/features/indicadores/BarrasHorizontales.svelte';
  import Indicador from '#lib/features/indicadores/Indicador.svelte';
  import Cifra from '#lib/features/inicio/Cifra.svelte';
  import FilaOrden from '#lib/features/inicio/FilaOrden.svelte';
  import {
    comparar,
    cuandoToca,
    cuentasResponsable,
    cuentasTecnico,
    fechaLarga,
    frasePendientes,
    loSiguiente,
    periodos,
    preventivoParaMi,
  } from '#lib/features/inicio/resumen.ts';
  import SolicitarSoporte from '#lib/features/organizaciones/SolicitarSoporte.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';

  /**
   * Inicio: primero, lo que tengo pendiente (según lo que puedo hacer); después, el preventivo que viene y cómo va el
   * taller en los últimos 30 días frente a los 30 anteriores.
   */
  const sesion = leerSesion();
  const yo = sesion.yo!;
  const ejecuta = sesion.puede('ordenes.ejecutar');
  const planifica = sesion.puede('ordenes.planificar');
  const avisa = sesion.puede('ordenes.avisar');

  // El personal de soporte sin un acceso autorizado no ve ninguna organización: solo puede pedir acceso.
  const sinAcceso = !yo.organizacion || !sesion.puede('activos.ver');
  const mias = sinAcceso
    ? Promise.resolve([])
    : api('GET', '/api/ordenes', { query: { estado: 'abiertas', mias: '1' } });
  const abiertas = planifica ? api('GET', '/api/ordenes', { query: { estado: 'abiertas' } }) : null;
  const planes = sesion.puede('preventivo.ver') ? api('GET', '/api/planes') : null;
  // Quien solo avisa ve también cómo acabaron sus últimos avisos.
  const ultimos = !ejecuta && !planifica ? api('GET', '/api/ordenes', { query: { mias: '1' } }) : null;

  const p30 = periodos(30);
  const p90 = periodos(90);
  const indicadores = sesion.puede('indicadores.ver')
    ? Promise.all([
        api('GET', '/api/indicadores/resumen', { query: p30.actual }),
        api('GET', '/api/indicadores/resumen', { query: p30.anterior }),
        api('GET', '/api/indicadores/pareto', {
          query: { ...p90.actual, dimension: 'activo', medida: 'horas_parada' },
        }),
      ])
    : null;

  const resumen = Promise.all([mias, abiertas ?? Promise.resolve([]), planes ?? Promise.resolve([])]);
</script>

<header class="saludo">
  <h1>Hola, {yo.nombre.split(' ')[0]}</h1>
  <p class="fecha muted">{fechaLarga()}</p>
</header>

{#if yo.rol === 'soporte' || yo.rol === 'plataforma'}
  <SolicitarSoporte alCambiar={() => window.location.reload()} />
{/if}

<Cargando promesa={resumen}>
  {#snippet children([lista, todas, listaPlanes])}
    {@const t = cuentasTecnico(lista)}
    {@const r = cuentasResponsable(todas, listaPlanes)}
    {@const siguiente = loSiguiente(lista.filter((o) => ejecuta || o.estado === 'aviso' || !planifica))}
    {@const total = planifica ? siguiente.length + r.avisos + r.sin_asignar + r.por_validar : siguiente.length}
    <p class="frase">{frasePendientes(total, t.urgentes)}</p>

    <div class="cifras">
      {#if planifica}
        <Cifra valor={r.avisos} nombre="Avisos por revisar" ruta="/ordenes" filtro="?estado=aviso" alerta />
        <Cifra valor={r.sin_asignar} nombre="Sin asignar" ruta="/ordenes" filtro="?estado=pendiente" />
        <Cifra valor={r.por_validar} nombre="Partes por validar" ruta="/ordenes" filtro="?estado=terminada" />
        {#if planes}<Cifra valor={r.vencidos} nombre="Preventivos vencidos" ruta="/preventivo" alerta />{/if}
      {/if}
      {#if ejecuta && !planifica}
        <Cifra valor={t.urgentes} nombre="Urgentes" ruta="/ordenes" filtro="?mias=1" alerta />
        <Cifra valor={t.en_curso} nombre="En curso" ruta="/ordenes" filtro="?mias=1&estado=en_curso" />
        <Cifra valor={t.por_empezar} nombre="Por empezar" ruta="/ordenes" filtro="?mias=1&estado=asignada" />
        <Cifra valor={t.en_espera} nombre="En espera" ruta="/ordenes" filtro="?mias=1&estado=en_espera" />
      {/if}
      {#if !ejecuta && !planifica}
        <Cifra valor={siguiente.length} nombre="Mis avisos abiertos" ruta="/ordenes" filtro="?mias=1" />
      {/if}
      {#if avisa && !planifica}
        <div class="accion">
          <a class="btn primario" href="{resolve('/ordenes')}?nueva=1">Avisar de una avería</a>
        </div>
      {/if}
    </div>

    <h2>{planifica ? 'Asignado a mí' : ejecuta ? 'Lo siguiente' : 'Mis avisos abiertos'}</h2>
    {#if siguiente.length === 0}
      <p class="muted">
        {planifica && total > 0
          ? 'No tienes órdenes asignadas a ti. Lo que espera tu decisión está más abajo.'
          : 'Nada pendiente.'}
      </p>
    {:else}
      <ul class="lista">
        {#each siguiente.slice(0, 8) as o (o.id)}<FilaOrden orden={o} />{/each}
      </ul>
      {#if siguiente.length > 8}<p><a href="{resolve('/ordenes')}?mias=1">Ver las {siguiente.length}</a></p>{/if}
    {/if}

    {#if ultimos}
      {#await ultimos then todos}
        {@const cerrados = todos
          .filter((o) => !['aviso', 'pendiente', 'asignada', 'en_curso', 'en_espera'].includes(o.estado))
          .toSorted((a, b) => b.creada.localeCompare(a.creada))
          .slice(0, 5)}
        {#if cerrados.length}
          <h2>Cómo acabaron tus últimos avisos</h2>
          <ul class="lista">
            {#each cerrados as o (o.id)}<FilaOrden orden={o} />{/each}
          </ul>
        {/if}
      {/await}
    {/if}

    {#if planifica}
      {@const decidir = todas.filter((o) => o.estado === 'aviso' || o.estado === 'terminada')}
      {#if decidir.length}
        <h2>Esperan tu decisión</h2>
        <ul class="lista">
          {#each loSiguiente(todas.filter((o) => o.estado === 'aviso')).slice(0, 5) as o (o.id)}<FilaOrden
              orden={o}
            />{/each}
          {#each todas.filter((o) => o.estado === 'terminada').slice(0, 5) as o (o.id)}<FilaOrden orden={o} />{/each}
        </ul>
      {/if}
    {/if}

    {#if planes}
      {@const proximos = (
        planifica
          ? listaPlanes
              .filter((p) => p.proxima_fecha)
              .toSorted((a, b) => a.proxima_fecha!.localeCompare(b.proxima_fecha!))
          : preventivoParaMi(listaPlanes, yo.especialidad)
      ).slice(0, 5)}
      {#if proximos.length}
        <h2>{planifica ? 'Preventivo próximo' : 'Preventivo de esta semana'}</h2>
        <ul class="planes">
          {#each proximos as p (p.id)}
            <li class:vencido={p.vencido}>
              <span><strong>{p.activo_codigo}</strong> {p.titulo}</span>
              <span class="cuando">{cuandoToca(p.proxima_fecha!)}</span>
            </li>
          {/each}
        </ul>
        <p><a href={resolve('/preventivo')}>Ver todo el preventivo</a></p>
      {/if}
    {/if}
  {/snippet}
</Cargando>

{#if indicadores}
  <h2>Cómo va el taller <span class="muted sub">· últimos 30 días</span></h2>
  <Cargando promesa={indicadores}>
    {#snippet children([ahora, antes, pareto])}
      <div class="taller">
        <div class="rejilla kpis">
          <Indicador
            nombre="Disponibilidad"
            valor={ahora.disponibilidad}
            unidad="%"
            ayuda="Del conjunto del taller"
            medidor
            cambio={comparar(ahora.disponibilidad, antes.disponibilidad, true, 'puntos')}
          />
          <Indicador
            nombre="Averías"
            valor={ahora.fallos}
            unidad=""
            ayuda="Correctivas terminadas"
            cambio={comparar(ahora.fallos, antes.fallos, false)}
          />
          <Indicador
            nombre="MTBF"
            valor={ahora.mtbf}
            unidad="h"
            ayuda="Tiempo medio entre fallos"
            cambio={comparar(ahora.mtbf, antes.mtbf, true, 'h')}
          />
          <Indicador
            nombre="MTTR"
            valor={ahora.mttr}
            unidad="h"
            ayuda="Tiempo medio de reparación"
            cambio={comparar(ahora.mttr, antes.mttr, false, 'h')}
          />
        </div>
        <div>
          <BarrasHorizontales
            barras={pareto.barras.slice(0, 5)}
            unidad="h"
            titulo="Máquinas con más horas de parada (90 días)"
          />
          <p><a href={resolve('/indicadores')}>Ver todos los indicadores</a></p>
        </div>
      </div>
    {/snippet}
  </Cargando>
{/if}

<style>
  .saludo {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 4px 16px;
  }
  .saludo h1 {
    margin: 0;
    font-size: 30px;
  }
  .fecha {
    margin: 0;
  }
  .fecha::first-letter {
    text-transform: uppercase;
  }
  .frase {
    font-size: 18px;
    margin: 6px 0 28px;
  }
  .cifras {
    display: grid;
    gap: 20px 32px;
    grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
    align-items: end;
  }
  .accion {
    align-self: center;
    justify-self: start;
  }
  .accion .btn {
    white-space: nowrap;
  }
  .lista,
  .planes {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 4px;
  }
  .planes li {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 4px 16px;
    padding: 6px 0;
  }
  .cuando {
    color: var(--muted);
    font-size: 13px;
  }
  .vencido .cuando {
    color: var(--danger);
    font-weight: 600;
  }
  .sub {
    font-weight: 400;
    font-size: 15px;
  }
  .taller {
    display: grid;
    gap: 32px 48px;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }
  .kpis {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 24px 32px;
  }
  @media (max-width: 900px) {
    .taller {
      grid-template-columns: 1fr;
    }
  }
</style>
