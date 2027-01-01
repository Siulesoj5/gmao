<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { ESTADOS_ACTIVO } from './etiquetas.ts';

  /** Qué une a esta máquina con otras y a cuáles puede afectar si se para. Solo informa. */
  type Enlace = Respuesta<'/api/activos/{id}/enlaces'>['enlaces'][number];
  let { activo, puedeEditar }: { activo: { id: number; estado: string }; puedeEditar: boolean } = $props();
  const FRASES: { tipo: Enlace['tipo']; al_reves: boolean; texto: string }[] = [
    { tipo: 'alimenta', al_reves: false, texto: 'Alimenta a' },
    { tipo: 'alimenta', al_reves: true, texto: 'Recibe de' },
    { tipo: 'depende', al_reves: false, texto: 'No puede trabajar sin' },
    { tipo: 'depende', al_reves: true, texto: 'Sin ella no puede trabajar' },
    { tipo: 'controla', al_reves: false, texto: 'Controla a' },
    { tipo: 'controla', al_reves: true, texto: 'La controla' },
    { tipo: 'sustituye', al_reves: false, texto: 'La puede sustituir' },
  ];
  const frase = (x: Enlace) =>
    FRASES.find((f) => f.tipo === x.tipo && (x.tipo === 'sustituye' || f.al_reves === Boolean(x.al_reves)))!.texto;
  let version = $state(0);
  let anadiendo = $state(false);
  let cual = $state(0);
  let otro_id = $state(0);
  let nota = $state('');
  const form = new EstadoForm();
  const params = $derived({ id: activo.id });
  const datos = $derived((void version, api('GET', '/api/activos/{id}/enlaces', { params })));
  const maquinas = $derived(anadiendo ? api('GET', '/api/activos') : Promise.resolve([]));

  const anadir = () =>
    form.run(async () => {
      const { tipo, al_reves } = FRASES[cual]!;
      await api('POST', '/api/activos/{id}/enlaces', { params, body: { tipo, al_reves, otro_id, nota } });
      avisos.ok('Apuntado');
      [anadiendo, otro_id, nota] = [false, 0, ''];
      version++;
    });
  const quitar = (enlace: number) =>
    form.run(async () => {
      await api('DELETE', '/api/activos/{id}/enlaces/{enlace}', { params: { id: activo.id, enlace } });
      avisos.ok('Quitado');
      version++;
    });
</script>

<section>
  <h2>Con qué otras máquinas trabaja</h2>
  <Cargando promesa={datos}>
    {#snippet children(d)}
      {#if d.enlaces.length}
        <ul>
          {#each d.enlaces as x (x.id)}
            <li>
              <span>
                <span class="muted">{frase(x)}</span>
                <a href={resolve('/activos/[id]', { id: String(x.activo_id) })}>{x.codigo} · {x.nombre}</a>
                {#if x.estado !== 'servicio'}<span class="chapa aviso">{ESTADOS_ACTIVO[x.estado]}</span>{/if}
                {#if x.nota}<br /><span class="muted">{x.nota}</span>{/if}
              </span>
              {#if puedeEditar}
                <button
                  class="btn sutil"
                  type="button"
                  disabled={form.ocupado}
                  aria-label="Quitar {x.codigo}"
                  onclick={() => quitar(x.id)}
                >
                  Quitar
                </button>
              {/if}
            </li>
          {/each}
        </ul>
      {:else}<p class="muted">Todavía no se ha apuntado ninguna.</p>{/if}
      {#if d.afecta.length}
        <p class="afecta" class:parada={activo.estado === 'parada'}>
          <strong>
            {activo.estado === 'parada' ? 'Está parada y puede afectar a:' : 'Si se para, puede afectar a:'}
          </strong>
          {#each d.afecta as m, i (m.id)}{i ? ', ' : ' '}<a href={resolve('/activos/[id]', { id: String(m.id) })}>
              {m.codigo}
            </a>{/each}.
        </p>
      {/if}
    {/snippet}
  </Cargando>
  {#if anadiendo}
    <form
      onsubmit={(e) => {
        e.preventDefault();
        void anadir();
      }}
    >
      <label>
        Qué las une
        <select bind:value={cual}>
          {#each FRASES as f, i (f.texto)}<option value={i}>{f.texto}</option>{/each}
        </select>
      </label>
      <label>
        Máquina
        <select required bind:value={otro_id}>
          <option value={0} disabled>Elige</option>
          {#await maquinas then l}
            {#each l.filter((m) => m.id !== activo.id && m.estado !== 'baja') as m (m.id)}
              <option value={m.id}>{m.codigo} · {m.nombre}</option>
            {/each}
          {/await}
        </select>
      </label>
      <label>Nota <input maxlength="300" placeholder="Aire a 7 bar, solo de noche" bind:value={nota} /></label>
      <div class="fila">
        <button class="btn primario" disabled={form.ocupado || !otro_id}>Guardar</button>
        <button class="btn sutil" type="button" onclick={() => (anadiendo = false)}>Cancelar</button>
      </div>
    </form>
  {:else if puedeEditar && activo.estado !== 'baja'}
    <button class="btn" type="button" onclick={() => (anadiendo = true)}>Añadir</button>
  {/if}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
</section>

<style>
  section {
    margin-top: 32px;
  }
  ul {
    max-width: 760px;
    margin: 0 0 12px;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 8px 0;
    border-bottom: 1px solid var(--border);
  }
  .afecta {
    max-width: 760px;
  }
  .parada strong {
    color: var(--danger);
  }
  form {
    display: grid;
    gap: 12px;
    max-width: 560px;
  }
  label {
    display: grid;
    gap: 4px;
  }
</style>
