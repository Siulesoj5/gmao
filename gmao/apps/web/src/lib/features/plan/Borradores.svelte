<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { pideMotivo, SIN_SITIO } from './cambio.ts';
  import MotivoCambio from './MotivoCambio.svelte';

  /**
   * Planes en borrador de la semana: preparar uno (vacío o con un reparto propuesto), compararlos con lo que hay y llevar
   * uno al plan. Mientras se está en un borrador, lo que se mueve no cambia nada de verdad.
   */
  type Datos = Respuesta<'/api/plan/borradores'>;
  type Medida = Datos['actual'];
  type Sueltas = { orden_id: number; titulo: string; motivo: keyof typeof SIN_SITIO }[];
  let {
    lunes,
    pasada,
    datos,
    plan,
    elegido,
    elegir,
    alCambiar,
  }: {
    lunes: string;
    pasada: boolean;
    datos: Datos;
    plan: Respuesta<'/api/plan'>;
    /** El borrador en el que se está, o 0 en el plan de verdad. */
    elegido: number;
    elegir: (id: number) => void;
    alCambiar: () => void;
  } = $props();

  const form = new EstadoForm();
  let creando = $state(false);
  let nombre = $state('');
  let modo = $state<'vacio' | 'poner' | 'mover'>('poner');
  let sueltas = $state.raw<Sueltas>([]);
  let cambio = $state<MotivoCambio>();
  const actual = $derived(datos.borradores.find((b) => b.id === elegido));
  const viejas = $derived(actual?.cambios.filter((x) => x.viejo) ?? []);

  const FILAS: [keyof Medida, string, 'mas' | 'menos'][] = [
    ['puestas', 'Órdenes con día y persona', 'mas'],
    ['horas', 'Horas puestas', 'mas'],
    ['sin_poner', 'Órdenes sin poner', 'menos'],
    ['urgentes_sin_poner', 'Urgentes sin poner', 'menos'],
    ['tarde', 'Fuera de plazo', 'menos'],
    ['jornadas_llenas', 'Jornadas con más horas de las que hay', 'menos'],
    ['horas_de_mas', 'Horas de más', 'menos'],
    ['sin_hueco', 'Jornadas sin hueco para urgencias', 'menos'],
  ];
  const filas = $derived(FILAS.filter(([k]) => k !== 'sin_hueco' || datos.reserva > 0));
  /** Si el borrador mejora o empeora lo que hay. */
  const tono = (m: Medida, [k, , mejor]: (typeof FILAS)[number]) => {
    const d = m[k] - datos.actual[k];
    return d === 0 ? '' : d > 0 === (mejor === 'mas') ? 'mejor' : 'peor';
  };

  function crear(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const r = await api('POST', '/api/plan/borradores', {
        body: { dia: lunes, nombre: nombre.trim(), proponer: modo !== 'vacio', mover: modo === 'mover' },
      });
      sueltas = r.sin_sitio;
      creando = false;
      nombre = '';
      if (modo !== 'vacio' && !r.cambios) avisos.ok('No hay nada que mover con lo que se sabe ahora');
      elegir(r.id);
      alCambiar();
    });
  }
  const borrar = (id: number) =>
    void form.run(async () => {
      await api('DELETE', '/api/plan/borradores/{id}', { params: { id } });
      avisos.ok('Borrador borrado');
      elegir(0);
      alCambiar();
    });
  const dejar = (orden: number) =>
    void form.run(async () => {
      await api('DELETE', '/api/plan/borradores/{id}/ordenes/{orden}', { params: { id: elegido, orden } });
      alCambiar();
    });
  function publicar() {
    if (!actual) return;
    const { id, cambios } = actual;
    void form.run(async () => {
      const de = new Map(plan.ordenes.map((o) => [o.id, o.fecha_programada]));
      const dicho = await cambio?.preguntar({
        titulo: `¿Llevas «${actual?.nombre}» al plan?`,
        avisos: [
          `Se ${cambios.length === 1 ? 'mueve 1 orden' : `mueven ${cambios.length} órdenes`} y se avisa a quien le toca.`,
        ],
        // Si la semana está acordada, el servidor pide el motivo.
        obligatorio: cambios.some((x) => pideMotivo(plan.acordadas, de.get(x.orden_id) ?? null, x.fecha_programada)),
      });
      if (!dicho) return;
      const r = await api('POST', '/api/plan/borradores/{id}/publicar', { params: { id }, body: dicho });
      avisos.ok(r.ordenes === 1 ? 'Llevada al plan 1 orden' : `Llevadas al plan ${r.ordenes} órdenes`);
      sueltas = [];
      elegir(0);
      alCambiar();
    });
  }
</script>

<MotivoCambio bind:this={cambio} />
<section aria-label="Borradores del plan" class:en-borrador={elegido}>
  <div class="linea">
    {#if datos.borradores.length}
      <select
        aria-label="Qué plan se ve"
        value={elegido}
        onchange={(e) => {
          sueltas = [];
          elegir(Number(e.currentTarget.value));
        }}
      >
        <option value={0}>El plan de verdad</option>
        {#each datos.borradores as b (b.id)}<option value={b.id}>Borrador: {b.nombre}</option>{/each}
      </select>
    {/if}
    {#if actual}
      <span>
        <b>Esto es un borrador.</b>
        Lo que muevas no cambia nada hasta que lo lleves al plan.
        {actual.cambios.length === 1 ? '1 orden movida.' : `${actual.cambios.length} órdenes movidas.`}
      </span>
      <button
        class="btn primario peq"
        type="button"
        disabled={form.ocupado || !actual.cambios.length || viejas.length > 0}
        onclick={publicar}
      >
        Llevarlo al plan
      </button>
      <button class="btn sutil peq" type="button" disabled={form.ocupado} onclick={() => borrar(actual.id)}>
        Borrar el borrador
      </button>
    {:else if !pasada && !creando}
      <button class="btn peq" type="button" onclick={() => (creando = true)}>
        <Icono nombre="plus" tamano={14} />Preparar un borrador
      </button>
    {/if}
  </div>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  {#if creando}
    <form onsubmit={crear}>
      <label class="campo">
        <span>Nombre</span>
        <input required maxlength="60" placeholder="Con la prensa parada el martes" bind:value={nombre} />
      </label>
      <fieldset>
        <legend>Cómo empieza</legend>
        <label><input type="radio" value="poner" bind:group={modo} />Con sitio para lo que no lo tiene</label>
        <label>
          <input type="radio" value="mover" bind:group={modo} />Haciendo sitio a lo urgente, aunque se mueva lo demás
        </label>
        <label><input type="radio" value="vacio" bind:group={modo} />Igual que está ahora</label>
      </fieldset>
      <small class="muted">
        El reparto mira las horas de cada persona, su especialidad y si puede trabajar en la máquina. Es una propuesta:
        revísala antes de llevarla al plan.
      </small>
      <div class="linea">
        <button class="btn primario" disabled={form.ocupado}>Preparar</button>
        <button class="btn sutil" type="button" onclick={() => (creando = false)}>Cancelar</button>
      </div>
    </form>
  {/if}
  {#if viejas.length}
    <div class="error" role="alert">
      Estas órdenes han cambiado después de moverlas aquí. Vuelve a ponerlas o déjalas como están:
      <ul>
        {#each viejas as x (x.orden_id)}
          <li>
            <a href={resolve('/ordenes/[id]', { id: String(x.orden_id) })}>{x.orden_id} · {x.titulo}</a>
            <button class="btn sutil peq" type="button" disabled={form.ocupado} onclick={() => dejar(x.orden_id)}>
              Dejarla como está
            </button>
          </li>
        {/each}
      </ul>
    </div>
  {/if}
  {#if sueltas.length}
    <details open>
      <summary>{sueltas.length === 1 ? 'Una orden se queda' : `${sueltas.length} órdenes se quedan`} sin sitio</summary>
      <ul>
        {#each sueltas as x (x.orden_id)}
          <li>
            <a href={resolve('/ordenes/[id]', { id: String(x.orden_id) })}>{x.orden_id} · {x.titulo}</a>
            <span class="muted">{SIN_SITIO[x.motivo]}</span>
          </li>
        {/each}
      </ul>
    </details>
  {/if}
  {#if datos.borradores.length}
    <details>
      <summary>Comparar</summary>
      <div class="tabla-ancha">
        <table>
          <thead>
            <tr>
              <th>Semana del {fecha(lunes)}</th>
              <th>Ahora</th>
              {#each datos.borradores as b (b.id)}<th title="De {b.creado_por ?? 'alguien'}">{b.nombre}</th>{/each}
            </tr>
          </thead>
          <tbody>
            {#each filas as f (f[0])}
              <tr>
                <th>{f[1]}</th>
                <td>{numero(datos.actual[f[0]])}</td>
                {#each datos.borradores as b (b.id)}
                  {@const t = tono(b.medida, f)}
                  <td class={t}>
                    {numero(b.medida[f[0]])}
                    {#if t}<small>{t}</small>{/if}
                  </td>
                {/each}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </details>
  {/if}
</section>

<style>
  section {
    margin: 0 0 14px;
  }
  .en-borrador {
    border: 2px dashed var(--warn);
    border-radius: 9px;
    padding: 10px 12px;
  }
  .linea {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 14px;
  }
  form {
    display: grid;
    gap: 12px;
    max-width: 560px;
    margin: 10px 0;
  }
  fieldset {
    display: grid;
    gap: 6px;
    border: 0;
    padding: 0;
    margin: 0;
  }
  fieldset label {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  legend {
    font-weight: 600;
    margin-bottom: 4px;
  }
  details {
    margin-top: 8px;
  }
  summary {
    cursor: pointer;
  }
  ul {
    margin: 6px 0;
    padding-left: 18px;
  }
  tbody th {
    text-align: left;
    font-weight: 450;
  }
  .mejor small {
    color: var(--ok);
  }
  .peor small {
    color: var(--danger);
  }
</style>
