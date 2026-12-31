<script lang="ts">
  import { untrack } from 'svelte';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import ElegirSintomas from './ElegirSintomas.svelte';
  import { alternar, CANALES, type Impacto, IMPACTOS } from './sintomas.ts';

  /** Lo que se nota: lo que dijo quien avisó y lo que ha comprobado mantenimiento. */
  let { orden, alCambiar }: { orden: Respuesta<'/api/ordenes/{id}'>; alCambiar: () => void } = $props();
  type Datos = Respuesta<'/api/ordenes/{id}/que-se-nota'>;
  // Quien lo usa lo monta de nuevo cuando cambia la orden.
  const params = untrack(() => ({ id: orden.id }));
  const datos = api('GET', '/api/ordenes/{id}/que-se-nota', { params }).catch(() => null);
  let abierto = $state(false);
  let sintomas = $state<string[]>([]);
  let maquinas = $state<number[]>([]);
  let impacto = $state<Impacto[]>([]);
  let alarma = $state('');
  const activos = $derived(abierto ? api('GET', '/api/activos').catch(() => []) : Promise.resolve([]));
  const form = new EstadoForm();
  const de = (d: Datos, quien: 'aviso' | 'taller') => d.sintomas.filter((s) => s.de === quien);

  function abrir(d: Datos) {
    const taller = de(d, 'taller');
    sintomas = (taller.length ? taller : de(d, 'aviso')).map((s) => s.codigo);
    maquinas = d.maquinas.map((m) => m.id);
    impacto = [...d.impacto];
    alarma = d.alarma;
    abierto = true;
  }
  const guardar = () =>
    form.run(async () => {
      await api('PUT', '/api/ordenes/{id}/que-se-nota', {
        params,
        body: { sintomas, maquinas, impacto, alarma: alarma.trim() },
      });
      avisos.ok('Guardado');
      alCambiar();
    });
</script>

{#await datos then d}
  {#if d && (d.puede_cambiar || d.sintomas.length || d.maquinas.length || d.alarma || d.impacto.length || d.canal)}
    <section>
      <h2>Qué se nota</h2>
      {#if abierto}
        <form
          onsubmit={(e) => {
            e.preventDefault();
            void guardar();
          }}
        >
          <ElegirSintomas activo={orden.activo_id} elegidos={sintomas} cambiar={(c) => (sintomas = c)} />
          <label class="campo">
            <span>Alarma que sale</span>
            <input maxlength="200" placeholder="Añadir" bind:value={alarma} />
          </label>
          <fieldset>
            <legend>A qué afecta</legend>
            {#each Object.entries(IMPACTOS) as [v, n] (v)}
              <label>
                <input type="checkbox" value={v} bind:group={impacto} />
                {n}
              </label>
            {/each}
          </fieldset>
          {#await activos then lista}
            <label class="campo">
              <span>Otra máquina a la que le pasa lo mismo</span>
              <select bind:value={() => 0, (v) => v && (maquinas = [...maquinas, v])} disabled={maquinas.length >= 10}>
                <option value={0}>Añadir…</option>
                {#each lista.filter((a) => a.id !== orden.activo_id && !maquinas.includes(a.id)) as a (a.id)}
                  <option value={a.id}>{a.codigo} · {a.nombre}</option>
                {/each}
              </select>
            </label>
            <div class="fila">
              {#each maquinas as id (id)}
                {@const a = lista.find((x) => x.id === id) ?? d.maquinas.find((x) => x.id === id)}
                <button class="btn sutil" type="button" onclick={() => (maquinas = alternar(maquinas, id))}>
                  Quitar {a?.codigo ?? id}
                </button>
              {/each}
            </div>
          {/await}
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado}>Guardar</button>
            <button class="btn" type="button" onclick={() => (abierto = false)}>Cancelar</button>
          </div>
          {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
        </form>
      {:else}
        {#if d.canal}
          <p class="muted">
            {d.quien || (orden.solicitante ?? 'Alguien')} avisó {CANALES[d.canal]}{d.apuntado_por
              ? ` y lo apuntó ${d.apuntado_por}`
              : ''}.
          </p>
        {/if}
        {#each [['aviso', 'Quien avisó'], ['taller', 'Mantenimiento']] as const as [quien, nombre] (quien)}
          {#if de(d, quien).length}
            <p>
              <strong>{nombre}:</strong>
              {#each de(d, quien) as s (s.codigo)}<span class="chapa gris sin-punto">{s.nombre}</span>
              {/each}
            </p>
          {/if}
        {/each}
        {#if d.alarma}<p><strong>Alarma:</strong> {d.alarma}</p>{/if}
        {#if d.impacto.length}<p>
            <strong>Afecta a:</strong>
            {d.impacto.map((i) => IMPACTOS[i].toLowerCase()).join(', ')}
          </p>{/if}
        {#if d.maquinas.length}<p>
            <strong>También en:</strong>
            {d.maquinas.map((m) => `${m.codigo} · ${m.nombre}`).join(', ')}
          </p>{/if}
        {#if d.puede_cambiar}
          <button class="btn" type="button" onclick={() => abrir(d)}>Apuntar lo que se ha comprobado</button>
        {/if}
      {/if}
    </section>
  {/if}
{/await}

<style>
  section {
    max-width: 760px;
    margin: 24px 0;
  }
  p {
    margin: 6px 0;
  }
  form {
    display: grid;
    gap: 12px;
  }
  fieldset {
    border: 0;
    padding: 0;
    margin: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 6px 16px;
  }
  legend {
    margin-bottom: 4px;
  }
  .fila {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
</style>
