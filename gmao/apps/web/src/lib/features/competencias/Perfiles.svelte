<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { NIVELES, type Perfil, type Todo } from './vista.ts';

  /** Los perfiles de trabajo y lo que se pide en cada uno, en un tipo de máquina o en una máquina. */
  let { datos, alCambiar }: { datos: Todo; alCambiar: () => void } = $props();
  let abierto = $state<number | 'nuevo' | 'requisito' | null>(null);
  let nombre = $state('');
  let clasificacion = $state('');
  let personas = $state<number[]>([]);
  let competencia = $state(0);
  let nivel = $state(2);
  let para = $state<'perfil' | 'clase' | 'maquina'>('perfil');
  let cual = $state(0);
  let obligatorio = $state(true);
  const form = new EstadoForm();
  const clases = api('GET', '/api/taxonomia').then((t) => t.clases);
  const maquinas = api('GET', '/api/activos');
  const deQue = (id: number) => datos.competencias.find((k) => k.id === id)?.nombre ?? '';
  const enMaquinas = $derived(datos.requisitos.filter((q) => q.perfil_id === null));

  function abrir(p: Perfil | null) {
    abierto = p?.id ?? 'nuevo';
    [nombre, clasificacion, personas] = [p?.nombre ?? '', p?.clasificacion ?? '', [...(p?.personas ?? [])]];
    form.error = '';
  }
  function pedir(perfil: number | null) {
    abierto = 'requisito';
    [para, cual, competencia] = [perfil ? 'perfil' : 'clase', perfil ?? 0, 0];
    form.error = '';
  }
  const hacer = (que: () => Promise<unknown>, dicho: string) =>
    form.run(async () => {
      await que();
      avisos.ok(dicho);
      abierto = null;
      alCambiar();
    });
  function guardarPerfil(e: SubmitEvent) {
    e.preventDefault();
    const id = abierto;
    const body = { nombre: nombre.trim(), clasificacion: clasificacion.trim(), personas: $state.snapshot(personas) };
    void hacer(
      () =>
        typeof id === 'number'
          ? api('PUT', '/api/competencias/perfiles/{id}', { params: { id }, body })
          : api('POST', '/api/competencias/perfiles', { body }),
      'Guardado',
    );
  }
  function guardarRequisito(e: SubmitEvent) {
    e.preventDefault();
    const donde = para === 'perfil' ? { perfil_id: cual } : para === 'clase' ? { clase_id: cual } : { activo_id: cual };
    void hacer(
      () =>
        api('POST', '/api/competencias/requisitos', {
          body: { competencia_id: competencia, nivel, ...donde, ...(para === 'perfil' ? {} : { obligatorio }) },
        }),
      'Guardado',
    );
  }
</script>

{#snippet requisitos(lista: Todo['requisitos'], conSitio: boolean)}
  <ul>
    {#each lista as q (q.id)}
      <li>
        <span>
          {#if conSitio}<strong>{q.donde}</strong>:{/if}
          {deQue(q.competencia_id)}, {NIVELES[q.nivel]!.toLowerCase()} o más
          {#if conSitio}
            <span class="chapa {q.obligatorio ? 'alerta' : 'gris'}">{q.obligatorio ? 'Obligatorio' : 'Conviene'}</span>
          {/if}
        </span>
        <button
          class="btn sutil"
          type="button"
          disabled={form.ocupado}
          aria-label="Dejar de pedir {deQue(q.competencia_id)} en {q.donde}"
          onclick={() =>
            void hacer(() => api('DELETE', '/api/competencias/requisitos/{id}', { params: { id: q.id } }), 'Quitado')}
        >
          Quitar
        </button>
      </li>
    {:else}<li class="muted">No se pide nada todavía.</li>{/each}
  </ul>
{/snippet}

{#if form.error && abierto === null}<p class="error" role="alert">{form.error}</p>{/if}
{#if abierto === 'requisito'}
  <form class="formulario" onsubmit={guardarRequisito}>
    <label class="campo">
      Para qué
      <select bind:value={para} onchange={() => (cual = 0)}>
        <option value="perfil">Un perfil de trabajo</option>
        <option value="clase">Un tipo de máquina</option>
        <option value="maquina">Una máquina</option>
      </select>
    </label>
    <label class="campo">
      Cuál
      <select required bind:value={() => cual || '', (v) => (cual = Number(v))}>
        <option value="">Elige…</option>
        {#if para === 'perfil'}
          {#each datos.perfiles as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
        {:else if para === 'clase'}
          {#await clases then l}{#each l as x (x.id)}<option value={x.id}>{x.nombre}</option>{/each}{/await}
        {:else}
          {#await maquinas then l}
            {#each l as a (a.id)}<option value={a.id}>{a.codigo} · {a.nombre}</option>{/each}
          {/await}
        {/if}
      </select>
    </label>
    <label class="campo">
      Qué hay que saber
      <select required bind:value={() => competencia || '', (v) => (competencia = Number(v))}>
        <option value="">Elige…</option>
        {#each datos.competencias.filter((k) => k.activa) as k (k.id)}<option value={k.id}>{k.nombre}</option>{/each}
      </select>
    </label>
    <label class="campo">
      Nivel, como poco
      <select bind:value={nivel}>
        {#each NIVELES.slice(1) as n, i (n)}<option value={i + 1}>{i + 1}. {n}</option>{/each}
      </select>
    </label>
    {#if para !== 'perfil'}
      <label class="opcion">
        <input type="checkbox" bind:checked={obligatorio} />Es obligatorio: a quien no llegue no se le puede asignar una
        orden
      </label>
    {/if}
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <div class="fila">
      <button class="btn primario" disabled={form.ocupado}>Guardar</button>
      <button class="btn" type="button" onclick={() => (abierto = null)}>Cancelar</button>
    </div>
  </form>
{:else if abierto !== null}
  <form class="formulario" onsubmit={guardarPerfil}>
    <label class="campo">
      Nombre <input required maxlength="100" placeholder="Mecánico de mantenimiento" bind:value={nombre} />
    </label>
    <label class="campo">
      Clasificación oficial, si la hay
      <input maxlength="100" placeholder="Sistema, año y código" bind:value={clasificacion} />
    </label>
    <fieldset>
      <legend>Quién hace este trabajo</legend>
      <div class="personas">
        {#each datos.personas as p (p.id)}
          <label class="opcion"><input type="checkbox" value={p.id} bind:group={personas} />{p.nombre}</label>
        {/each}
      </div>
    </fieldset>
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <div class="fila">
      <button class="btn primario" disabled={form.ocupado}>Guardar</button>
      <button class="btn" type="button" onclick={() => (abierto = null)}>Cancelar</button>
    </div>
  </form>
{:else}
  <h2>Perfiles de trabajo</h2>
  <p class="muted">Dicen qué se espera de quien hace un trabajo. No cambian lo que puede hacer en el programa.</p>
  {#each datos.perfiles as p (p.id)}
    <article>
      <h3>{p.nombre}</h3>
      <div class="muted">
        {[
          p.clasificacion,
          datos.personas
            .filter((x) => p.personas.includes(x.id))
            .map((x) => x.nombre)
            .join(', ') || 'Nadie todavía',
        ]
          .filter(Boolean)
          .join('. ')}
      </div>
      {@render requisitos(
        datos.requisitos.filter((q) => q.perfil_id === p.id),
        false,
      )}
      <div class="fila">
        <button class="btn" type="button" aria-label="Pedir algo más a {p.nombre}" onclick={() => pedir(p.id)}>
          Pedir algo más
        </button>
        <button class="btn sutil" type="button" aria-label="Cambiar {p.nombre}" onclick={() => abrir(p)}>
          Cambiar
        </button>
        <button
          class="btn sutil"
          type="button"
          disabled={form.ocupado}
          aria-label="Quitar {p.nombre}"
          onclick={() =>
            void hacer(() => api('DELETE', '/api/competencias/perfiles/{id}', { params: { id: p.id } }), 'Quitado')}
        >
          Quitar
        </button>
      </div>
    </article>
  {/each}
  <button class="btn" type="button" onclick={() => abrir(null)}>Añadir un perfil</button>

  <h2>Para trabajar en las máquinas</h2>
  {@render requisitos(enMaquinas, true)}
  <button class="btn" type="button" onclick={() => pedir(null)}>Pedir algo en una máquina</button>
{/if}

<style>
  form,
  article,
  ul {
    max-width: 820px;
  }
  form {
    margin: 12px 0;
  }
  h2 {
    margin-top: 28px;
  }
  article {
    padding: 12px 0;
    border-bottom: 1px solid var(--border);
    margin-bottom: 12px;
  }
  article h3 {
    margin: 0;
  }
  ul {
    list-style: none;
    padding: 0;
  }
  li {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    padding: 6px 0;
  }
  fieldset {
    border: 0;
    padding: 0;
  }
  .personas,
  .fila {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 16px;
  }
  .opcion {
    display: inline-flex;
    gap: 6px;
    align-items: center;
  }
</style>
