<script lang="ts">
  import { menuContextual } from '#lib/ui/clic-derecho.ts';
  import type { EntradaMenu } from '#lib/ui/menu.svelte.ts';
  import { resolve } from '$app/paths';
  import type { Esquema } from '#lib/api/client.ts';
  import { ESTADOS_ACTIVO } from './etiquetas.ts';
  import IconoMaquina from './IconoMaquina.svelte';
  import { iconoClase } from './vistas.ts';

  /**
   * Una máquina en la vista visual: su dibujo (del color de su estado), código, nombre, criticidad, estado, órdenes
   * abiertas, y su disponibilidad, averías y horas de parada del último año. La disponibilidad es la misma que la de su
   * ficha: horas de uso / (horas de uso + horas de parada por avería).
   * Sin recuadro: se separa de las demás con espacio.
   */
  let {
    activo: a,
    averias,
    parada,
    disponibilidad,
    menu,
  }: {
    activo: Esquema<'Activo'>;
    averias: number;
    parada: number;
    /** En %, o null si no hay horas de uso ni de parada en el periodo. */
    disponibilidad: number | null;
    /** El clic derecho de la tarjeta. */
    menu?: () => EntradaMenu[];
  } = $props();
  const fmt = (v: number) => v.toLocaleString('es-ES', { maximumFractionDigits: 1 });
</script>

<a
  class="maquina {a.estado}"
  href={resolve('/activos/[id]', { id: String(a.id) })}
  use:menuContextual={() => menu?.() ?? []}
>
  <span class="dibujo"><IconoMaquina icono={iconoClase(a.clase)} /></span>
  <span class="cabeza">
    <span class="codigo">{a.codigo}</span>
    <span class="crit crit-{a.criticidad}" title="Criticidad {a.criticidad}">{a.criticidad}</span>
  </span>
  <span class="nombre">{a.nombre}</span>
  <span class="estado">
    <span class="chapa" class:alerta={a.estado === 'parada'} class:bien={a.estado === 'servicio'}>
      {ESTADOS_ACTIVO[a.estado]}
    </span>
    {#if a.ordenes_abiertas}<span class="abiertas">
        {a.ordenes_abiertas}
        {a.ordenes_abiertas === 1 ? 'OT abierta' : 'OT abiertas'}
      </span>{/if}
  </span>
  <span class="datos">
    <span class="disponible" title="Funcionamiento / (funcionamiento + parada), últimos 12 meses">
      {#if disponibilidad === null}<span>Disponibilidad sin datos</span>{:else}<strong>
          {disponibilidad.toLocaleString('es-ES', { maximumFractionDigits: 2 })} %
        </strong> disponibilidad{/if}
    </span>
    <span><strong>{averias}</strong> {averias === 1 ? 'avería' : 'averías'}</span>
    <span><strong>{fmt(parada)}</strong> h parada</span>
    <span><strong>{a.horas_uso.toLocaleString('es-ES')}</strong> h de uso</span>
  </span>
</a>

<style>
  .maquina {
    display: grid;
    gap: 4px;
    align-content: start;
    color: var(--text);
    text-decoration: none;
    padding: 12px 4px 16px;
    border-radius: 12px;
  }
  .maquina:hover {
    background: var(--hover);
  }
  .maquina:hover .codigo {
    text-decoration: underline;
  }
  .dibujo {
    color: var(--accent);
    margin-bottom: 4px;
  }
  .maquina.parada .dibujo {
    color: var(--danger);
  }
  .maquina.baja .dibujo {
    color: var(--muted);
  }
  .cabeza {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .codigo {
    font-size: 20px;
    font-weight: 700;
    letter-spacing: 0.01em;
  }
  .crit {
    display: inline-grid;
    place-items: center;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    font-size: 11px;
    font-weight: 700;
    color: var(--muted);
    box-shadow: inset 0 0 0 1.5px currentColor;
  }
  .crit-A {
    color: var(--danger);
  }
  .crit-B {
    color: var(--warn);
  }
  .nombre {
    color: var(--muted);
    font-size: 14px;
  }
  .estado {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 10px;
    white-space: nowrap;
    align-items: center;
    font-size: 13px;
    margin-top: 2px;
  }
  .abiertas {
    color: var(--warn);
    font-weight: 600;
  }
  .datos {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 12px;
    font-size: 13px;
    color: var(--muted);
    margin-top: 6px;
  }
  .datos strong {
    color: var(--text);
    font-variant-numeric: tabular-nums;
  }
  .disponible {
    flex-basis: 100%;
  }
</style>
