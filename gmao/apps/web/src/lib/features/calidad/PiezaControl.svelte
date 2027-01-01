<script lang="ts">
  import { untrack } from 'svelte';
  import { api } from '#lib/api/client.ts';
  import SelectorInstrumento from '#lib/features/instrumentos/SelectorInstrumento.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { type Caracteristica, type FichaControl, loMedido, loQueSePide, RESULTADOS_CONTROL } from './controles.ts';

  /** Lo que se mide en una pieza. Lo que se deja en blanco sigue pendiente: no cuenta como cero. */
  let { ficha, pieza, alCambiar }: { ficha: FichaControl; pieza: number; alCambiar: () => Promise<void> } = $props();
  const suyas = $derived(new Map(ficha.medidas.filter((m) => m.pieza === pieza).map((m) => [m.clave, m])));
  const filaDe = (c: Caracteristica) => {
    const m = untrack(() => suyas.get(c.clave));
    return {
      ...{ clave: c.clave, valor: m?.valor ?? null, texto: m?.texto ?? '', incertidumbre: m?.incertidumbre ?? null },
      ...{ instrumento_id: m?.instrumento_id ?? 0, sin: m !== undefined && m.valor === null },
    };
  };
  let filas = $state(untrack(() => ficha.caracteristicas.map(filaDe)));
  let corrigiendo = $state(false);
  let motivo = $state('');
  const form = new EstadoForm();
  const completa = $derived(suyas.size === ficha.caracteristicas.length);
  const editable = $derived(ficha.puede_medir && (!completa || corrigiendo));
  /** Las que se han rellenado y no son iguales que las que ya había. */
  const cambiadas = $derived(
    filas.flatMap((f, i) => {
      const c = ficha.caracteristicas[i]!;
      const numerica = c.tipo === 'numero' || c.tipo === 'si_no';
      const valor = numerica && !f.sin ? f.valor : null;
      const texto = numerica && !f.sin ? '' : f.texto.trim();
      if (valor === null && !texto) return [];
      const incertidumbre = valor === null ? null : f.incertidumbre;
      const instrumento_id = valor === null ? null : f.instrumento_id || null;
      const m = suyas.get(f.clave);
      const igual =
        m?.valor === valor &&
        m.texto === texto &&
        m.incertidumbre === incertidumbre &&
        m.instrumento_id === instrumento_id;
      return m && igual ? [] : [{ pieza, clave: f.clave, valor, texto, incertidumbre, instrumento_id }];
    }),
  );
  const pideMotivo = $derived(cambiadas.some((m) => suyas.has(m.clave)));

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/controles/{id}/medidas', {
        params: { id: ficha.id },
        body: { medidas: cambiadas, motivo: motivo.trim() },
      });
      [corrigiendo, motivo] = [false, ''];
      await alCambiar();
    });
  }
</script>

{#if editable}
  <form onsubmit={guardar}>
    {#each ficha.caracteristicas as c, i (c.clave)}
      {@const f = filas[i]!}
      {@const pista = [c.tipo === 'si_no' ? '' : loQueSePide(c), c.metodo].filter(Boolean).join(' · ')}
      <fieldset>
        <legend>{c.nombre}</legend>
        {#if pista}<p class="muted">{pista}</p>{/if}
        {#if c.tipo === 'lista'}
          <select aria-label={c.nombre} bind:value={f.texto}>
            <option value="">Sin mirar</option>
            {#each c.opciones as o (o)}<option value={o}>{o}</option>{/each}
          </select>
        {:else if c.tipo === 'texto'}
          <input aria-label={c.nombre} maxlength="500" bind:value={f.texto} />
        {:else if f.sin}
          <input
            aria-label="Por qué no se ha podido"
            maxlength="500"
            placeholder="Por qué no se ha podido"
            bind:value={f.texto}
          />
        {:else if c.tipo === 'si_no'}
          <div>
            <label><input type="radio" value={1} bind:group={f.valor} /> Sí</label>
            <label><input type="radio" value={0} bind:group={f.valor} /> No</label>
          </div>
        {:else}
          <div class="medida">
            <label>
              {c.unidad || 'Medida'}
              <input type="number" step="any" aria-label={c.nombre} bind:value={f.valor} />
            </label>
            {#if c.regla === 'guarda'}
              <label>
                Incertidumbre
                <input type="number" step="any" min="0" bind:value={f.incertidumbre} />
              </label>
            {/if}
            {#if c.magnitud}<SelectorInstrumento magnitud={c.magnitud} bind:valor={f.instrumento_id} />{/if}
          </div>
        {/if}
        {#if c.tipo === 'numero' || c.tipo === 'si_no'}
          <label class="marca"><input type="checkbox" bind:checked={f.sin} /> No se ha podido medir</label>
        {/if}
      </fieldset>
    {/each}
    {#if pideMotivo}
      <label class="motivo">Por qué se corrige <input required maxlength="300" bind:value={motivo} /></label>
    {/if}
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <div class="fila">
      <button class="btn primario" disabled={form.ocupado || !cambiadas.length}>Guardar</button>
      {#if corrigiendo}
        <button class="btn sutil" type="button" onclick={() => (corrigiendo = false)}>Cancelar</button>
      {/if}
    </div>
  </form>
{:else}
  <ul>
    {#each ficha.caracteristicas as c (c.clave)}
      {@const m = suyas.get(c.clave)}
      <li>
        <strong>{c.nombre}</strong>
        {#if m}
          {loMedido(c, m)}
          <span class="chapa {RESULTADOS_CONTROL[m.resultado].tono}">{RESULTADOS_CONTROL[m.resultado].nombre}</span>
          {#if m.en_duda}<span class="chapa alerta">En duda: el aparato no medía bien</span>{/if}
        {:else}<span class="muted">Sin medir</span>{/if}
        <div class="muted">
          {[
            loQueSePide(c) && `Se pide ${loQueSePide(c)}`,
            m?.instrumento && `con ${m.instrumento}`,
            m?.usuario,
            m?.motivo && `corregida: ${m.motivo}`,
          ]
            .filter(Boolean)
            .join(' · ')}
        </div>
      </li>
    {/each}
  </ul>
  {#if ficha.puede_medir}
    <button
      class="btn"
      type="button"
      onclick={() => {
        filas = ficha.caracteristicas.map(filaDe);
        corrigiendo = true;
      }}
    >
      Corregir
    </button>
  {/if}
{/if}

<style>
  form {
    display: grid;
    gap: 14px;
    max-width: 640px;
  }
  fieldset {
    border: 0;
    padding: 0 0 12px;
    margin: 0;
    min-width: 0;
    border-bottom: 1px solid var(--border);
    display: grid;
    gap: 6px;
    justify-items: start;
  }
  legend {
    font-weight: 600;
  }
  p {
    margin: 0;
  }
  .medida {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: 10px 16px;
  }
  .medida label,
  .motivo {
    display: grid;
    gap: 4px;
  }
  .medida input {
    width: 150px;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 0 0 10px;
  }
  li {
    padding: 6px 0;
  }
</style>
