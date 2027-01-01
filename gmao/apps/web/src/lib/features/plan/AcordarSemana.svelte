<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, numero } from '#lib/ui/formato.ts';
  import { avisoEnPalabras, FALTA, faltaEnPalabras, riesgoDe } from './cambio.ts';

  /**
   * Antes de acordar la semana: lo que no se puede prometer, lo que se promete con condición y lo que conviene mirar.
   * Solo se enseña si hay algo que decir.
   */
  type Antes = Respuesta<'/api/plan/semana/antes'>;
  let {
    datos,
    acordada,
    cancelar,
  }: {
    datos: Antes;
    acordada: (r: { ordenes: number; firmes: number }) => void;
    cancelar: () => void;
  } = $props();
  const yo = leerSesion().yo?.id;
  const de = (c: Antes['ordenes'][number]['compromiso']) => datos.ordenes.filter((o) => o.compromiso === c);
  const no = $derived([...de('no'), ...de('sin_datos')]);
  const firmes = $derived(de('firme'));
  const condiciones = $state(
    de('condicionada').map((o) => ({
      orden: o,
      responsable_id: datos.personas.some((p) => p.id === yo) ? yo! : 0,
      control: o.control,
      riesgo: riesgoDe(o.falta),
    })),
  );
  let nota = $state('');
  const form = new EstadoForm();
  const porque = (o: Antes['ordenes'][number]) =>
    o.falta
      .filter((f) => o.compromiso !== 'no' || f === 'habilitacion' || f === 'seguridad')
      .map((f) =>
        f === 'habilitacion' ? `a ${o.persona ?? 'quien la tiene'} le falta ${o.le_falta.join(', ')}` : FALTA[f],
      )
      .join(', ');
  const enviar = (e: SubmitEvent) => {
    e.preventDefault();
    void form.run(async () => {
      acordada(
        await api('POST', '/api/plan/semana', {
          body: {
            dia: datos.lunes,
            nota: nota.trim(),
            condiciones: condiciones.map(({ orden, responsable_id, control, riesgo }) => ({
              ...{ orden_id: orden.id, responsable_id, control, riesgo: riesgo.trim() },
            })),
          },
        }),
      );
    });
  };
</script>

{#snippet orden(o: Antes['ordenes'][number])}
  <a href={resolve('/ordenes/[id]', { id: String(o.id) })}>{o.id} · {o.titulo}</a>
  <span class="muted">{o.activo_codigo}, {o.persona ?? 'sin nadie'}, {fecha(o.fecha)}</span>
{/snippet}

<form onsubmit={enviar}>
  <h2>Antes de acordar la semana</h2>
  {#if no.length}
    <div>
      <h3>No se pueden acordar</h3>
      <p class="muted">Arréglalo, o cámbialas de día o de persona, y vuelve a intentarlo.</p>
      <ul>
        {#each no as o (o.id)}
          <li>{@render orden(o)} <span class="rojo">{porque(o)}</span></li>
        {/each}
      </ul>
    </div>
  {:else}
    {#if firmes.length}
      <p>
        {firmes.length === 1 ? 'Una orden está lista' : `${firmes.length} órdenes están listas`}: {numero(
          firmes.reduce((s, o) => s + (o.horas ?? 0), 0),
          1,
        )} h.
      </p>
    {/if}
    {#if condiciones.length}
      <div>
        <h3>Les falta algo</h3>
        <p class="muted">Se acuerdan con condición. Di quién lo sigue y qué día se mira si ya están listas.</p>
        <ul>
          {#each condiciones as x (x.orden.id)}
            <li>
              {@render orden(x.orden)}
              <span class="rojo">
                {faltaEnPalabras(x.orden.falta, x.orden.material_llega)}{x.orden.falta.includes('material') &&
                !x.orden.material_llega
                  ? ', y no se sabe cuándo llega'
                  : ''}
              </span>
              <div class="campos">
                <label class="campo">
                  <span>Quién lo sigue</span>
                  <select required bind:value={x.responsable_id}>
                    {#if !x.responsable_id}<option value={0} disabled>Elige…</option>{/if}
                    {#each datos.personas as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
                  </select>
                </label>
                <label class="campo">
                  <span>Se mira el</span>
                  <CampoFecha required max={x.orden.fecha} bind:value={x.control} />
                </label>
                <label class="campo ancho">
                  <span>Qué pasa si no llega</span>
                  <input required maxlength="300" bind:value={x.riesgo} />
                </label>
              </div>
            </li>
          {/each}
        </ul>
      </div>
    {/if}
    {#if datos.avisos.length}
      <div>
        <h3>Conviene mirarlo</h3>
        <ul class="avisos">
          {#each datos.avisos as a (`${a.que}${a.de}${a.dia}`)}<li>{avisoEnPalabras(a)}</li>{/each}
        </ul>
      </div>
    {/if}
    {#if datos.pide_razon}
      <label class="campo">
        <span>Por qué se acuerda así</span>
        <input required maxlength="300" placeholder="Añadir" bind:value={nota} />
      </label>
    {/if}
  {/if}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    {#if !no.length}<button class="btn primario" disabled={form.ocupado}>Acordar la semana</button>{/if}
    <button class="btn" type="button" onclick={cancelar}>{no.length ? 'Cerrar' : 'Todavía no'}</button>
  </div>
</form>

<style>
  form {
    display: grid;
    gap: 14px;
    margin: 10px 0;
    padding: 14px 16px;
    border: 1px solid var(--border);
    border-radius: 10px;
  }
  h2,
  h3,
  p {
    margin: 0;
  }
  h2 {
    font-size: 1.1rem;
  }
  h3 {
    font-size: 1rem;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 4px 0 0;
  }
  li {
    padding: 8px 0;
    border-bottom: 1px solid var(--border);
  }
  .rojo {
    color: var(--danger);
  }
  .avisos li {
    padding: 4px 0;
    border: 0;
  }
  .campos {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 8px 12px;
    margin-top: 8px;
  }
  .ancho {
    grid-column: 1 / -1;
  }
  .fila {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
</style>
