<script lang="ts">
  import { untrack } from 'svelte';
  import { api } from '#lib/api/client.ts';
  import Tramos from '#lib/features/correctivo/Tramos.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { DIAS, horasSemana, type Tramo, type Turno } from './vista.ts';

  /** Un turno: una semana que se repite siempre o varias que se turnan. */
  let {
    turno = null,
    alGuardar,
    alCancelar,
  }: { turno?: Turno | null; alGuardar: () => void; alCancelar: () => void } = $props();
  const normal = (): Tramo[][] => DIAS.map((_, i) => (i < 5 ? [{ de: '08:00', a: '16:00' }] : []));
  const t = untrack(() => $state.snapshot(turno));
  let nombre = $state(t?.nombre ?? '');
  let semanas = $state(t?.semanas ?? [normal()]);
  let pausa_min = $state<number | null>(t?.pausa_min ?? 0);
  let festivos = $state(t?.festivos ?? true);
  const form = new EstadoForm();

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const body = {
        ...{ nombre: nombre.trim(), semanas: $state.snapshot(semanas), pausa_min: pausa_min ?? 0, festivos },
      };
      if (t) await api('PUT', '/api/turnos/{id}', { params: { id: t.id }, body });
      else await api('POST', '/api/turnos', { body });
      avisos.ok('Guardado');
      alGuardar();
    });
  }
</script>

<form class="formulario" onsubmit={guardar}>
  <label class="campo">Nombre <input required maxlength="80" placeholder="Mañanas" bind:value={nombre} /></label>
  <label class="campo">
    Descanso cada día (minutos) <input type="number" min="0" max="240" step="1" bind:value={pausa_min} />
  </label>
  <label class="opcion">
    <input type="checkbox" bind:checked={festivos} />Libra los festivos y los días en que cierra el taller
  </label>
  {#each semanas as s, i (s)}
    <fieldset>
      <legend>
        {semanas.length > 1 ? `Semana ${i + 1}` : 'Todas las semanas'}
        <span class="muted">{numero(horasSemana(s, pausa_min ?? 0))} h, sin los descansos</span>
      </legend>
      <dl>
        {#each DIAS as d, j (d)}
          <dt>{d}</dt>
          <dd>
            <Tramos nombre="{d}{semanas.length > 1 ? `, semana ${i + 1}` : ''}" vacio="Libra" bind:tramos={s[j]!} />
          </dd>
        {/each}
      </dl>
      <div class="fila">
        <button
          type="button"
          class="btn sutil"
          onclick={() => {
            for (let j = 1; j < 5; j++) s[j] = $state.snapshot(s[0]!);
          }}
        >
          Copiar el lunes hasta el viernes
        </button>
        {#if semanas.length > 1}
          <button type="button" class="btn sutil" onclick={() => semanas.splice(i, 1)}>Quitar la semana {i + 1}</button>
        {/if}
      </div>
    </fieldset>
  {/each}
  {#if semanas.length < 12}
    <div>
      <button type="button" class="btn" onclick={() => semanas.push($state.snapshot(semanas.at(-1)!))}>
        Añadir otra semana distinta
      </button>
    </div>
    <p class="muted">Con varias semanas el turno es rotativo: cambia cada lunes y, al acabar, vuelve a la primera.</p>
  {/if}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>Guardar</button>
    <button class="btn" type="button" onclick={alCancelar}>Cancelar</button>
  </div>
</form>

<style>
  form {
    max-width: 720px;
    margin: 12px 0 24px;
  }
  fieldset {
    border: 0;
    padding: 0;
    margin: 12px 0 0;
    min-width: 0;
  }
  legend {
    font-weight: 600;
  }
  legend .muted {
    font-weight: 400;
    margin-left: 8px;
  }
  dl {
    display: grid;
    grid-template-columns: 90px 1fr;
    gap: 8px 12px;
    align-items: center;
  }
  dd {
    margin: 0;
  }
  .fila {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  .opcion {
    display: inline-flex;
    gap: 6px;
    align-items: center;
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
</style>
