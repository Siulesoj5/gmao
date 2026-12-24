<script lang="ts">
  import Icono from '#lib/features/marco/Icono.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal, numero, sumarDias } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { conFicha } from '#lib/features/usuarios/ficha-breve.svelte.ts';

  /**
   * Producción de cada turno (tiempo planificado, paradas, piezas y piezas buenas) y el OEE que sale de ella, según
   * la ISO 22400-2:2014: disponibilidad × rendimiento × calidad. Sin el tiempo de ciclo ideal de la máquina (en su
   * ficha) no hay rendimiento ni OEE.
   */
  const sesion = leerSesion();
  const registra = sesion.puede('produccion.registrar');
  const ve = sesion.puede('indicadores.ver');
  const planifica = sesion.puede('ordenes.planificar');
  const yo = sesion.yo!.id;
  let hasta = $state(fechaLocal());
  let desde = $state(sumarDias(fechaLocal(), -29));
  let version = $state(0);
  const registros = $derived.by(() => {
    void version;
    return api('GET', '/api/produccion', { query: { desde, hasta } });
  });
  const oee = $derived.by(() => {
    void version;
    return ve ? api('GET', '/api/oee', { query: { desde, hasta } }) : Promise.resolve(null);
  });
  const activos = api('GET', '/api/activos');

  let activo_id = $state<number | ''>('');
  let dia = $state(fechaLocal());
  let turno = $state('mañana');
  let planificados = $state<number | null>(480);
  let paradas = $state<number | null>(0);
  let piezas = $state<number | null>(null);
  let buenas = $state<number | null>(null);
  const form = new EstadoForm();

  function apuntar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/produccion', {
        body: {
          activo_id: Number(activo_id),
          fecha: dia,
          turno,
          minutos_planificados: planificados ?? 0,
          minutos_parada: paradas ?? 0,
          piezas: piezas ?? 0,
          piezas_buenas: buenas ?? piezas ?? 0,
        },
      });
      avisos.ok('Turno apuntado');
      piezas = null;
      buenas = null;
      paradas = 0;
      version++;
    });
  }
  function borrar(r: Awaited<typeof registros>[number]) {
    const { activo_id, fecha, turno, minutos_planificados, minutos_parada, piezas, piezas_buenas } = r;
    const antes = { activo_id, fecha, turno, minutos_planificados, minutos_parada, piezas, piezas_buenas };
    void form.run(async () => {
      await api('DELETE', '/api/produccion/{id}', { params: { id: r.id } });
      avisos.hecho(
        'Turno borrado',
        () => api('POST', '/api/produccion', { body: antes }),
        () => version++,
      );
      version++;
    });
  }
  const pct = (v: number | null) => (v === null ? '—' : `${numero(v * 100, 1)} %`);
</script>

<h1>Producción y OEE</h1>

{#if registra}
  <form class="formulario turno" onsubmit={apuntar}>
    <h2>Apuntar un turno</h2>
    <div class="rejilla">
      <label class="campo">
        <span><Icono nombre="activos" tamano={16} />Máquina</span>
        <select required bind:value={activo_id}>
          <option value="" disabled>Elige…</option>
          {#await activos then l}{#each l.filter((a) => a.estado !== 'baja') as a (a.id)}<option value={a.id}>
                {a.codigo} · {a.nombre}
              </option>{/each}{/await}
        </select>
      </label>
      <label class="campo">
        <span><Icono nombre="calendar" tamano={16} />Día</span><CampoFecha
          required
          max={fechaLocal()}
          bind:value={dia}
        />
      </label>
      <label class="campo">
        <span><Icono nombre="clock" tamano={16} />Turno</span>
        <select bind:value={turno}>
          <option value="mañana">Mañana</option>
          <option value="tarde">Tarde</option>
          <option value="noche">Noche</option>
        </select>
      </label>
      <label class="campo">
        <span><Icono nombre="timer" tamano={16} />Tiempo planificado (min)</span><input
          placeholder="Obligatorio"
          type="number"
          min="1"
          max="1440"
          required
          bind:value={planificados}
        />
      </label>
      <label class="campo">
        <span><Icono nombre="circle-pause" tamano={16} />Paradas (min)</span>
        <input placeholder="Añadir" type="number" min="0" max={planificados ?? 1440} bind:value={paradas} /><small
          class="muted"
        >
          Averías, ajustes, sin material…
        </small>
      </label>
      <label class="campo">
        <span><Icono nombre="package" tamano={16} />Piezas hechas</span><input
          placeholder="Obligatorio"
          type="number"
          max="10000000"
          min="0"
          required
          bind:value={piezas}
        />
      </label>
      <label class="campo">
        <span><Icono nombre="badge-check" tamano={16} />Piezas buenas</span><input
          placeholder="Añadir"
          type="number"
          min="0"
          max={piezas ?? undefined}
          bind:value={buenas}
        /><small class="muted">Vacío: todas.</small>
      </label>
    </div>
    <p class="muted nota">Si ya estaba apuntado ese turno de esa máquina, se corrige.</p>
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <div><button class="btn primario" disabled={form.ocupado}>Apuntar</button></div>
  </form>
{/if}

<div class="fila periodo">
  <label class="campo"><span>Desde</span><CampoFecha bind:value={desde} max={hasta} /></label>
  <label class="campo"><span>Hasta</span><CampoFecha bind:value={hasta} min={desde} /></label>
</div>

{#if ve}
  <Cargando promesa={oee}>
    {#snippet children(o)}
      {#if o}
        <div class="cifras">
          <div><span class="grande">{pct(o.planta.oee)}</span> OEE de la planta</div>
          <div><span class="grande">{pct(o.planta.disponibilidad)}</span> disponibilidad</div>
          <div><span class="grande">{pct(o.planta.rendimiento)}</span> rendimiento</div>
          <div><span class="grande">{pct(o.planta.calidad)}</span> calidad</div>
        </div>
        <div class="tabla-ancha">
          <table>
            <thead>
              <tr>
                <th>Máquina</th><th class="num">Turnos</th><th class="num">Paradas</th><th class="num">Piezas</th><th
                  class="num"
                >
                  Disponibilidad
                </th><th class="num">Rendimiento</th><th class="num">Calidad</th><th class="num">OEE</th>
              </tr>
            </thead>
            <tbody>
              {#each o.maquinas as m (m.activo_id)}
                <tr>
                  <td>
                    <a href={resolve('/activos/[id]', { id: String(m.activo_id) })}>{m.codigo}</a> · {m.nombre}
                    {#if m.ciclo_ideal_s === null}<div class="muted pequeno">
                        Falta el tiempo de ciclo ideal en su ficha
                      </div>{/if}
                  </td>
                  <td class="num">{m.registros}</td>
                  <td class="num">{numero(m.minutos_parada / 60, 1)} h</td>
                  <td class="num">{numero(m.piezas, 0)}</td>
                  <td class="num">{pct(m.disponibilidad)}</td>
                  <td class="num" class:rojo={(m.rendimiento ?? 0) > 1}>{pct(m.rendimiento)}</td>
                  <td class="num">{pct(m.calidad)}</td>
                  <td class="num"><strong>{pct(m.oee)}</strong></td>
                </tr>
              {:else}
                <tr><td colspan="8" class="muted">No hay producción apuntada en estas fechas.</td></tr>
              {/each}
            </tbody>
          </table>
        </div>
        <p class="muted nota">
          OEE según la ISO 22400-2:2014. Disponibilidad: tiempo produciendo entre tiempo planificado. Rendimiento:
          piezas × ciclo ideal entre tiempo produciendo (si pasa del 100 %, el ciclo ideal está mal puesto). Calidad:
          piezas buenas entre piezas hechas.
        </p>
      {/if}
    {/snippet}
  </Cargando>
{/if}

<h2>Turnos apuntados</h2>
<Cargando promesa={registros}>
  {#snippet children(lista)}
    <div class="tabla-ancha">
      <table>
        <thead>
          <tr>
            <th>Día</th><th>Turno</th><th>Máquina</th><th class="num">Planificado</th><th class="num">Paradas</th><th
              class="num"
            >
              Piezas
            </th><th class="num">Buenas</th><th>Quién</th><th></th>
          </tr>
        </thead>
        <tbody>
          {#each lista as r (r.id)}
            <tr>
              <td>{fecha(r.fecha)}</td>
              <td>{r.turno}</td>
              <td>{r.activo_codigo}</td>
              <td class="num">{numero(r.minutos_planificados, 0)} min</td>
              <td class="num">{numero(r.minutos_parada, 0)} min</td>
              <td class="num">{numero(r.piezas, 0)}</td>
              <td class="num">{numero(r.piezas_buenas, 0)}</td>
              <td><span {...conFicha(r.usuario_id, r.usuario)}>{r.usuario ?? '—'}</span></td>
              <td>
                {#if registra && (planifica || r.usuario_id === yo)}
                  <button class="btn sutil" type="button" onclick={() => borrar(r)}>Borrar</button>
                {/if}
              </td>
            </tr>
          {:else}
            <tr><td colspan="9" class="muted">Nada apuntado en estas fechas.</td></tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/snippet}
</Cargando>

<style>
  .turno {
    display: grid;
    gap: 12px;
    margin-bottom: 24px;
  }
  .periodo {
    align-items: end;
    margin-bottom: 12px;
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
</style>
