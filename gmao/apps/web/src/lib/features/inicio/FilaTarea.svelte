<script lang="ts">
  import { resolve } from '$app/paths';
  import { ESTADOS, type Orden } from '../ordenes/etiquetas.ts';
  import { haceCuanto, TONO_PRIORIDAD, type TipoTarea } from './resumen.ts';

  /**
   * Una fila de «Por hacer»: una etiqueta con lo que toca (revisar un aviso, asignar, validar un parte…), la máquina y
   * el trabajo con una línea de detalle, cuánto hace y el enlace para hacerlo.
   */
  let { tipo, orden: o }: { tipo: TipoTarea; orden: Orden } = $props();

  // «urgente», «alta», «normal» o «baja».
  const prioridad = $derived(TONO_PRIORIDAD[o.prioridad] ?? '');
  const etiqueta = $derived(
    tipo === 'aviso'
      ? { texto: 'Aviso', tono: 'aviso' }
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
  const detalle = $derived(
    [
      tipo === 'aviso' && o.solicitante ? `Avisó ${o.solicitante}` : null,
      tipo === 'sin_asignar' ? 'Sin asignar' : null,
      tipo === 'validar' ? `Parte de ${o.asignado ?? 'sin nombre'}` : null,
      tipo === 'validar' && o.horas_trabajo ? `${o.horas_trabajo.toLocaleString('es-ES')} h` : null,
      tipo !== 'validar' ? prioridad : null,
      o.maquina_parada ? 'máquina parada' : null,
    ]
      .filter(Boolean)
      .join(' · '),
  );
  const accion = $derived(
    { aviso: 'Revisar', sin_asignar: 'Asignar', validar: 'Validar', mia: 'Abrir', mi_aviso: 'Ver' }[tipo],
  );
</script>

<li>
  <span class="etiqueta {etiqueta.tono}">{etiqueta.texto}</span>
  <a class="que" href={resolve('/ordenes/[id]', { id: String(o.id) })}>
    <span class="titulo"><span class="codigo">{o.activo_codigo}</span> {o.titulo}</span>
    <span class="detalle">{detalle}</span>
  </a>
  <span class="cuando">{haceCuanto(o.creada)}</span>
  <a
    class="accion"
    href={resolve('/ordenes/[id]', { id: String(o.id) })}
    aria-label="{accion}: {o.activo_codigo}, {o.titulo}"
  >
    {accion}
  </a>
</li>

<style>
  li {
    display: grid;
    grid-template-columns: 84px minmax(0, 1fr) auto auto;
    gap: 4px 14px;
    align-items: center;
    padding: 11px 0;
    border-bottom: 1px solid var(--border);
  }
  .etiqueta {
    justify-self: start;
    font-size: 12px;
    font-weight: 600;
    padding: 1px 8px;
    border-radius: 999px;
    background: var(--hover);
    color: var(--muted);
    white-space: nowrap;
  }
  .etiqueta.aviso {
    background: color-mix(in srgb, var(--warn) 16%, transparent);
    color: var(--warn);
  }
  .etiqueta.urgente {
    background: color-mix(in srgb, var(--danger) 14%, transparent);
    color: var(--danger);
  }
  .etiqueta.bien {
    background: var(--accent-soft);
    color: var(--accent);
  }
  .etiqueta.info {
    background: color-mix(in srgb, var(--serie-1) 14%, transparent);
    color: var(--link);
  }
  .que {
    display: grid;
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
    margin-right: 4px;
    font-variant-numeric: tabular-nums;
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
    font-weight: 600;
    font-size: 14px;
    text-decoration: none;
  }
  .accion:hover {
    text-decoration: underline;
  }
  @media (max-width: 600px) {
    li {
      grid-template-columns: minmax(0, 1fr) auto;
    }
    .etiqueta {
      grid-column: 1 / -1;
    }
    .cuando {
      display: none;
    }
  }
</style>
