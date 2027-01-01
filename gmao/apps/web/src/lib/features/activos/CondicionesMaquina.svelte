<script lang="ts">
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Cuánto trabaja la máquina, en qué sitio está y qué energías hay que dejar a cero antes de tocarla. */
  let { activo, puedeEditar }: { activo: number; puedeEditar: boolean } = $props();
  type Datos = Respuesta<'/api/activos/{id}/condiciones'>;
  const REGIMENES: Record<Datos['regimen'], string> = {
    '': 'Sin decir',
    continuo: 'Sin parar, día y noche',
    turnos: 'A turnos',
    jornada: 'Una jornada al día',
    ratos: 'A ratos',
    reserva: 'De reserva, por si falla otra',
  };
  const AMBIENTES: Record<Datos['ambiente'][number], string> = {
    polvo: 'Polvo o virutas',
    humedad: 'Humedad o salpicaduras',
    calor: 'Mucho calor',
    frio: 'Mucho frío',
    corrosivo: 'Ambiente corrosivo',
    vibraciones: 'Vibraciones de otras máquinas',
    intemperie: 'Al aire libre',
    explosivo: 'Puede haber atmósfera explosiva',
  };
  const ENERGIAS: Record<Datos['energias'][number], string> = {
    electrica: 'Eléctrica',
    neumatica: 'Aire comprimido',
    hidraulica: 'Hidráulica',
    mecanica: 'Muelles o masas en movimiento',
    gravedad: 'Cargas en alto',
    termica: 'Calor o frío',
    vapor: 'Vapor u otros gases a presión',
    quimica: 'Productos químicos',
  };
  let vez = $state(0);
  const params = $derived({ id: activo });
  const datos = $derived((void vez, api('GET', '/api/activos/{id}/condiciones', { params })));
  let f = $state<Omit<Datos, 'cambiado' | 'cambiado_por'> | null>(null);
  const form = new EstadoForm();
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('PUT', '/api/activos/{id}/condiciones', { params, body: f! });
      avisos.ok('Guardado');
      f = null;
      vez++;
    });
  }
  const editar = ({ cambiado, cambiado_por, ...d }: Datos) => {
    void [cambiado, cambiado_por];
    f = structuredClone(d);
  };
  const ritmo = (d: Datos) =>
    [
      d.regimen && REGIMENES[d.regimen],
      d.horas_dia !== null && `${numero(d.horas_dia)} h al día`,
      d.dias_semana !== null && `${d.dias_semana} días a la semana`,
    ]
      .filter(Boolean)
      .join(', ');
</script>

<section>
  <h2>Cómo trabaja <span class="muted">· cuánto, en qué sitio y con qué energías</span></h2>
  {#if f}
    <form class="formulario" onsubmit={guardar}>
      <label class="campo">
        <span><Icono nombre="repeat" tamano={16} />Cuánto trabaja</span>
        <select bind:value={f.regimen}>
          {#each Object.entries(REGIMENES) as [k, v] (k)}<option value={k}>{v}</option>{/each}
        </select>
      </label>
      <label class="campo">
        <span><Icono nombre="clock" tamano={16} />Horas al día</span>
        <input type="number" min="0" max="24" step="0.5" bind:value={f.horas_dia} />
      </label>
      <label class="campo">
        <span><Icono nombre="calendar" tamano={16} />Días a la semana</span>
        <input type="number" min="0" max="7" bind:value={f.dias_semana} />
      </label>
      <fieldset>
        <legend>En qué sitio está</legend>
        {#each Object.entries(AMBIENTES) as [k, v] (k)}
          <label><input type="checkbox" value={k} bind:group={f.ambiente} /> {v}</label>
        {/each}
      </fieldset>
      <fieldset>
        <legend>Qué energías tiene</legend>
        {#each Object.entries(ENERGIAS) as [k, v] (k)}
          <label><input type="checkbox" value={k} bind:group={f.energias} /> {v}</label>
        {/each}
      </fieldset>
      <label class="campo">
        <span><Icono nombre="map-pin" tamano={16} />Cómo se llega</span>
        <input maxlength="300" placeholder="Hace falta plataforma, está en un foso…" bind:value={f.acceso} />
      </label>
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      <div class="fila">
        <button class="btn primario" disabled={form.ocupado}>Guardar</button>
        <button class="btn sutil" type="button" onclick={() => (f = null)}>Cancelar</button>
      </div>
    </form>
  {:else}
    <Cargando promesa={datos}>
      {#snippet children(d)}
        {#if d.cambiado}
          <dl class="datos">
            {#if ritmo(d)}<dt>Cuánto trabaja</dt>
              <dd>{ritmo(d)}</dd>{/if}
            {#if d.ambiente.length}<dt>En qué sitio está</dt>
              <dd>{d.ambiente.map((x) => AMBIENTES[x]).join(', ')}</dd>{/if}
            {#if d.energias.length}<dt>Qué energías tiene</dt>
              <dd>{d.energias.map((x) => ENERGIAS[x]).join(', ')}</dd>{/if}
            {#if d.acceso}<dt>Cómo se llega</dt>
              <dd>{d.acceso}</dd>{/if}
          </dl>
        {:else}<p class="muted">Sin apuntar.</p>{/if}
        {#if puedeEditar}
          <p>
            <button class="btn" type="button" onclick={() => editar(d)}>
              {d.cambiado ? 'Cambiar cómo trabaja' : 'Apuntar cómo trabaja'}
            </button>
          </p>
        {/if}
      {/snippet}
    </Cargando>
  {/if}
</section>

<style>
  section {
    margin-top: 32px;
    max-width: 760px;
  }
  fieldset {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    gap: 6px 12px;
    border: 0;
    padding: 0;
    margin: 8px 0;
  }
  legend {
    font-size: 13px;
    color: var(--muted);
    margin-bottom: 6px;
  }
</style>
