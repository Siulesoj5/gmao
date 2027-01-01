<script lang="ts">
  import type { Snippet } from 'svelte';
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import BarrasHorizontales from '#lib/features/indicadores/BarrasHorizontales.svelte';
  import Cifra from '#lib/features/inicio/Cifra.svelte';
  import FilaOrden from '#lib/features/inicio/FilaOrden.svelte';
  import FilaTarea from '#lib/features/inicio/FilaTarea.svelte';
  import { accionesOrden } from '#lib/features/ordenes/acciones-orden.ts';
  import { menuOrden, type OrdenMenu } from '#lib/features/ordenes/menu-orden.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import {
    comparar,
    cuandoToca,
    cuentasResponsable,
    cuentasTecnico,
    diaCorto,
    fechaLarga,
    frasePendientes,
    periodos,
    piesResponsable,
    porHacer,
    preventivoParaMi,
    preventivoSemana,
    type Cambio,
  } from '#lib/features/inicio/resumen.ts';
  import Accesos from '#lib/features/inicio/Accesos.svelte';
  import Lista from '#lib/features/inicio/Lista.svelte';
  import { type Pieza, tramos } from '#lib/features/inicio/panel.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import Grupo from '#lib/ui/Grupo.svelte';
  import { Plegados } from '#lib/ui/recordar.svelte.ts';

  /**
   * «Mi resumen» con las piezas que se le den, en su orden. Las anchas y las estrechas que van seguidas se ponen en dos
   * columnas; una entera las parte. Cada pieza pide sus datos solo si está.
   */
  let { piezas, acciones }: { piezas: readonly Pieza[]; acciones?: Snippet } = $props();
  const esta = (b: Pieza['bloque']) => piezas.some((x) => x.bloque === b);
  const sesion = leerSesion();
  const yo = sesion.yo!;
  const ejecuta = sesion.puede('ordenes.ejecutar');
  const planifica = sesion.puede('ordenes.planificar');
  const avisa = sesion.puede('ordenes.avisar');

  // El personal de soporte sin un acceso autorizado no ve ninguna organización: solo puede pedir acceso.
  const sinAcceso = !yo.organizacion || !sesion.puede('activos.ver');
  // Sube al cambiar una orden desde el clic derecho, para volver a cargar lo pendiente.
  let version = $state(0);
  const mias = $derived.by(() => {
    void version;
    return sinAcceso ? Promise.resolve([]) : api('GET', '/api/ordenes', { query: { estado: 'abiertas', mias: '1' } });
  });
  const abiertas = $derived.by(() => {
    void version;
    return planifica ? api('GET', '/api/ordenes', { query: { estado: 'abiertas' } }) : null;
  });
  let asignables = $state<{ id: number; nombre: string }[]>([]);
  if (planifica)
    void api('GET', '/api/asignables').then(
      (l) => (asignables = l),
      () => undefined,
    );
  const accOrden = accionesOrden(planifica, () => version++);
  const quien = { yo: yo.id, puede: (p: Parameters<typeof sesion.puede>[0]) => sesion.puede(p) };
  const menuDe = (o: OrdenMenu) => menuOrden(o, quien, asignables, accOrden);
  const planes = sesion.puede('preventivo.ver') ? api('GET', '/api/planes') : null;
  const ultimos = $derived(esta('mis_avisos') ? api('GET', '/api/ordenes', { query: { mias: '1' } }) : null);

  const p30 = periodos(30);
  const p90 = periodos(90);
  const indicadores = $derived(
    esta('indicadores')
      ? Promise.all([
          api('GET', '/api/indicadores/resumen', { query: p30.actual }),
          api('GET', '/api/indicadores/resumen', { query: p30.anterior }),
          api('GET', '/api/indicadores/pareto', {
            query: { ...p90.actual, dimension: 'activo', medida: 'horas_parada' },
          }),
        ])
      : null,
  );

  /** Un indicador sin dato no enseña una raya grande: dice que no hay datos y por qué puede ser. */
  const formato = (v: number) => v.toLocaleString('es-ES', { maximumFractionDigits: 1 });

  const plegados = new Plegados('inicio');

  const resumen = $derived(Promise.all([mias, abiertas ?? Promise.resolve([]), planes ?? Promise.resolve([])]));
</script>

<header class="saludo">
  <div>
    <h1>Hola, {yo.nombre.split(' ')[0]}</h1>
    <p class="fecha muted">
      {fechaLarga()}<Cargando promesa={resumen} callado>
        {#snippet children([lista, todas])}
          {@const tareas = porHacer(lista, todas, { planifica, ejecuta })}
          &nbsp;· {frasePendientes(tareas.length, tareas.filter((x) => x.orden.prioridad === 1).length)
            .replace(/\.$/, '')
            .replace(/^T/, 't')}
        {/snippet}
      </Cargando>
    </p>
  </div>
  <div class="fila">
    {@render acciones?.()}
    {#if avisa}
      <a class="btn primario" href="{resolve('/ordenes')}?nueva=1">
        <Icono nombre="plus" tamano={15} />Avisar de una avería
      </a>
    {/if}
  </div>
</header>

{#snippet kpi(nombre: string, valor: number | null, unidad: string, cambio: Cambio | null, vacio: string)}
  <div class="kpi">
    <span class="nombre">{nombre}</span>
    {#if valor === null}
      <span class="vacio">{vacio}</span>
    {:else}
      <span class="valor">{formato(valor)}<small>{unidad}</small></span>
      {#if cambio}<span class="cambio {cambio.tono}">{cambio.texto}</span>{/if}
    {/if}
  </div>
{/snippet}

{#snippet pinta(b: Pieza['bloque'])}
  {#if b === 'cifras'}
    <Cargando promesa={resumen}>
      {#snippet children([lista, todas, listaPlanes])}
        {@const t = cuentasTecnico(lista)}
        {@const r = cuentasResponsable(todas, listaPlanes)}
        {@const tareas = porHacer(lista, todas, { planifica, ejecuta })}
        {@const pies = piesResponsable(todas, listaPlanes)}
        <div class="cifras">
          {#if planifica}
            <Cifra
              valor={r.avisos}
              nombre="Avisos por revisar"
              icono="averias"
              ruta="/ordenes"
              filtro="?estado=aviso"
              alerta
              pie={pies.avisos}
            />
            <Cifra
              valor={r.sin_asignar}
              nombre="Sin asignar"
              icono="user-x"
              ruta="/ordenes"
              filtro="?estado=pendiente"
              pie={pies.sin_asignar}
            />
            <Cifra
              valor={r.por_validar}
              nombre="Partes por validar"
              icono="clipboard-check"
              ruta="/ordenes"
              filtro="?estado=terminada"
              pie={pies.por_validar}
            />
            {#if planes}<Cifra
                valor={r.vencidos}
                nombre="Preventivos vencidos"
                icono="planes"
                ruta="/preventivo"
                alerta
                pie={pies.vencidos}
              />{/if}
          {:else if ejecuta}
            <Cifra valor={t.urgentes} nombre="Urgentes" icono="circle-alert" ruta="/ordenes" filtro="?mias=1" alerta />
            <Cifra
              valor={t.en_curso}
              nombre="En curso"
              icono="ordenes"
              ruta="/ordenes"
              filtro="?mias=1&estado=en_curso"
            />
            <Cifra
              valor={t.por_empezar}
              nombre="Por empezar"
              icono="user"
              ruta="/ordenes"
              filtro="?mias=1&estado=asignada"
            />
            <Cifra
              valor={t.en_espera}
              nombre="En espera"
              icono="circle-pause"
              ruta="/ordenes"
              filtro="?mias=1&estado=en_espera"
            />
          {:else}
            <Cifra
              valor={tareas.length}
              nombre="Mis avisos abiertos"
              icono="averias"
              ruta="/ordenes"
              filtro="?mias=1"
            />
          {/if}
        </div>
      {/snippet}
    </Cargando>
  {:else if b === 'por_hacer'}
    <Cargando promesa={resumen}>
      {#snippet children([lista, todas])}
        {@const tareas = porHacer(lista, todas, { planifica, ejecuta })}
        {@const nombrePorHacer = planifica || ejecuta ? 'Por hacer' : 'Mis avisos abiertos'}
        <Grupo
          nombre={nombrePorHacer}
          n={tareas.length}
          plegado={plegados.plegado('por-hacer')}
          alternar={() => plegados.alternar('por-hacer')}
        >
          {#snippet derecha()}<a class="enlace" href={resolve('/ordenes')}>Ver todas las órdenes</a>{/snippet}
          {#if tareas.length === 0}
            <p class="muted">Nada pendiente. Cuando llegue un aviso o te asignen una orden, saldrá aquí.</p>
          {:else}
            <ul class="lista">
              {#each tareas.slice(0, 8) as x (x.orden.id)}<FilaTarea
                  tipo={x.tipo}
                  orden={x.orden}
                  menu={menuDe}
                />{/each}
            </ul>
            {#if tareas.length > 8}
              <p class="mas"><a href={resolve('/ordenes')}>Ver las {tareas.length}</a></p>
            {/if}
          {/if}
        </Grupo>
      {/snippet}
    </Cargando>
  {:else if b === 'mis_avisos'}
    {#if ultimos}
      {#await ultimos then todos}
        {@const cerrados = todos
          .filter((o) => !['aviso', 'pendiente', 'asignada', 'en_curso', 'en_espera'].includes(o.estado))
          .toSorted((a, b) => b.creada.localeCompare(a.creada))
          .slice(0, 5)}
        {#if cerrados.length}
          <h2 class="doc-seccion">Cómo acabaron tus últimos avisos</h2>
          <ul class="lista">
            {#each cerrados as o (o.id)}<FilaOrden orden={o} />{/each}
          </ul>
        {/if}
      {/await}
    {/if}
  {:else if b === 'preventivo'}
    <Cargando promesa={resumen}>
      {#snippet children([, , listaPlanes])}
        {#if planes}
          {@const semana = (
            planifica ? preventivoSemana(listaPlanes) : preventivoParaMi(listaPlanes, yo.especialidad)
          ).slice(0, 6)}
          <Grupo
            nombre="Preventivo de esta semana"
            n={semana.length}
            plegado={plegados.plegado('preventivo')}
            alternar={() => plegados.alternar('preventivo')}
          >
            {#snippet derecha()}<a class="enlace" href={resolve('/preventivo')}>Ver el plan</a>{/snippet}
            {#if semana.length === 0}
              <p class="muted">No hay nada vencido ni nada que toque en los próximos 7 días.</p>
            {:else}
              <ul class="planes">
                {#each semana as p (p.id)}
                  <li class:vencido={p.vencido}>
                    <span class="dia">{diaCorto(p.proxima_fecha!)}</span>
                    <span><strong>{p.activo_codigo}</strong> {p.titulo}</span>
                    <span class="cuando">
                      {p.vencido ? cuandoToca(p.proxima_fecha!) : (p.tipo_inspeccion_nombre ?? '')}
                    </span>
                  </li>
                {/each}
              </ul>
            {/if}
          </Grupo>
        {/if}
      {/snippet}
    </Cargando>
  {:else if b === 'indicadores'}
    {#if indicadores}
      <div class="taller">
        <div class="titulo">
          <h2><Icono nombre="activity" tamano={17} />Cómo va el taller</h2>
          <span class="muted">últimos 30 días</span>
        </div>
        <Cargando promesa={indicadores}>
          {#snippet children([ahora, antes, pareto])}
            {@const vacio = 'Sin datos: no hay averías cerradas en estos días'}
            <div class="kpis">
              {@render kpi(
                'Disponibilidad',
                ahora.disponibilidad,
                ' %',
                comparar(ahora.disponibilidad, antes.disponibilidad, true, 'puntos', 'que antes'),
                'Sin datos de uso',
              )}
              {@render kpi(
                'Averías',
                ahora.fallos,
                '',
                comparar(ahora.fallos, antes.fallos, false, '', 'que antes'),
                '0',
              )}
              {@render kpi('MTBF', ahora.mtbf, ' h', comparar(ahora.mtbf, antes.mtbf, true, 'h', 'que antes'), vacio)}
              {@render kpi('MTTR', ahora.mttr, ' h', comparar(ahora.mttr, antes.mttr, false, 'h', 'que antes'), vacio)}
            </div>
            <BarrasHorizontales
              barras={pareto.barras.slice(0, 5)}
              unidad="h"
              titulo="Horas de parada por máquina · 90 días"
            />
            <p class="mas"><a href={resolve('/indicadores')}>Ver todos los indicadores</a></p>
          {/snippet}
        </Cargando>
      </div>
    {/if}
  {:else if b === 'accesos'}
    <Accesos />
  {:else}
    <Lista cual={b} />
  {/if}
{/snippet}

{#each tramos(piezas) as t, i (i)}
  {#if t.entero}
    {@render pinta(t.entero)}
  {:else}
    <div class="columnas" class:una={!t.anchas.length || !t.estrechas.length}>
      {#if t.anchas.length}
        <div class="principal">
          {#each t.anchas as b (b)}{@render pinta(b)}{/each}
        </div>
      {/if}
      {#if t.estrechas.length}
        <aside class="lado">
          {#each t.estrechas as b (b)}{@render pinta(b)}{/each}
        </aside>
      {/if}
    </div>
  {/if}
{/each}

<style>
  .saludo {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px 16px;
    margin-bottom: 20px;
  }
  .saludo h1 {
    margin: 0;
  }
  .fecha {
    margin: 2px 0 0;
  }
  .fecha::first-letter {
    text-transform: uppercase;
  }
  .columnas {
    margin-bottom: 28px;
    display: grid;
    grid-template-columns: minmax(0, 1.7fr) minmax(280px, 1fr);
    gap: 32px 48px;
    align-items: start;
  }
  .columnas.una {
    grid-template-columns: minmax(0, 1fr);
    max-width: 900px;
  }
  .principal,
  .lado {
    display: grid;
    gap: 24px;
    align-content: start;
    min-width: 0;
  }
  .cifras {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 16px 0;
    padding: 16px 0;
    margin-bottom: 28px;
    border-top: 1px solid var(--border);
    border-bottom: 1px solid var(--border);
  }
  .titulo {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: baseline;
    gap: 4px 16px;
    margin: 0;
  }
  .titulo h2 {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 16px;
  }
  .enlace {
    font-size: 14px;
    text-decoration: none;
  }
  .enlace:hover {
    text-decoration: underline;
  }
  .titulo h2 {
    margin: 0;
  }
  .lista,
  .planes {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .planes li {
    display: grid;
    grid-template-columns: 64px minmax(0, 1fr) auto;
    gap: 4px 12px;
    align-items: baseline;
    padding: 9px 0;
    border-bottom: 1px solid var(--border);
  }
  .dia {
    font-size: 12.5px;
    font-weight: 700;
    color: var(--muted);
    text-transform: uppercase;
    letter-spacing: 0.02em;
  }
  .cuando {
    color: var(--muted);
    font-size: 13px;
    white-space: nowrap;
  }
  .vencido .dia,
  .vencido .cuando {
    color: var(--danger);
  }
  .mas {
    margin: 10px 0 0;
  }
  .taller {
    display: grid;
    gap: 16px;
    align-content: start;
  }
  .kpis {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 18px 20px;
    margin-top: 4px;
  }
  .kpi {
    display: grid;
    gap: 1px;
    align-content: start;
  }
  .kpi .nombre {
    font-size: 13px;
    color: var(--muted);
  }
  .kpi .valor {
    font-size: 26px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.01em;
  }
  .kpi small {
    font-size: 15px;
    font-weight: 600;
  }
  .kpi .vacio {
    font-size: 13px;
    color: var(--muted);
    padding-top: 6px;
  }
  .cambio {
    font-size: 12.5px;
    font-weight: 600;
    color: var(--muted);
  }
  .cambio.mejor {
    color: var(--ok);
  }
  .cambio.peor {
    color: var(--danger);
  }
  @media (max-width: 600px) {
    .cifras {
      grid-template-columns: 1fr 1fr;
    }
    .cifras :global(.cifra:nth-child(odd)) {
      border-left: 0;
      padding-left: 0;
    }
    .planes li {
      grid-template-columns: 64px minmax(0, 1fr);
    }
    .planes .cuando {
      grid-column: 2;
    }
  }
  @media (max-width: 1000px) {
    .columnas {
      grid-template-columns: minmax(0, 1fr);
    }
    .taller {
      margin-top: 16px;
    }
  }
</style>
