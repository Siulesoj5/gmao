<script lang="ts">
  import { page } from '$app/state';
  import { api, mensajeDeError } from '#lib/api/client.ts';
  import { type Actividad, horasPor, nombreMes, otroMes } from '#lib/features/actividades/resumen.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { descargarCsv, fecha, fechaLocal, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** En qué se va el tiempo cuando no es una orden. El plan descuenta esas horas. */
  const sesion = leerSesion();
  const planifica = sesion.puede('ordenes.planificar');
  const pedido = page.url.searchParams.get('mes') ?? '';
  let mes = $state(/^\d{4}-(0[1-9]|1[0-2])$/.test(pedido) ? pedido : fechaLocal().slice(0, 7));
  let version = $state(0);
  const datos = $derived.by(() => {
    void version;
    return api('GET', '/api/actividades', { query: { mes } });
  });
  const personas = planifica ? api('GET', '/api/asignables').catch(() => []) : Promise.resolve([]);

  let abierto = $state(false);
  let tipo = $state('');
  let nombre = $state('');
  let dia = $state(fechaLocal());
  let horas = $state<number | null>(null);
  let semanas = $state(1);
  let quienes = $state<number[]>([]);
  const form = new EstadoForm();
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/actividades', {
        body: {
          ...{ tipo, nombre: nombre.trim(), dia, horas: horas ?? 0, semanas },
          personas: planifica ? $state.snapshot(quienes) : [sesion.yo!.id],
        },
      });
      avisos.ok('Apuntado');
      abierto = false;
      nombre = '';
      horas = null;
      semanas = 1;
      quienes = [];
      mes = dia.slice(0, 7);
      version++;
    });
  }

  let quitando = $state(0);
  async function quitar(a: Actividad, cuales: 'esta' | 'siguientes') {
    try {
      await api('DELETE', '/api/actividades/{id}', { params: { id: a.id }, query: { cuales } });
      avisos.ok('Quitado');
      quitando = 0;
      version++;
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }
  const descargar = (l: Actividad[]) =>
    descargarCsv(
      `otras-tareas-${mes}.csv`,
      ['Día', 'Tipo', 'Qué', 'Quién', 'Horas'],
      l.flatMap((a) => a.personas.map((p) => [a.dia, a.tipo_nombre, a.nombre, p.nombre, a.horas])),
    );
</script>

<div class="cabecera">
  <h1>Reuniones y otras tareas</h1>
  {#if !abierto}
    <div class="herramientas">
      <button class="btn primario" type="button" onclick={() => (abierto = true)}>
        <Icono nombre="plus" tamano={15} />Apuntar
      </button>
    </div>
  {/if}
</div>
<p class="muted">Lo que no es de ninguna máquina. El plan no cuenta con esas horas para las órdenes.</p>

{#if abierto}
  {#await datos then d}
    <form class="formulario" onsubmit={guardar}>
      <label class="campo">
        Qué es <input required maxlength="100" placeholder="Reunión de la semana" bind:value={nombre} />
      </label>
      <label class="campo">
        Tipo
        <select required bind:value={tipo}>
          <option value="">Elige…</option>
          {#each d.tipos as t (t.codigo)}<option value={t.codigo}>{t.nombre}</option>{/each}
        </select>
      </label>
      <label class="campo">Día <CampoFecha required bind:value={dia} /></label>
      <label class="campo">
        Horas de cada uno
        <input type="number" required min="0.1" max="24" step="any" bind:value={horas} />
      </label>
      <label class="campo">
        Cuántas semanas seguidas
        <input type="number" required min="1" max="52" step="1" bind:value={semanas} />
      </label>
      {#if planifica}
        <fieldset>
          <legend>Quién</legend>
          {#await personas then ps}
            {#each ps as p (p.id)}
              <label class="opcion"><input type="checkbox" value={p.id} bind:group={quienes} />{p.nombre}</label>
            {/each}
          {/await}
        </fieldset>
      {/if}
      <p class="muted">Los cursos se apuntan en «Competencias y formación», y también se descuentan.</p>
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      <div class="fila">
        <button class="btn primario" disabled={form.ocupado || (planifica && !quienes.length)}>Guardar</button>
        <button class="btn" type="button" onclick={() => (abierto = false)}>Cancelar</button>
      </div>
    </form>
  {/await}
{/if}

<div class="mes">
  <button class="btn" type="button" aria-label="Mes anterior" onclick={() => (mes = otroMes(mes, -1))}>
    <Icono nombre="chevron-left" tamano={15} />
  </button>
  <strong aria-live="polite">{nombreMes(mes)}</strong>
  <button class="btn" type="button" aria-label="Mes siguiente" onclick={() => (mes = otroMes(mes, 1))}>
    <Icono nombre="chevron-right" tamano={15} />
  </button>
</div>

<Cargando promesa={datos}>
  {#snippet children(d)}
    {#if d.actividades.length}
      {@const r = horasPor(d.actividades)}
      <p>
        <strong>{numero(r.total, 1)} horas</strong>:
        {r.tipos.map((t) => `${t.nombre.toLowerCase()}, ${numero(t.horas, 1)}`).join('; ')}.
      </p>
      <ul>
        {#each d.actividades as a (a.id)}
          <li>
            <div>
              <strong>{a.nombre}</strong> <span class="chapa gris sin-punto">{a.tipo_nombre}</span><br />
              <span class="muted">
                {fecha(a.dia)}, {numero(a.horas)} h{d.todas
                  ? `${a.personas.length > 1 ? ' cada uno' : ''}: ${a.personas.map((p) => p.nombre).join(', ')}`
                  : ''}
              </span>
            </div>
            {#if a.suya}
              <div class="botones">
                {#if quitando === a.id}
                  <button class="btn peq" type="button" onclick={() => quitar(a, 'esta')}>Solo este día</button>
                  <button class="btn peq" type="button" onclick={() => quitar(a, 'siguientes')}>
                    Este y los siguientes
                  </button>
                  <button class="btn peq" type="button" onclick={() => (quitando = 0)}>No quitar</button>
                {:else}
                  <button
                    class="btn peq"
                    type="button"
                    aria-label="Quitar {a.nombre} del {fecha(a.dia)}"
                    onclick={() => (a.siguen ? (quitando = a.id) : void quitar(a, 'esta'))}
                  >
                    Quitar
                  </button>
                {/if}
              </div>
            {/if}
          </li>
        {/each}
      </ul>
      {#if d.todas && r.personas.length > 1}
        <h2>Horas de cada persona</h2>
        <div class="tabla-ancha">
          <table>
            <thead><tr><th>Persona</th><th class="num">Horas</th></tr></thead>
            <tbody>
              {#each r.personas as p (p.nombre)}<tr>
                  <td>{p.nombre}</td><td class="num">{numero(p.horas, 1)}</td>
                </tr>{/each}
            </tbody>
          </table>
        </div>
      {/if}
      <div class="fila">
        <button class="btn" type="button" onclick={() => descargar(d.actividades)}>Descargar</button>
      </div>
    {:else}<p class="muted">Nada apuntado este mes.</p>{/if}
  {/snippet}
</Cargando>

<style>
  .mes {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 18px 0 10px;
  }
  .mes strong {
    min-width: 130px;
    text-align: center;
  }
  ul {
    list-style: none;
    padding: 0;
    max-width: 720px;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 8px 12px;
    padding: 12px 0;
    border-bottom: 1px solid var(--border);
  }
  .botones {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  form {
    max-width: 480px;
  }
  .opcion {
    display: flex;
    gap: 6px;
    align-items: center;
  }
  .tabla-ancha {
    max-width: 480px;
    margin-bottom: 14px;
  }
</style>
