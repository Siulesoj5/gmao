<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import QuienViene from './QuienViene.svelte';
  import { AVISOS_VISITA, ESTADOS_VISITA, type Visita } from './vista.ts';

  /** Cuándo viene el proveedor, quién le recibe, los cambios de día y si al final vino. */
  let {
    orden,
    visitas,
    puede,
    nuevas,
    alCambiar,
  }: { orden: number; visitas: Visita[]; puede: boolean; nuevas: boolean; alCambiar: () => void } = $props();
  const personas = $derived(puede ? api('GET', '/api/asignables').catch(() => []) : Promise.resolve([]));
  const hoy = fechaLocal();
  const viva = (x: Visita) => x.estado === 'propuesta' || x.estado === 'confirmada';
  const cuando = (s: string) => `${fecha(s.slice(0, 10))} a las ${s.slice(11)}`;

  let abierto = $state<'nueva' | 'cambiar' | 'anular' | null>(null);
  let gente = $state<number | null>(null);
  let cual = $state<Visita | null>(null);
  let dia = $state(hoy);
  let hora = $state('09:00');
  let horas = $state<number | null>(2);
  let responsable = $state(0);
  let nota = $state('');
  let confirmada = $state(false);
  let de = $state<'proveedor' | 'nosotros'>('proveedor');
  let motivo = $state('');
  const form = new EstadoForm();
  const mueve = $derived(abierto === 'cambiar' && !!cual && (cual.dia !== dia || cual.hora !== hora));

  function abrir(que: typeof abierto, x: Visita | null) {
    [abierto, cual, motivo, form.error] = [que, x, '', ''];
    [dia, hora, horas] = [x?.dia ?? hoy, x?.hora ?? '09:00', x?.horas ?? 2];
    [responsable, nota, confirmada] = [x?.responsable_id ?? 0, x?.nota ?? '', false];
  }
  const paso = (x: Visita, a: 'confirmada' | 'hecha' | 'no_vino' | 'anulada', por = '') =>
    form.run(async () => {
      await api('POST', '/api/ordenes/{id}/visitas/{visita}/paso', {
        params: { id: orden, visita: x.id },
        body: { a, motivo: por },
      });
      avisos.ok('Guardado');
      alCambiar();
    });
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    if (abierto === 'anular' && cual) return void paso(cual, 'anulada', motivo.trim());
    void form.run(async () => {
      const body = {
        ...{ dia, hora, horas: horas ?? 0, responsable_id: responsable || null, nota: nota.trim(), confirmada },
      };
      if (cual)
        await api('PUT', '/api/ordenes/{id}/visitas/{visita}', {
          params: { id: orden, visita: cual.id },
          body: { ...body, ...(mueve ? { de, motivo: motivo.trim() } : {}) },
        });
      else await api('POST', '/api/ordenes/{id}/visitas', { params: { id: orden }, body });
      avisos.ok('Guardado');
      alCambiar();
    });
  }
</script>

<section>
  <h2>Visitas del proveedor</h2>
  {#each visitas as x (x.id)}
    <div class="una">
      <p>
        <span class="chapa {ESTADOS_VISITA[x.estado].tono}">{ESTADOS_VISITA[x.estado].nombre}</span>
        <strong>{x.proveedor}</strong>, el {fecha(x.dia)} a las {x.hora}, {numero(x.horas, 2)} h
        {#if x.responsable}<span class="muted">· Le recibe {x.responsable}</span>{/if}
      </p>
      {#each x.avisos as a (a)}<p><span class="chapa alerta">{AVISOS_VISITA[a]}</span></p>{/each}
      {#if x.nota}<p>{x.nota}</p>{/if}
      {#if x.motivo}<p class="muted">{x.motivo}</p>{/if}
      {#if x.cambios.length}
        <ul class="muted">
          {#each x.cambios as k, i (i)}
            <li>
              Del {cuando(k.antes)} al {cuando(k.despues)}. Lo {k.de === 'proveedor'
                ? 'cambió el proveedor'
                : 'cambiamos nosotros'}: {k.motivo}
            </li>
          {/each}
        </ul>
      {/if}
      {#if x.personas.length}<p>Vienen: {x.personas.map((q) => q.nombre).join(', ')}</p>{/if}
      {#if gente === x.id}
        <QuienViene {orden} visita={x} alGuardar={alCambiar} alCancelar={() => (gente = null)} />
      {/if}
      {#if puede && viva(x) && !abierto && !gente}
        <div class="fila">
          {#if x.dia <= hoy}
            <button class="btn" type="button" disabled={form.ocupado} onclick={() => paso(x, 'hecha')}>
              Ha venido
            </button>
            <button class="btn" type="button" disabled={form.ocupado} onclick={() => paso(x, 'no_vino')}>
              No ha venido
            </button>
          {/if}
          {#if x.estado === 'propuesta'}
            <button class="btn" type="button" disabled={form.ocupado} onclick={() => paso(x, 'confirmada')}>
              La confirma
            </button>
          {/if}
          {#if nuevas}
            <button class="btn" type="button" onclick={() => abrir('cambiar', x)}>Cambiar la visita</button>
            <button class="btn" type="button" onclick={() => (gente = x.id)}>Quién viene</button>
          {/if}
          <button class="btn sutil" type="button" onclick={() => abrir('anular', x)}>Anular</button>
        </div>
      {/if}
    </div>
  {/each}
  {#if form.error && !abierto}<p class="error" role="alert">{form.error}</p>{/if}
  {#if puede && nuevas && !abierto}
    <button class="btn" type="button" onclick={() => abrir('nueva', null)}>Apuntar cuándo viene</button>
  {/if}
  {#if abierto}
    <form class="formulario" onsubmit={guardar}>
      {#if abierto === 'anular'}
        <label>Por qué se anula <input required maxlength="300" bind:value={motivo} /></label>
      {:else}
        <div class="fila">
          <label>Día <CampoFecha required min={hoy} bind:value={dia} /></label>
          <label>Hora <input type="time" required bind:value={hora} /></label>
          <label>
            Horas que estará <input type="number" required min="0.25" max="1000" step="0.25" bind:value={horas} />
          </label>
        </div>
        {#if mueve}
          <label>
            Quién lo cambia
            <select bind:value={de}>
              <option value="proveedor">El proveedor</option>
              <option value="nosotros">Nosotros</option>
            </select>
          </label>
          <label>Por qué se cambia <input required maxlength="300" bind:value={motivo} /></label>
        {/if}
        <label>
          Quién le recibe
          <select bind:value={responsable}>
            <option value={0}>Sin decidir</option>
            {#await personas then lista}
              {#each lista as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
            {/await}
          </select>
        </label>
        <label>
          Qué hace falta tener listo
          <input maxlength="500" placeholder="La máquina parada y el puente grúa libre" bind:value={nota} />
        </label>
        {#if mueve || cual?.estado !== 'confirmada'}
          <label class="marca">
            <input type="checkbox" bind:checked={confirmada} /> El proveedor ya lo ha confirmado
          </label>
        {/if}
        <p class="muted">Aquí queda apuntado. Al proveedor se lo dices tú.</p>
      {/if}
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      <div class="fila">
        <button class="btn primario" disabled={form.ocupado}>
          {abierto === 'anular' ? 'Anular la visita' : 'Guardar'}
        </button>
        <button class="btn sutil" type="button" onclick={() => abrir(null, null)}>Cancelar</button>
      </div>
    </form>
  {/if}
</section>

<style>
  form {
    display: grid;
    gap: 12px;
    margin-top: 12px;
  }
  .fila {
    flex-wrap: wrap;
  }
  form label {
    display: grid;
    gap: 4px;
  }
  form label.marca {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .una + .una {
    margin-top: 12px;
    padding-top: 12px;
    border-top: 1px solid var(--linea);
  }
  .una + .btn {
    margin-top: 12px;
  }
  ul {
    padding-left: 20px;
  }
</style>
