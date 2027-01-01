<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fecha, numero } from '#lib/ui/formato.ts';
  import SelectorVista from '#lib/ui/SelectorVista.svelte';
  import { type Carga, comoVa, nombrePeriodo } from './carga.ts';

  /** El trabajo que viene frente a las horas del equipo, por días, semanas o meses. Cada periodo se abre hasta sus órdenes. */
  let { especialidad }: { especialidad: string } = $props();
  const CADA = [
    { valor: 'dia', nombre: 'Por días', icono: 'calendar-check' },
    { valor: 'semana', nombre: 'Por semanas', icono: 'calendar' },
    { valor: 'mes', nombre: 'Por meses', icono: 'planificacion' },
  ] as const;
  const QUE = { firme: 'Con día y persona', sin_persona: 'Con día, sin persona', previsto: 'Revisiones que tocarán' };
  const TIPOS = Object.keys(QUE) as (keyof typeof QUE)[];
  let cada = $state<Carga['cada']>('semana');
  const datos = $derived(api('GET', '/api/plan/carga', { query: { cada, ...(especialidad ? { especialidad } : {}) } }));
  /** Todas las barras a la misma escala: la del periodo con más horas, de trabajo o de equipo. */
  const tope = (d: Carga) => Math.max(1, ...d.periodos.map((p) => Math.max(p.capacidad, comoVa(p, 0).horas)));
</script>

<div class="barra">
  <SelectorVista opciones={CADA} valor={cada} cambiar={(v) => (cada = v)} />
  <p class="leyenda">
    {#each TIPOS as q (q)}<span><i class={q}></i>{QUE[q]}</span>{/each}
    <span><i class="raya"></i>Horas del equipo</span>
  </p>
</div>

<Cargando promesa={datos}>
  {#snippet children(d)}
    {@const max = tope(d)}
    {#if d.sin_dia.ordenes}
      <p>
        Además hay <b>{d.sin_dia.ordenes}</b>
        {d.sin_dia.ordenes === 1 ? 'orden' : 'órdenes'} sin día, con {numero(d.sin_dia.horas, 1)} h.
      </p>
    {/if}
    <ul class="periodos">
      {#each d.periodos as p (p.desde)}
        {@const va = comoVa(p, d.reserva)}
        <li>
          <details>
            <summary>
              <b class="nombre">{nombrePeriodo(p, d.cada)}</b>
              <span class="pista" aria-hidden="true">
                {#each TIPOS as q (q)}<span class={q} style:width="{(p[q] / max) * 100}%"></span>{/each}
                {#if p.capacidad}<span class="tope" style:left="{(p.capacidad / max) * 100}%"></span>{/if}
              </span>
              <span class="cuenta">
                <span>{numero(va.horas, 1)} h de {numero(p.capacidad, 1)} h</span>
                <small class={va.tono}>{va.texto}</small>
              </span>
            </summary>
            {#if p.sin_estimar}
              <p class="muted">
                {p.sin_estimar === 1 ? 'Uno no tiene' : `${p.sin_estimar} no tienen`} horas puestas y no cuentan.
              </p>
            {/if}
            <ul class="trabajos">
              {#each p.trabajos as t (`${t.orden_id}-${t.plan_id}-${t.dia}`)}
                <li>
                  <span>
                    <i class={t.que}></i>
                    {#if t.orden_id}
                      <a href={resolve('/ordenes/[id]', { id: String(t.orden_id) })}>{t.activo} · {t.titulo}</a>
                    {:else}
                      <a href={resolve('/preventivo/planes/[id]', { id: String(t.plan_id) })}>
                        {t.activo} · {t.titulo}
                      </a>
                    {/if}
                    <small class="muted">
                      {t.atrasado ? 'Atrasada, era para el' : ''}
                      {fecha(t.dia)}{t.persona ? ` · ${t.persona}` : ''}
                    </small>
                  </span>
                  <span>{t.horas === null ? 'sin horas' : `${numero(t.horas, 1)} h`}</span>
                </li>
              {:else}<li class="muted">Nada puesto.</li>{/each}
            </ul>
          </details>
        </li>
      {/each}
    </ul>
    <p class="muted">
      Las horas del equipo ya quitan descansos, fiestas, ausencias y otras tareas{d.reserva
        ? `, y se avisa si no queda el ${d.reserva} % para urgencias`
        : ''}. Lo atrasado cuenta en el primero. Lo que hace un proveedor no cuenta.
    </p>
  {/snippet}
</Cargando>

<style>
  .barra {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 24px;
    margin: 8px 0 12px;
  }
  .leyenda {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 16px;
    margin: 0;
    font-size: 13.5px;
    color: var(--muted);
  }
  i {
    display: inline-block;
    width: 10px;
    height: 10px;
    margin-right: 6px;
    border-radius: 2px;
  }
  .firme {
    background: var(--serie-1);
  }
  .sin_persona {
    background: var(--serie-3);
  }
  .previsto {
    background: var(--linea);
  }
  .raya {
    width: 2px;
    height: 14px;
    vertical-align: -2px;
    background: var(--text);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .periodos > li {
    border-bottom: 1px solid var(--border);
  }
  summary {
    display: grid;
    grid-template-columns: 130px 1fr 190px;
    align-items: center;
    gap: 16px;
    padding: 10px 0;
    cursor: pointer;
    list-style: none;
  }
  summary:hover {
    background: var(--hover);
  }
  .pista {
    position: relative;
    display: flex;
    height: 18px;
  }
  .tope {
    position: absolute;
    top: -4px;
    bottom: -4px;
    width: 2px;
    margin-left: -1px;
    background: var(--text);
  }
  .cuenta {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .cuenta small {
    display: block;
    color: var(--muted);
  }
  .cuenta .rojo {
    color: var(--danger);
  }
  .cuenta .ambar {
    color: var(--warn);
  }
  .trabajos {
    padding: 0 0 12px 16px;
  }
  .trabajos li {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    padding: 6px 0;
  }
  @media (max-width: 640px) {
    summary {
      grid-template-columns: 1fr auto;
      gap: 6px 12px;
    }
    .pista {
      grid-column: 1 / -1;
      grid-row: 2;
    }
  }
</style>
