<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import SelectorMaestro from '#lib/features/maestros/SelectorMaestro.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros, fechaHora, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Repartir lo que cuesta una orden entre varias máquinas o centros de coste. */
  let { orden, maquina }: { orden: number; maquina: number } = $props();
  const sesion = leerSesion();
  const ve = sesion.puede('costes.ver') && sesion.tieneModulo('costes');
  let version = $state(0);
  const datos = $derived.by(() => {
    void version;
    return ve ? api('GET', '/api/costes/ordenes/{id}/reparto', { params: { id: orden } }) : null;
  });
  type Datos = NonNullable<Awaited<typeof datos>>;
  interface Linea {
    de: 'maquina' | 'centro';
    activo_id: number;
    centro_coste: string;
    pct: number | null;
  }
  let lineas = $state<Linea[] | null>(null);
  let motivo = $state('');
  const maquinas = $derived(lineas ? api('GET', '/api/activos') : null);
  const suma = $derived(Math.round((lineas ?? []).reduce((s, l) => s + (l.pct ?? 0), 0) * 100) / 100);
  const form = new EstadoForm();
  const nueva = (): Linea => ({ de: 'maquina', activo_id: 0, centro_coste: '', pct: null });

  function abrir(d: Datos) {
    lineas = d.partes.length
      ? d.partes.map((p) => ({
          de: p.centro_coste === null ? 'maquina' : 'centro',
          ...{ activo_id: p.activo_id ?? 0, centro_coste: p.centro_coste ?? '', pct: p.pct },
        }))
      : [
          { ...nueva(), activo_id: maquina, pct: 50 },
          { ...nueva(), pct: 50 },
        ];
    motivo = d.motivo ?? '';
  }
  const guardar = (partes: Linea[]) =>
    form.run(async () => {
      await api('PUT', '/api/costes/ordenes/{id}/reparto', {
        params: { id: orden },
        body: {
          partes: partes.map((l) => ({
            activo_id: l.de === 'maquina' ? l.activo_id : null,
            centro_coste: l.de === 'centro' ? l.centro_coste : null,
            pct: l.pct ?? 0,
          })),
          motivo: motivo.trim(),
        },
      });
      avisos.ok(partes.length ? 'Coste repartido' : 'Ya no está repartido');
      lineas = null;
      version++;
    });
</script>

{#if datos}
  <Cargando promesa={datos} callado>
    {#snippet children(d)}
      {#if lineas}
        <form
          onsubmit={(e) => {
            e.preventDefault();
            void guardar(lineas ?? []);
          }}
        >
          <h3>Repartir {euros(d.coste)}</h3>
          {#each lineas as l, i (l)}
            <div class="parte">
              <select aria-label="De qué es la parte {i + 1}" bind:value={l.de}>
                <option value="maquina">Máquina</option><option value="centro">Centro de coste</option>
              </select>
              {#if l.de === 'maquina'}
                <select aria-label="Máquina de la parte {i + 1}" required bind:value={l.activo_id}>
                  <option value={0} disabled>Elige</option>
                  {#await maquinas then m}{#each m ?? [] as a (a.id)}<option value={a.id}>
                        {a.codigo} · {a.nombre}
                      </option>{/each}{/await}
                </select>
              {:else}
                <SelectorMaestro
                  lista="centros_coste"
                  etiqueta="Centro de la parte {i + 1}"
                  required
                  bind:valor={l.centro_coste}
                />
              {/if}
              <label class="pct">
                <input
                  type="number"
                  min="0.01"
                  max="100"
                  step="0.01"
                  required
                  aria-label="Tanto por ciento de la parte {i + 1}"
                  bind:value={l.pct}
                /> %
              </label>
              {#if lineas.length > 2}
                <button class="btn sutil" type="button" onclick={() => (lineas = lineas!.filter((x) => x !== l))}>
                  Quitar
                </button>
              {/if}
            </div>
          {/each}
          <div class="fila">
            <button class="btn" type="button" onclick={() => lineas!.push(nueva())}>Añadir otra parte</button>
            <span class:alerta={suma !== 100}>
              Suman {numero(suma)} %{suma === 100 ? '' : ': tienen que sumar 100'}
            </span>
          </div>
          <label>
            Por qué se reparte así
            <input required maxlength="300" placeholder="Las tres usan el mismo compresor" bind:value={motivo} />
          </label>
          {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado || suma !== 100}>Guardar</button>
            {#if d.partes.length}
              <button class="btn" type="button" disabled={form.ocupado || !motivo.trim()} onclick={() => guardar([])}>
                No repartirlo
              </button>
            {/if}
            <button class="btn sutil" type="button" onclick={() => (lineas = null)}>Cancelar</button>
          </div>
        </form>
      {:else if d.partes.length}
        <div class="repartido">
          <strong>Coste repartido: {d.motivo}</strong>
          <ul>
            {#each d.partes as p, i (i)}
              <li>
                {#if p.activo_id}<a href={resolve('/activos/[id]', { id: String(p.activo_id) })}>
                    {p.nombre}
                  </a>{:else}{p.nombre}{/if}: {numero(p.pct)} %, {euros(p.importe)}
              </li>
            {/each}
          </ul>
          <span class="muted">{d.usuario ?? 'Alguien que ya no está'}, {fechaHora(d.creado)}</span>
          {#if d.puede_repartir}
            <button class="btn sutil" type="button" onclick={() => abrir(d)}>Cambiar</button>
          {/if}
        </div>
      {:else if d.puede_repartir}
        <p>
          <button class="btn sutil" type="button" onclick={() => abrir(d)}>
            Repartir el coste entre varias máquinas
          </button>
        </p>
      {/if}
    {/snippet}
  </Cargando>
{/if}

<style>
  form {
    display: grid;
    gap: 12px;
    max-width: 680px;
    margin: 12px 0;
  }
  h3,
  p {
    margin: 0;
  }
  form > label {
    display: grid;
    gap: 4px;
  }
  .parte {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 2fr) 120px auto;
    align-items: center;
    gap: 8px;
  }
  .pct {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .alerta {
    color: var(--danger);
  }
  .repartido {
    margin: 12px 0;
  }
  ul {
    margin: 4px 0;
    padding-left: 20px;
  }
  @media (max-width: 600px) {
    .parte {
      grid-template-columns: 120px minmax(0, 1fr);
    }
  }
</style>
