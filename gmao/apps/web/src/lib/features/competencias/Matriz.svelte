<script lang="ts">
  import { resolve } from '$app/paths';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { fechaLocal } from '#lib/ui/formato.ts';
  import { tick } from 'svelte';
  import Evaluar from './Evaluar.svelte';
  import { aQuienLeFalta, celda, cobertura, type Competencia, NIVELES, nombreNivel, type Todo } from './vista.ts';

  /** Quién sabe hacer qué, y qué le falta a cada uno para lo que pide su trabajo. */
  let {
    datos,
    alCambiar,
    alFormar,
  }: { datos: Todo; alCambiar: () => void; alFormar: (competencia: number, personas: number[]) => void } = $props();
  const sesion = leerSesion();
  const hoy = fechaLocal();
  let perfil = $state(0);
  let familia = $state('');
  let soloFalta = $state(false);
  let abierta = $state.raw<{ persona: Todo['personas'][number]; competencia: Competencia } | null>(null);
  let sitio = $state<HTMLElement>();
  const enUso = $derived(datos.competencias.filter((k) => k.activa));
  const familias = $derived([...new Set(enUso.map((k) => k.familia))]);
  const personas = $derived(
    perfil
      ? datos.personas.filter((p) => datos.perfiles.find((x) => x.id === perfil)?.personas.includes(p.id))
      : datos.personas,
  );
  const filas = $derived(
    enUso.filter(
      (k) =>
        (!familia || k.familia === familia) &&
        (!soloFalta || cobertura(datos, k).pocas || personas.some((p) => celda(datos, p.id, k.id).falta)),
    ),
  );
  async function abrir(persona: Todo['personas'][number], competencia: Competencia) {
    abierta = { persona, competencia };
    await tick();
    sitio?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
</script>

{#if datos.ordenes.length}
  <section class="panel">
    <h2>Órdenes que tiene quien no llega a lo obligatorio</h2>
    <ul>
      {#each datos.ordenes as o (o.id)}
        <li>
          <a href={resolve('/ordenes/[id]', { id: String(o.id) })}>{o.titulo}</a>, {o.persona}. Le falta: {o.falta.join(
            ', ',
          )}.
        </li>
      {/each}
    </ul>
  </section>
{/if}

{#if !enUso.length}
  <p class="muted">Todavía no hay nada en la lista. Empieza por «Lo que hay que saber».</p>
{:else}
  <div class="barra">
    <select aria-label="Perfil de trabajo" bind:value={perfil}>
      <option value={0}>Todas las personas</option>
      {#each datos.perfiles as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
    </select>
    {#if familias.length > 1}
      <select aria-label="Familia" bind:value={familia}>
        <option value="">Todas las familias</option>
        {#each familias.filter(Boolean) as f (f)}<option>{f}</option>{/each}
      </select>
    {/if}
    <label class="opcion"><input type="checkbox" bind:checked={soloFalta} />Solo lo que falta</label>
  </div>
  <p class="muted">
    {NIVELES.map((n, i) => `${i}: ${n.toLowerCase()}`).join(' · ')} · –: sin evaluar. «1 de 2» es que tiene un 1 y su trabajo
    pide un 2. Pulsa en un nivel para cambiarlo.
  </p>
  <div class="tabla-ancha">
    <table>
      <thead>
        <tr>
          <th>Qué hay que saber</th>
          {#each personas as p (p.id)}<th class="centro">{p.nombre}</th>{/each}
          <th class="centro">Lo hacen solas</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        {#each filas as k (k.id)}
          {@const c = cobertura(datos, k)}
          {@const faltan = aQuienLeFalta(datos, k.id)}
          <tr>
            <td class="que">
              {k.nombre}
              {#if k.familia}<div class="muted">{k.familia}</div>{/if}
            </td>
            {#each personas as p (p.id)}
              {@const x = celda(datos, p.id, k.id)}
              <td class="centro">
                <button
                  type="button"
                  class="chapa {x.falta ? 'aviso' : x.nivel === null ? 'gris' : 'bien'}"
                  aria-label="{p.nombre}, {k.nombre}: {nombreNivel(x.nivel)}{x.pide ? `. Se pide ${x.pide}` : ''}"
                  title="{nombreNivel(x.nivel)}{x.pide ? `. Su trabajo pide: ${nombreNivel(x.pide)}` : ''}"
                  onclick={() => void abrir(p, k)}
                >
                  {x.nivel ?? '–'}{x.pide ? ` de ${x.pide}` : ''}
                </button>
                {#if x.revisar && x.revisar <= hoy}<div class="muted">Toca revisarlo</div>{/if}
              </td>
            {/each}
            <td class="centro">
              {c.solas}
              {#if c.pocas}<div><span class="chapa alerta">Faltan</span></div>{/if}
            </td>
            <td>
              {#if faltan.length}
                <button
                  class="btn sutil"
                  type="button"
                  aria-label="Apuntar una formación de {k.nombre}"
                  onclick={() => alFormar(k.id, faltan)}
                >
                  Formar a {faltan.length}
                </button>
              {/if}
            </td>
          </tr>
        {:else}
          <tr><td colspan={personas.length + 3} class="muted">Nada.</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
  <div bind:this={sitio}>
    {#if abierta}
      {@const a = abierta}
      {#key `${a.persona.id}:${a.competencia.id}`}
        <Evaluar
          persona={a.persona}
          competencia={a.competencia}
          propia={datos.propias.find((x) => x.usuario_id === a.persona.id && x.competencia_id === a.competencia.id)
            ?.nivel ?? null}
          soyYo={a.persona.id === sesion.yo?.id}
          alGuardar={() => {
            abierta = null;
            alCambiar();
          }}
          alCerrar={() => (abierta = null)}
        />
      {/key}
    {/if}
  </div>
{/if}

<style>
  .barra {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 16px;
    margin: 12px 0;
  }
  .opcion {
    display: inline-flex;
    gap: 6px;
    align-items: center;
  }
  .centro {
    text-align: center;
  }
  .que {
    min-width: 130px;
    white-space: normal;
  }
  @media (max-width: 600px) {
    .que {
      max-width: 150px;
    }
  }
  button.chapa {
    border: 0;
    cursor: pointer;
    min-width: 40px;
    min-height: 30px;
    justify-content: center;
  }
</style>
