<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaHora, fechaLocal } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Quién tiene que leer lo que vale ahora y qué copias en papel hay repartidas. */
  let { id }: { id: number } = $props();
  const params = $derived({ id });
  let vez = $state(0);
  const datos = $derived((void vez, api('GET', '/api/documentos/{id}/distribucion', { params })));
  let abierto = $state<'leer' | 'copia' | null>(null);
  let personas = $state<number[]>([]);
  let antes_de = $state('');
  let donde = $state('');
  let recoger = $state(0);
  const gente = $derived(abierto === 'leer' ? api('GET', '/api/asignables') : null);
  const hoy = fechaLocal();
  const form = new EstadoForm();

  function hacer(que: () => Promise<unknown>, texto: string) {
    void form.run(async () => {
      await que();
      avisos.ok(texto);
      [abierto, personas, antes_de, donde, recoger] = [null, [], '', '', 0];
      vez++;
    });
  }
  function pedir(e: SubmitEvent) {
    e.preventDefault();
    hacer(
      () => api('POST', '/api/documentos/{id}/lecturas', { params, body: { personas, antes_de: antes_de || null } }),
      'Se les ha avisado',
    );
  }
  function copiar(e: SubmitEvent) {
    e.preventDefault();
    hacer(
      () => api('POST', '/api/documentos/{id}/copias', { params, body: { donde: donde.trim() } }),
      'Copia apuntada',
    );
  }
</script>

{#await datos then d}
  {#if d.mia && !d.mia.leido && d.revision}
    {@const revision = d.revision}
    <div class="leer">
      <p>
        <strong>Te han pedido que lo leas.</strong>
        {#if d.mia.antes_de}<span class:mal={d.mia.antes_de < hoy}>Antes del {fecha(d.mia.antes_de)}.</span>{/if}
      </p>
      <button
        class="btn primario"
        type="button"
        disabled={form.ocupado}
        onclick={() =>
          hacer(() => api('POST', '/api/documentos/{id}/leido', { params, body: { revision } }), 'Queda apuntado')}
      >
        Lo he leído
      </button>
    </div>
  {:else if d.mia?.leido}
    <p class="muted">Lo leíste el {fechaHora(d.mia.leido)}.</p>
  {/if}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}

  {#if d.puede && (d.revision || d.copias.length)}
    {#if d.revision}
      <h2>Quién tiene que leerlo</h2>
      {#if d.lecturas.length}
        <p>{d.lecturas.filter((l) => l.leido).length} de {d.lecturas.length} lo han leído.</p>
        <ul>
          {#each d.lecturas as l (l.id)}
            <li>
              <span>{l.persona}</span>
              {#if l.leido}
                <span class="muted">Leído el {fechaHora(l.leido)}</span>
              {:else}
                <span
                  class:mal={l.antes_de !== null && l.antes_de < hoy}
                  class:muted={!l.antes_de || l.antes_de >= hoy}
                >
                  Sin leer{l.antes_de ? `, tiene hasta el ${fecha(l.antes_de)}` : ''}
                </span>
                <button
                  class="btn sutil"
                  type="button"
                  disabled={form.ocupado}
                  onclick={() =>
                    hacer(
                      () => api('DELETE', '/api/documentos/{id}/lecturas/{lectura}', { params: { id, lectura: l.id } }),
                      'Ya no se le pide',
                    )}
                >
                  Quitar
                </button>
              {/if}
            </li>
          {/each}
        </ul>
      {:else}
        <p class="muted">
          No se ha pedido a nadie. Leerlo no demuestra que se sepa hacer: eso va en la formación de cada persona.
        </p>
      {/if}
      {#if abierto === 'leer'}
        <form onsubmit={pedir}>
          <fieldset>
            <legend>A quién</legend>
            {#await gente then g}
              {#each (g ?? []).filter((p) => !d.lecturas.some((l) => l.persona === p.nombre)) as p (p.id)}
                <label class="opcion"><input type="checkbox" value={p.id} bind:group={personas} />{p.nombre}</label>
              {:else}
                <p class="muted">Ya se ha pedido a todos.</p>
              {/each}
            {/await}
          </fieldset>
          <label class="corta">Antes de cuándo <CampoFecha bind:value={antes_de} min={hoy} /></label>
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado || !personas.length}>Pedir que lo lean</button>
            <button class="btn sutil" type="button" onclick={() => (abierto = null)}>Cancelar</button>
          </div>
        </form>
      {:else}
        <button class="btn" type="button" onclick={() => (abierto = 'leer')}>Pedir que lo lean</button>
      {/if}
    {/if}

    <h2>Copias en papel</h2>
    {#if d.copias.length}
      <ul>
        {#each d.copias as k (k.id)}
          <li>
            <span>
              Copia {k.numero}, {k.donde}
              <span class="muted">Revisión {k.revision} · {fecha(k.creado)}</span>
            </span>
            {#if k.recogida}
              <span class="muted">Recogida el {fecha(k.recogida)}</span>
            {:else}
              {#if k.vale}<span></span>{:else}<span class="chapa alerta">Ya no vale: hay que recogerla</span>{/if}
              <span class="fila">
                {#if k.vale}
                  <a
                    class="btn sutil"
                    href={resolve('/documentos/[id]/copia/[copia]', { id: String(id), copia: String(k.id) })}
                  >
                    Imprimir
                  </a>
                {/if}
                <button
                  class="btn sutil"
                  type="button"
                  disabled={form.ocupado}
                  onclick={() =>
                    recoger === k.id
                      ? hacer(
                          () =>
                            api('POST', '/api/documentos/{id}/copias/{copia}/recoger', { params: { id, copia: k.id } }),
                          'Copia recogida',
                        )
                      : (recoger = k.id)}
                >
                  {recoger === k.id ? 'Pulsa otra vez si ya la tienes' : 'Recogida'}
                </button>
              </span>
            {/if}
          </li>
        {/each}
      </ul>
    {:else}
      <p class="muted">
        No hay ninguna. Si se reparte en papel, apúntalo: cuando cambie, se avisa de que hay que recogerla.
      </p>
    {/if}
    {#if d.revision}
      {#if abierto === 'copia'}
        <form onsubmit={copiar}>
          <label>
            Dónde va a estar
            <input required maxlength="120" placeholder="Tablón del taller, cuadro eléctrico…" bind:value={donde} />
          </label>
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado}>Apuntar la copia</button>
            <button class="btn sutil" type="button" onclick={() => (abierto = null)}>Cancelar</button>
          </div>
        </form>
      {:else}
        <button class="btn" type="button" onclick={() => (abierto = 'copia')}>Nueva copia en papel</button>
      {/if}
    {/if}
  {/if}
{/await}

<style>
  .leer {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 20px;
    align-items: center;
    justify-content: space-between;
    margin: 16px 0;
    padding: 12px 16px;
    border: 1px solid var(--accent);
    border-radius: 8px;
  }
  .leer p {
    margin: 0;
  }
  .mal {
    color: var(--danger);
  }
  ul {
    list-style: none;
    padding: 0;
    max-width: 860px;
  }
  li {
    display: grid;
    grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) auto;
    gap: 4px 16px;
    align-items: center;
    padding: 8px 0;
    border-bottom: 1px solid var(--border);
  }
  li .chapa {
    justify-self: start;
  }
  form {
    display: grid;
    gap: 12px;
    max-width: 620px;
    margin: 12px 0;
  }
  label:not(.opcion) {
    display: grid;
    gap: 4px;
  }
  .corta {
    max-width: 240px;
  }
  fieldset {
    display: grid;
    gap: 8px;
    margin: 0;
    padding: 10px 14px;
    border: 1px solid var(--border);
    border-radius: 8px;
  }
  .opcion {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  @media (max-width: 720px) {
    li {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
