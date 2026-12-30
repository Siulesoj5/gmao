<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import Tramos from '#lib/features/correctivo/Tramos.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Cuándo está abierto el taller. Lo usan los plazos que no cuentan las noches ni los días cerrados. */
  type Horario = Respuesta<'/api/calendario'>;
  const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  let horario = $state.raw<Horario | null>(null);
  let zona = $state<Horario['zona']>('Europe/Madrid');
  let semana = $state<Horario['semana']>([]);
  let dias = $state<Horario['dias']>([]);
  let motivo = $state('');
  let error = $state('');
  const form = new EstadoForm();

  async function leer() {
    try {
      const h = await api('GET', '/api/calendario');
      zona = h.zona;
      semana = h.semana;
      dias = h.dias;
      motivo = '';
      horario = h;
    } catch (e) {
      error = mensajeDeError(e);
    }
  }
  void leer();

  const copiarLunes = () => {
    for (let i = 1; i < 5; i++) semana[i] = $state.snapshot(semana[0]!);
  };

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('PUT', '/api/calendario', {
        body: {
          ...{ version: horario!.version, zona, motivo: motivo.trim() },
          ...{ semana: $state.snapshot(semana), dias: $state.snapshot(dias) },
        },
      });
      avisos.ok('Guardado. Vale para las averías que se avisen desde ahora');
      await leer();
    });
  }
</script>

<p><a href={resolve('/correctivo/plazos')}>← Plazos para atender las averías</a></p>
<h1>Horario del taller</h1>
{#if error}<p class="error" role="alert">{error}</p>{/if}
{#if horario}
  <p>Los plazos que solo cuentan el horario del taller se paran cuando está cerrado.</p>
  {#if !horario.version}<p>Todavía no hay ningún horario puesto.</p>{/if}
  {#if horario.heredado_de}<p class="muted">Ahora vale el de {horario.heredado_de}.</p>{/if}
  <form onsubmit={guardar}>
    <fieldset disabled={!horario.puede_cambiar}>
      <legend>Una semana normal</legend>
      <p class="muted">Un turno de noche se pone de 22:00 a 06:00, en el día en que empieza.</p>
      <dl>
        {#each DIAS as d, i (d)}
          <dt>{d}</dt>
          <dd><Tramos nombre={d} bind:tramos={semana[i]!} /></dd>
        {/each}
      </dl>
      {#if horario.puede_cambiar}
        <p><button type="button" class="btn" onclick={copiarLunes}>Copiar el lunes hasta el viernes</button></p>
      {/if}
      <label class="campo">
        Hora de
        <select bind:value={zona}>
          <option value="Europe/Madrid">Península y Baleares</option>
          <option value="Atlantic/Canary">Canarias</option>
        </select>
      </label>
    </fieldset>
    <fieldset disabled={!horario.puede_cambiar}>
      <legend>Festivos, vacaciones y días con otro horario</legend>
      {#each dias as d, i (d)}
        <div class="especial">
          <label>Nombre <input required maxlength="80" bind:value={d.nombre} /></label>
          <label>Desde <CampoFecha required bind:value={d.desde} /></label>
          <label>Hasta <CampoFecha min={d.desde} bind:value={d.hasta} /></label>
          <Tramos nombre={d.nombre || 'este día'} bind:tramos={d.tramos} />
          <button type="button" class="btn" onclick={() => dias.splice(i, 1)}>Quitar {d.nombre || 'este día'}</button>
        </div>
      {:else}<p class="muted">
          Ninguno. El programa no trae los festivos puestos: cada localidad tiene los suyos.
        </p>{/each}
      <p>
        <button type="button" class="btn" onclick={() => dias.push({ nombre: '', desde: '', hasta: '', tramos: [] })}>
          Añadir un festivo o unos días
        </button>
      </p>
    </fieldset>
    {#if horario.puede_cambiar}
      <label class="campo">Por qué se cambia <input required maxlength="300" bind:value={motivo} /></label>
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      <p><button class="btn primario" disabled={form.ocupado}>Guardar</button></p>
    {:else}
      <p class="muted">Solo lo cambia quien administra la organización.</p>
    {/if}
  </form>
  {#if horario.cambiado}
    <p class="muted">
      Último cambio: {fechaHora(horario.cambiado)}{horario.cambiado_por ? ` · ${horario.cambiado_por}` : ''}. «{horario.motivo}»
    </p>
  {/if}
{/if}

<style>
  fieldset {
    border: 0;
    padding: 0;
    margin: 24px 0;
    min-width: 0;
  }
  legend {
    font-weight: 600;
    font-size: 17px;
  }
  dl {
    display: grid;
    grid-template-columns: 90px 1fr;
    gap: 10px 12px;
    align-items: center;
  }
  dd {
    margin: 0;
  }
  @media (max-width: 600px) {
    dl {
      grid-template-columns: 1fr;
      gap: 4px;
    }
    dd {
      margin-bottom: 12px;
    }
  }
  .campo {
    display: grid;
    gap: 4px;
    max-width: 560px;
  }
  .especial {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 16px;
    align-items: end;
    padding: 12px 0;
    border-bottom: 1px solid var(--border);
  }
  .especial label {
    display: grid;
    gap: 4px;
  }
</style>
