<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import { PRIORIDADES } from '#lib/features/ordenes/etiquetas.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal, numero, sumarDias } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Plan semanal de quien planifica: cada persona con sus horas por día frente a su capacidad, las órdenes por
   * programar (sin día o atrasadas) y las ventanas en que producción deja parar una máquina. Se programa arrastrando
   * una orden a la casilla de una persona y un día, o con los desplegables (en el móvil).
   * La cartera (backlog) se mide en semanas de trabajo del equipo; una cartera sana suele estar entre 2 y 4 semanas
   * (Palmer, «Maintenance Planning and Scheduling Handbook», 4.ª ed., McGraw-Hill, 2019).
   */
  type Plan = Awaited<ReturnType<typeof cargar>>;
  type OrdenPlan = Plan['ordenes'][number];
  const DIAS = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];

  const lunesDe = (f: string) => {
    const d = new Date(`${f}T12:00:00Z`);
    return sumarDias(f, -((d.getUTCDay() + 6) % 7));
  };
  let desde = $state(lunesDe(fechaLocal()));
  const hasta = $derived(sumarDias(desde, 6));
  const dias = $derived(Array.from({ length: 7 }, (_, i) => sumarDias(desde, i)));
  const hoy = fechaLocal();
  let version = $state(0);
  const cargar = (d: string, h: string) => api('GET', '/api/plan', { query: { desde: d, hasta: h } });
  const plan = $derived.by(() => {
    void version;
    return cargar(desde, hasta);
  });
  const activos = api('GET', '/api/activos');
  // Nombres de las especialidades (en las órdenes va el código).
  let especialidades = $state<Record<string, string>>({});
  void api('GET', '/api/maestros/{lista}', { params: { lista: 'especialidades' } }).then(
    (m) => (especialidades = Object.fromEntries(m.filas.map((f) => [f.codigo, f.nombre]))),
  );
  const form = new EstadoForm();

  const porProgramar = (p: Plan) =>
    p.ordenes.filter((o) => !o.fecha_programada || o.fecha_programada < desde || !o.asignado_id);
  const enCasilla = (p: Plan, persona: number | null, dia: string) =>
    p.ordenes.filter((o) => o.fecha_programada === dia && o.asignado_id === persona);
  const horasDe = (l: OrdenPlan[]) => l.reduce((s, o) => s + (o.horas_estimadas ?? 0), 0);
  const ventanasDe = (p: Plan, dia: string) =>
    p.ventanas.filter((v) => dia >= v.desde.slice(0, 10) && dia <= v.hasta.slice(0, 10));

  function programar(o: OrdenPlan, dia: string | null, persona: number | null) {
    void form.run(async () => {
      await api('PUT', '/api/ordenes/{id}/planificacion', {
        params: { id: o.id },
        body: { fecha_programada: dia, ...(persona !== o.asignado_id ? { asignado_id: persona } : {}) },
      });
      avisos.ok(dia ? `OT ${o.id} programada el ${fecha(dia)}` : `OT ${o.id} sin programar`);
      version++;
    });
  }

  // Arrastrar y soltar (en pantallas grandes).
  let arrastrando = $state<OrdenPlan | null>(null);
  let sobre = $state('');
  function soltar(e: DragEvent, dia: string, persona: number | null) {
    e.preventDefault();
    sobre = '';
    if (arrastrando) programar(arrastrando, dia, persona);
    arrastrando = null;
  }

  // Programar desde la lista (móvil).
  const eleccion = $state<Record<number, { dia: string; persona: number }>>({});
  const elegido = (o: OrdenPlan) =>
    eleccion[o.id] ?? {
      dia: o.fecha_programada && o.fecha_programada >= hoy ? o.fecha_programada : hoy,
      persona: o.asignado_id ?? 0,
    };

  // Ventanas de parada.
  let nuevaVentana = $state(false);
  let v_activo = $state(0);
  let v_desde = $state(fechaLocal());
  let v_hasta = $state(fechaLocal());
  let v_motivo = $state('');
  function crearVentana(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/plan/ventanas', {
        body: { activo_id: v_activo || null, desde: v_desde, hasta: v_hasta, motivo: v_motivo.trim() },
      });
      nuevaVentana = false;
      v_motivo = '';
      version++;
    });
  }
  function quitarVentana(id: number) {
    void form.run(async () => {
      await api('DELETE', '/api/plan/ventanas/{id}', { params: { id } });
      version++;
    });
  }
  const tonoCarga = (horas: number, capacidad: number) =>
    capacidad <= 0 ? '' : horas > capacidad ? 'exceso' : horas >= capacidad * 0.8 ? 'lleno' : '';
</script>

<div class="fila cabeza">
  <h1>Plan semanal</h1>
  <span class="fila">
    <button class="btn" type="button" onclick={() => (desde = sumarDias(desde, -7))}>← Anterior</button>
    <button class="btn sutil" type="button" onclick={() => (desde = lunesDe(fechaLocal()))}>Esta semana</button>
    <button class="btn" type="button" onclick={() => (desde = sumarDias(desde, 7))}>Siguiente →</button>
  </span>
</div>
<p class="muted">Semana del {fecha(desde)} al {fecha(hasta)}</p>

<Cargando promesa={plan}>
  {#snippet children(p)}
    <div class="cifras">
      <div><span class="grande">{p.cartera.ordenes}</span> órdenes abiertas</div>
      <div><span class="grande">{numero(p.cartera.horas, 1)}</span> h de trabajo previsto</div>
      <div class:alerta={p.cartera.sin_estimar > 0}>
        <span class="grande">{p.cartera.sin_estimar}</span> sin estimar
      </div>
      <div><span class="grande">{numero(p.cartera.capacidad_semanal, 0)}</span> h por semana del equipo</div>
      <div class:alerta={(p.cartera.semanas ?? 0) > 4}>
        <span class="grande" class:vacia={p.cartera.semanas === null}>
          {p.cartera.semanas === null ? 'Sin datos' : numero(p.cartera.semanas, 1)}
        </span> semanas de cartera
      </div>
    </div>
    <p class="muted nota">
      La cartera es el trabajo pendiente medido en semanas del equipo. Entre 2 y 4 semanas es lo habitual: menos, hay
      gente ociosa; más, el trabajo se acumula. Las órdenes sin horas estimadas no cuentan: estímalas.
    </p>

    <h2>Por programar</h2>
    {@const pendientes = porProgramar(p)}
    {#if pendientes.length === 0}
      <p class="muted">Todo lo abierto está programado y asignado.</p>
    {:else}
      <ul class="pendientes">
        {#each pendientes as o (o.id)}
          {@const e = elegido(o)}
          <li
            draggable="true"
            ondragstart={() => (arrastrando = o)}
            ondragend={() => (arrastrando = null)}
            class:urgente={o.prioridad === 1}
          >
            <div class="orden">
              <a href={resolve('/ordenes/[id]', { id: String(o.id) })}>OT {o.id}</a>
              <strong>{o.activo_codigo}</strong> · {o.titulo}
              <div class="muted pequeno">
                {PRIORIDADES[o.prioridad]} · {o.horas_estimadas === null
                  ? 'sin estimar'
                  : `${numero(o.horas_estimadas)} h`}
                {#if o.especialidad}· {especialidades[o.especialidad] ?? o.especialidad}{/if}
                {#if o.fecha_programada && o.fecha_programada < desde}· <span class="rojo">
                    atrasada ({fecha(o.fecha_programada)})
                  </span>{/if}
                {#if o.maquina_parada}· <span class="rojo">máquina parada</span>{/if}
                {#if o.permiso && !o.permiso_autorizado}· permiso sin autorizar{/if}
              </div>
            </div>
            <span class="fila programar">
              <select
                aria-label="Quién"
                value={e.persona}
                onchange={(ev) => (eleccion[o.id] = { ...e, persona: Number(ev.currentTarget.value) })}
              >
                <option value={0}>Sin asignar</option>
                {#each p.personas as per (per.id)}<option value={per.id}>{per.nombre}</option>{/each}
              </select>
              <input
                type="date"
                aria-label="Día"
                value={e.dia}
                onchange={(ev) => (eleccion[o.id] = { ...e, dia: ev.currentTarget.value })}
              />
              <button
                class="btn"
                type="button"
                disabled={form.ocupado}
                onclick={() => programar(o, e.dia, e.persona || null)}
              >
                Programar
              </button>
            </span>
          </li>
        {/each}
      </ul>
      <p class="muted nota solo-ancho">También puedes arrastrar una orden a la casilla de una persona y un día.</p>
    {/if}
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}

    <h2>Semana</h2>
    <div class="tabla-ancha">
      <table class="tablero">
        <thead>
          <tr>
            <th>Persona</th>
            {#each dias as d, i (d)}
              <th class:hoy={d === hoy}>
                {DIAS[i]}
                {d.slice(8)}/{d.slice(5, 7)}
                {#each ventanasDe(p, d) as v (v.id)}
                  <div class="ventana" title={v.motivo}>Parada: {v.activo_codigo ?? 'toda la planta'}</div>
                {/each}
              </th>
            {/each}
          </tr>
        </thead>
        <tbody>
          {#each [...p.personas.map( (x) => ({ id: x.id as number | null, nombre: x.nombre, horas_dia: x.horas_dia }) ), { id: null, nombre: 'Sin asignar', horas_dia: 0 }] as per (per.id ?? 0)}
            <tr>
              <th class="persona">
                {per.nombre}{#if per.horas_dia}<div class="muted pequeno">{numero(per.horas_dia)} h/día</div>{/if}
              </th>
              {#each dias as d, i (d)}
                {@const lista = enCasilla(p, per.id, d)}
                {@const horas = horasDe(lista)}
                {@const capacidad = i < 5 ? per.horas_dia : 0}
                <td
                  class="casilla {tonoCarga(horas, capacidad)}"
                  class:sobre={sobre === `${per.id}-${d}`}
                  ondragover={(e) => {
                    e.preventDefault();
                    sobre = `${per.id}-${d}`;
                  }}
                  ondragleave={() => (sobre = '')}
                  ondrop={(e) => soltar(e, d, per.id)}
                >
                  {#each lista as o (o.id)}
                    <div
                      class="ficha"
                      role="group"
                      aria-label={`OT ${o.id}`}
                      draggable="true"
                      ondragstart={() => (arrastrando = o)}
                      class:urgente={o.prioridad === 1}
                    >
                      <a href={resolve('/ordenes/[id]', { id: String(o.id) })}>{o.activo_codigo}</a>
                      <span class="pequeno">{o.titulo}</span>
                      <span class="muted pequeno">
                        {o.horas_estimadas === null ? '¿h?' : `${numero(o.horas_estimadas)} h`}
                      </span>
                    </div>
                  {/each}
                  {#if lista.length && capacidad}
                    <div class="carga pequeno">{numero(horas)} / {numero(capacidad)} h</div>
                  {/if}
                </td>
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>

    <h2>Ventanas de parada de producción</h2>
    <p class="muted nota">
      Cuándo producción deja parar una máquina (o la planta) para hacer el preventivo sin quitarle horas.
    </p>
    {#if p.ventanas.length}
      <ul>
        {#each p.ventanas as v (v.id)}
          <li>
            {v.activo_codigo ?? 'Toda la planta'}: {fecha(v.desde)}{v.hasta.slice(0, 10) !== v.desde.slice(0, 10)
              ? ` – ${fecha(v.hasta)}`
              : ''}
            {#if v.motivo}<span class="muted">· {v.motivo}</span>{/if}
            <button class="btn sutil" type="button" onclick={() => quitarVentana(v.id)}>Quitar</button>
          </li>
        {/each}
      </ul>
    {/if}
    {#if nuevaVentana}
      <form class="fila ventana-form" onsubmit={crearVentana}>
        <label class="campo">
          <span>Máquina</span>
          <select bind:value={v_activo}>
            <option value={0}>Toda la planta</option>
            {#await activos then lista}
              {#each lista as a (a.id)}<option value={a.id}>{a.codigo} · {a.nombre}</option>{/each}
            {/await}
          </select>
        </label>
        <label class="campo"><span>Desde</span><input type="date" required bind:value={v_desde} /></label>
        <label class="campo"><span>Hasta</span><input type="date" required min={v_desde} bind:value={v_hasta} /></label>
        <label class="campo"><span>Motivo</span><input maxlength="200" bind:value={v_motivo} /></label>
        <button class="btn primario" disabled={form.ocupado}>Añadir</button>
        <button class="btn sutil" type="button" onclick={() => (nuevaVentana = false)}>Cancelar</button>
      </form>
    {:else}
      <button class="btn" type="button" onclick={() => (nuevaVentana = true)}>Añadir ventana de parada</button>
    {/if}
  {/snippet}
</Cargando>

<style>
  .cabeza {
    justify-content: space-between;
    flex-wrap: wrap;
  }
  .nota {
    font-size: 13px;
  }
  .pequeno {
    font-size: 12px;
  }
  .rojo {
    color: var(--danger);
  }
  .pendientes {
    list-style: none;
    padding: 0;
    display: grid;
    gap: 8px;
  }
  .pendientes li {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 10px;
    background: var(--panel-2);
    border-radius: var(--radius);
    border-left: 3px solid transparent;
    cursor: grab;
  }
  .urgente {
    border-left-color: var(--danger) !important;
  }
  .orden {
    flex: 1 1 280px;
  }
  .programar {
    flex-wrap: wrap;
  }
  .tablero {
    min-width: 900px;
    table-layout: fixed;
  }
  .tablero th.persona {
    width: 140px;
    text-align: left;
  }
  .tablero th.hoy {
    color: var(--accent);
  }
  .casilla {
    vertical-align: top;
    height: 64px;
  }
  .casilla.lleno {
    background: color-mix(in srgb, var(--warn) 10%, transparent);
  }
  .casilla.exceso {
    background: color-mix(in srgb, var(--danger) 12%, transparent);
  }
  .casilla.sobre {
    outline: 2px dashed var(--accent);
  }
  .ficha {
    display: grid;
    padding: 4px 6px;
    margin-bottom: 4px;
    background: var(--panel-2);
    border-radius: 6px;
    border-left: 3px solid var(--accent);
    cursor: grab;
  }
  .carga {
    text-align: right;
    color: var(--muted);
  }
  .ventana {
    font-size: 11px;
    font-weight: 400;
    color: var(--ok);
  }
  .ventana-form {
    align-items: end;
    flex-wrap: wrap;
  }
  @media (max-width: 720px) {
    .solo-ancho {
      display: none;
    }
  }
</style>
