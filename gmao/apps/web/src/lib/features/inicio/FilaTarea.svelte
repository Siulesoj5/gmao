<script lang="ts">
  import { resolve } from '$app/paths';
  import Icono from '#lib/features/marco/Icono.svelte';
  import type { NombreIcono } from '#lib/features/marco/iconos.ts';
  import { esPropuesta, ESTADOS, type Orden } from '../ordenes/etiquetas.ts';
  import { menuContextual } from '#lib/ui/clic-derecho.ts';
  import type { EntradaMenu } from '#lib/ui/menu.svelte.ts';
  import { haceCuanto, TONO_PRIORIDAD, type TipoTarea } from './resumen.ts';
  import { conFicha } from '#lib/features/usuarios/ficha-breve.svelte.ts';

  /**
   * Una fila de «Por hacer»: una etiqueta con lo que toca (revisar un aviso, asignar, validar un parte…), la máquina y
   * el trabajo con una línea de detalle, cuánto hace y el enlace para hacerlo.
   */
  let { tipo, orden: o, menu }: { tipo: TipoTarea; orden: Orden; menu?: (o: Orden) => EntradaMenu[] } = $props();

  // «urgente», «alta», «normal» o «baja».
  const prioridad = $derived(TONO_PRIORIDAD[o.prioridad] ?? '');
  const etiqueta = $derived(
    tipo === 'aviso'
      ? { texto: esPropuesta(o) ? 'Propuesta' : 'Aviso', tono: 'aviso' }
      : tipo === 'sin_asignar'
        ? o.prioridad === 1
          ? { texto: 'Urgente', tono: 'urgente' }
          : { texto: 'Sin asignar', tono: '' }
        : tipo === 'validar'
          ? { texto: 'Validar', tono: 'bien' }
          : o.estado === 'en_curso'
            ? { texto: 'En curso', tono: 'info' }
            : tipo === 'mia'
              ? { texto: 'Para ti', tono: 'info' }
              : { texto: ESTADOS[o.estado], tono: '' },
  );
  /** De quién es lo que hay que hacer: quien avisó o quien hizo el parte. */
  const quien = $derived(
    tipo === 'aviso' && o.solicitante
      ? { antes: 'Avisó', id: o.solicitante_id, nombre: o.solicitante }
      : tipo === 'validar'
        ? { antes: 'Parte de', id: o.asignado_id, nombre: o.asignado ?? 'sin nombre' }
        : null,
  );
  const detalle = $derived(
    [
      tipo === 'sin_asignar' ? 'Sin asignar' : null,
      tipo === 'validar' && o.horas_trabajo ? `${o.horas_trabajo.toLocaleString('es-ES')} h` : null,
      tipo !== 'validar' ? prioridad : null,
      o.maquina_parada ? 'máquina parada' : null,
    ]
      .filter(Boolean)
      .join(' · '),
  );
  const ICONO: Record<TipoTarea, NombreIcono> = {
    aviso: 'averias',
    sin_asignar: 'circle-alert',
    validar: 'clipboard-check',
    mia: 'user',
    mi_aviso: 'averias',
  };
  // El color de la pastilla, con las clases comunes de `.chapa` (sin clase, azul).
  const TONO_CHAPA: Record<string, string> = { aviso: 'aviso', urgente: 'alerta', bien: 'bien', info: '', '': 'gris' };
  const accion = $derived(
    { aviso: 'Revisar', sin_asignar: 'Asignar', validar: 'Validar', mia: 'Abrir', mi_aviso: 'Ver' }[tipo],
  );
</script>

<li use:menuContextual={() => menu?.(o) ?? []}>
  <span class="icono"><Icono nombre={esPropuesta(o) ? 'planes' : ICONO[tipo]} tamano={17} /></span>
  <a class="que" href={resolve('/ordenes/[id]', { id: String(o.id) })}>
    <span class="titulo"><span class="codigo">{o.activo_codigo}</span> {o.titulo}</span>
    <span class="detalle">
      <span class="chapa {TONO_CHAPA[etiqueta.tono] ?? 'gris'}">{etiqueta.texto}</span>
      {#if quien}<span>
          {quien.antes} <span {...conFicha(quien.id, quien.nombre)}>{quien.nombre}</span>
        </span>{/if}{quien && detalle ? ' · ' : ''}{detalle}
    </span>
  </a>
  <span class="cuando">{haceCuanto(o.creada)}</span>
  <a
    class="btn accion"
    href={resolve('/ordenes/[id]', { id: String(o.id) })}
    aria-label="{accion}: {o.activo_codigo}, {o.titulo}"
  >
    {accion}
  </a>
</li>

<style>
  li {
    display: grid;
    grid-template-columns: 26px minmax(0, 1fr) auto auto;
    gap: 4px 14px;
    align-items: center;
    padding: 11px 0;
    border-bottom: 1px solid var(--border);
  }
  .icono {
    color: var(--muted);
    display: inline-flex;
    padding-left: 4px;
  }
  .que {
    display: grid;
    gap: 3px;
    color: var(--text);
    text-decoration: none;
    min-width: 0;
  }
  .que:hover .titulo {
    text-decoration: underline;
  }
  .titulo {
    font-weight: 600;
  }
  .codigo {
    color: var(--muted);
    font-size: 13px;
    font-weight: 450;
    letter-spacing: 0.04em;
    margin-right: 4px;
    font-variant-numeric: tabular-nums;
  }
  .detalle {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 8px;
  }
  .detalle,
  .cuando {
    color: var(--muted);
    font-size: 13px;
  }
  .cuando {
    white-space: nowrap;
  }
  .accion {
    font-size: 13.5px;
  }
  @media (max-width: 600px) {
    li {
      grid-template-columns: 26px minmax(0, 1fr) auto;
    }
    .cuando {
      display: none;
    }
  }
</style>
