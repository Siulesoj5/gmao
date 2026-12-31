<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import Apuntar from '#lib/features/turnos/Apuntar.svelte';
  import Traer from '#lib/features/turnos/Traer.svelte';
  import Descansos from '#lib/features/turnos/Descansos.svelte';
  import Llamada from '#lib/features/turnos/Llamada.svelte';
  import Llamadas from '#lib/features/turnos/Llamadas.svelte';
  import FormTurno from '#lib/features/turnos/FormTurno.svelte';
  import { entre, GUARDIAS, horasDe, horasSemana, resumen, type Todo, type Turno } from '#lib/features/turnos/vista.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fecha, fechaLocal, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Los turnos que hay, quién tiene cada uno, los cambios de un día y las guardias. */
  let datos = $state.raw<Todo | null>(null);
  let descansos = $state.raw<Respuesta<'/api/turnos/descansos'> | null>(null);
  let abierto = $state.raw<
    | { que: 'nuevo' | 'traer' }
    | { que: 'editar'; turno: Turno }
    | { que: 'llamada'; guardia: number }
    | { que: 'turno' | 'cambio' | 'guardia'; persona?: number }
    | null
  >(null);
  const hoy = fechaLocal();
  const leer = async () => {
    [datos, descansos] = await Promise.all([api('GET', '/api/turnos'), api('GET', '/api/turnos/descansos')]);
  };
  const carga = leer();
  const cerrar = () => (abierto = null);
  const guardado = () => {
    cerrar();
    void leer();
  };
  async function quitar(que: () => Promise<unknown>) {
    try {
      await que();
      avisos.ok('Quitado');
      await leer();
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }
</script>

<h1>Turnos y guardias</h1>
<p>
  Con los turnos, el <a href={resolve('/plan')}>plan semanal</a> sabe cuántas horas tiene cada uno cada día. Quien no tiene
  turno cuenta con sus horas a la semana, de lunes a viernes.
</p>
<Cargando promesa={carga}>
  {#if datos}
    {@const d = datos}
    <h2>Turnos</h2>
    {#if abierto?.que === 'nuevo' || abierto?.que === 'editar'}
      <FormTurno turno={abierto.que === 'editar' ? abierto.turno : null} alGuardar={guardado} alCancelar={cerrar} />
    {:else}
      <ul>
        {#each d.turnos as t (t.id)}
          <li>
            <div>
              <strong>{t.nombre}</strong>
              {#each t.semanas as s, i (s)}
                <div class="muted">
                  {t.semanas.length > 1 ? `Semana ${i + 1}. ` : ''}{resumen(s) || 'Libra'} ({numero(
                    horasSemana(s, t.pausa_min),
                  )} h{t.pausa_min ? `, sin ${t.pausa_min} min de descanso al día` : ''})
                </div>
              {/each}
            </div>
            <span class="fila">
              <button
                class="btn"
                type="button"
                aria-label="Cambiar el turno {t.nombre}"
                onclick={() => (abierto = { que: 'editar', turno: t })}
              >
                Cambiar
              </button>
              <button
                class="btn sutil"
                type="button"
                aria-label="Quitar el turno {t.nombre}"
                onclick={() => void quitar(() => api('DELETE', '/api/turnos/{id}', { params: { id: t.id } }))}
              >
                Quitar
              </button>
            </span>
          </li>
        {:else}<li class="muted">No hay ninguno.</li>{/each}
      </ul>
      <button class="btn" type="button" onclick={() => (abierto = { que: 'nuevo' })}>Añadir un turno</button>
    {/if}

    <h2>Quién tiene cada uno</h2>
    {#if abierto?.que === 'turno'}
      <Apuntar que="turno" datos={d} persona={abierto.persona} alGuardar={guardado} alCancelar={cerrar} />
    {/if}
    <div class="tabla-ancha">
      <table>
        <thead><tr><th>Persona</th><th>Turno</th><th></th></tr></thead>
        <tbody>
          {#each d.personas as p (p.id)}
            {@const t = d.turnos.find((x) => x.id === p.turno_id)}
            <tr>
              <td>{p.nombre}</td>
              <td>
                {#if t}
                  {t.nombre}{t.semanas.length > 1 && p.semana_ahora !== null && p.desde! <= hoy
                    ? `, esta semana la ${p.semana_ahora + 1}`
                    : ''}{p.desde! > hoy ? ` desde el ${fecha(p.desde)}` : ''}
                {:else}<span class="muted">Sin turno, {numero(p.horas_semana)} h a la semana</span>{/if}
              </td>
              <td>
                <button
                  class="btn sutil"
                  type="button"
                  aria-label="Cambiar el turno de {p.nombre}"
                  onclick={() => (abierto = { que: 'turno', persona: p.id })}
                >
                  Cambiar
                </button>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>

    <h2>Cambios de un día</h2>
    {#if abierto?.que === 'cambio'}
      <Apuntar que="cambio" datos={d} alGuardar={guardado} alCancelar={cerrar} />
    {:else if abierto?.que === 'traer'}
      <Traer alGuardar={guardado} alCancelar={cerrar} />
    {:else}
      <ul>
        {#each d.cambios as x (x.id)}
          <li>
            <span>
              <strong>{x.persona}</strong>, el {fecha(x.dia)}: {horasDe(x.tramos)}
              {#if x.nota}<span class="muted">· {x.nota}</span>{/if}
            </span>
            <button
              class="btn sutil"
              type="button"
              aria-label="Quitar el cambio de {x.persona} del {fecha(x.dia)}"
              onclick={() => void quitar(() => api('DELETE', '/api/turnos/cambios/{id}', { params: { id: x.id } }))}
            >
              Quitar
            </button>
          </li>
        {:else}<li class="muted">Ninguno desde hoy.</li>{/each}
      </ul>
      <div class="fila">
        <button class="btn" type="button" onclick={() => (abierto = { que: 'cambio' })}>
          Cambiar las horas de un día
        </button>
        <button class="btn" type="button" onclick={() => (abierto = { que: 'traer' })}>Traerlas de una hoja</button>
      </div>
    {/if}

    <h2>Guardias</h2>
    {#if abierto?.que === 'guardia'}
      <Apuntar que="guardia" datos={d} alGuardar={guardado} alCancelar={cerrar} />
    {:else}
      <ul>
        {#each d.guardias as g (g.id)}
          <li>
            <span>
              <strong>{g.persona}</strong>, {entre(g.desde, g.hasta)}
              <span class="muted">· {GUARDIAS[g.tipo]}</span>
              {#if g.desde <= hoy}<span class="chapa bien">Ahora</span>{/if}
            </span>
            {#if abierto?.que === 'llamada' && abierto.guardia === g.id}
              <Llamada guardia={g} alGuardar={guardado} alCancelar={cerrar} />
            {:else}
              <span class="fila">
                {#if g.desde <= hoy}
                  <button
                    class="btn"
                    type="button"
                    aria-label="Apuntar que han llamado a {g.persona}"
                    onclick={() => (abierto = { que: 'llamada', guardia: g.id })}
                  >
                    Le han llamado
                  </button>
                {/if}
                <button
                  class="btn sutil"
                  type="button"
                  aria-label="Quitar la guardia de {g.persona}"
                  onclick={() =>
                    void quitar(() => api('DELETE', '/api/turnos/guardias/{id}', { params: { id: g.id } }))}
                >
                  Quitar
                </button>
              </span>
            {/if}
          </li>
        {:else}<li class="muted">Ninguna desde hoy.</li>{/each}
      </ul>
      <button class="btn" type="button" onclick={() => (abierto = { que: 'guardia' })}>Poner una guardia</button>
    {/if}
    {#if descansos?.llamadas.length}
      <h3>Llamadas de los últimos 60 días</h3>
      <Llamadas lista={descansos.llamadas} conNombre alCambiar={() => void leer()} />
    {/if}

    {#if descansos}
      <h2>Descansos y horas</h2>
      <Descansos datos={descansos} alCambiar={() => void leer()} />
    {/if}
  {/if}
</Cargando>

<style>
  h2 {
    margin-top: 32px;
  }
  ul {
    list-style: none;
    padding: 0;
    max-width: 820px;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 8px 16px;
    padding: 10px 0;
    border-bottom: 1px solid var(--border);
  }
  .fila {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
</style>
