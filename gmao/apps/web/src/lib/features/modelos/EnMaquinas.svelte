<script lang="ts">
  import { resolve } from '$app/paths';
  import { SvelteSet } from 'svelte/reactivity';
  import { api } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Qué máquinas no llevan los planes como dice su modelo, y pasarlos a las que se marquen. */
  let { id, gestiona }: { id: number; gestiona: boolean } = $props();
  let version = $state(0);
  const datos = $derived.by(() => {
    void version;
    return api('GET', '/api/modelos/{id}/maquinas', { params: { id } });
  });
  type Maquina = Awaited<typeof datos>[number];
  const marcados = new SvelteSet<string>();
  const form = new EstadoForm();
  const ESTADOS = {
    falta: { nombre: 'No lo tiene', tono: 'aviso' },
    cambiada: { nombre: 'Lleva lo de antes', tono: 'aviso' },
    propia: { nombre: 'Distinto en esta máquina', tono: 'gris' },
    igual: { nombre: 'Igual', tono: 'bien' },
  } as const;

  const clave = (m: Maquina, p: Maquina['planes'][number]) => `${m.id}-${p.plantilla_id}`;
  const distintos = (lista: Maquina[]) =>
    lista
      .flatMap((m) => m.planes.filter((p) => p.estado !== 'igual').map((p) => ({ m, p, clave: clave(m, p) })))
      // Lo que se cambió a propósito en una máquina, al final: lo normal es dejarlo.
      .sort((a, b) => Number(a.p.estado === 'propia') - Number(b.p.estado === 'propia'));

  function aplicar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const aplicar = [...marcados].map((x) => {
        const [activo_id, plantilla_id] = x.split('-').map(Number) as [number, number];
        return { activo_id, plantilla_id };
      });
      const r = await api('POST', '/api/modelos/{id}/maquinas', { params: { id }, body: { aplicar } });
      const n = r.creados + r.cambiados;
      if (r.por_aprobar) avisos.ok(`Enviados para que los apruebe otra persona: ${n}`);
      else avisos.ok(n === 1 ? '1 plan puesto como el modelo' : `${n} planes puestos como el modelo`);
      marcados.clear();
      version++;
    });
  }
</script>

{#await datos then lista}
  {@const filas = distintos(lista)}
  {#if lista.length && lista[0]!.planes.length}
    <h2 class="doc-seccion">
      <Icono nombre="arrow-left-right" tamano={17} />Planes en las máquinas
      <span class="n">{filas.length}</span>
    </h2>
    {#if !filas.length}
      <p class="muted">Todas las máquinas llevan estos planes tal como están aquí.</p>
    {:else}
      <p class="muted">
        Lo que no está en las máquinas como en el modelo.{gestiona ? ' Marca lo que quieras pasar.' : ''}
      </p>
      <form onsubmit={aplicar}>
        <ul>
          {#each filas as { m, p, clave: k } (k)}
            <li>
              {#if gestiona && !p.esperando}
                <input
                  type="checkbox"
                  aria-label="Pasar «{p.titulo}» a {m.codigo}"
                  checked={marcados.has(k)}
                  onchange={(e) => (e.currentTarget.checked ? marcados.add(k) : marcados.delete(k))}
                />
              {/if}
              <div>
                <a href={resolve('/activos/[id]', { id: String(m.id) })}>{m.codigo}</a> ·
                {#if p.plan_id}
                  <a href={resolve('/preventivo/planes/[id]', { id: String(p.plan_id) })}>{p.titulo}</a>
                {:else}{p.titulo}{/if}
                <span class="chapa {ESTADOS[p.estado].tono}">{ESTADOS[p.estado].nombre}</span>
                {#if p.esperando}<span class="chapa aviso">Por aprobar</span>{/if}
                {#if p.cambios}<div class="muted">Cambiaría: {p.cambios}</div>{/if}
              </div>
            </li>
          {/each}
        </ul>
        {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
        {#if gestiona}
          <p class="fila">
            <button class="btn primario" disabled={form.ocupado || !marcados.size}>
              Pasar {marcados.size || ''} a las máquinas
            </button>
            <button
              class="btn sutil"
              type="button"
              onclick={() =>
                filas.filter((x) => x.p.estado !== 'propia' && !x.p.esperando).forEach((x) => marcados.add(x.clave))}
            >
              Marcar los que faltan o llevan lo de antes
            </button>
          </p>
          <p class="muted">No cambia cuándo se hizo por última vez, ni pone en uso un plan parado.</p>
        {/if}
      </form>
    {/if}
  {/if}
{/await}

<style>
  ul {
    list-style: none;
    padding: 0;
    margin: 0;
  }
  li {
    display: flex;
    align-items: start;
    gap: 10px;
    padding: 10px 0;
    border-bottom: 1px solid var(--border);
  }
  li input {
    margin-top: 3px;
  }
  .fila {
    flex-wrap: wrap;
  }
</style>
