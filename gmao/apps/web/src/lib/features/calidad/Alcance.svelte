<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { ESTADOS, type Ficha, RELACIONES, TIPOS_ALCANCE } from './vista.ts';

  /** A qué más le puede pasar lo mismo, si ya se ha mirado, y las no conformidades que tienen que ver. */
  let { ficha: x, alCambiar }: { ficha: Ficha; alCambiar: () => void } = $props();
  type Linea = Ficha['lista'][number];
  const sesion = leerSesion();
  const abierta = $derived(x.estado === 'abierta');
  const puede = $derived(abierta && x.puede_cambiar);
  const mira = $derived(abierta && (x.puede_cambiar || sesion.puede('ordenes.ejecutar')));
  let anadiendo = $state(false);
  let tipo = $state<keyof typeof TIPOS_ALCANCE>('maquina');
  let de_id = $state(0);
  let texto = $state('');
  let viendo = $state<number | null>(null);
  let nota = $state('');
  const form = new EstadoForm();
  const params = $derived({ id: x.id });
  const opciones = $derived(anadiendo ? cargar(tipo) : null);

  async function cargar(de: keyof typeof TIPOS_ALCANCE): Promise<{ id: number; nombre: string }[]> {
    if (de === 'maquina')
      return (await api('GET', '/api/activos'))
        .filter((a) => a.id !== x.activo_id)
        .map((a) => ({ id: a.id, nombre: `${a.codigo} · ${a.nombre}` }));
    if (de === 'aparato')
      return (await api('GET', '/api/instrumentos')).map((i) => ({ id: i.id, nombre: `${i.codigo} · ${i.nombre}` }));
    if (de === 'relacionada')
      return (await api('GET', '/api/no-conformidades'))
        .filter((n) => n.id !== x.id)
        .map((n) => ({ id: n.id, nombre: `${n.id} · ${n.titulo}` }));
    return [];
  }
  const anadir = (body: { iguales: true } | { tipo: typeof tipo; de_id: number | null; texto: string }) =>
    form.run(async () => {
      const { anadidas } = await api('POST', '/api/no-conformidades/{id}/alcance', { params, body });
      avisos.ok(anadidas === 1 ? 'Añadida' : `Añadidas ${anadidas}`);
      [anadiendo, de_id, texto] = [false, 0, ''];
      alCambiar();
    });
  const decir = (z: Linea, resultado: Linea['resultado'], ver = '') =>
    form.run(async () => {
      await api('PUT', '/api/no-conformidades/{id}/alcance/{linea}', {
        params: { id: x.id, linea: z.id },
        body: { resultado, nota: ver },
      });
      [viendo, nota] = [null, ''];
      alCambiar();
    });
  const quitar = (linea: number) =>
    form.run(async () => {
      await api('DELETE', '/api/no-conformidades/{id}/alcance/{linea}', { params: { id: x.id, linea } });
      alCambiar();
    });
  const enlace = (z: Linea) =>
    z.de_id === null
      ? null
      : z.tipo === 'maquina'
        ? resolve('/activos/[id]', { id: String(z.de_id) })
        : z.tipo === 'orden'
          ? resolve('/ordenes/[id]', { id: String(z.de_id) })
          : resolve('/instrumentos/[id]', { id: String(z.de_id) });
</script>

<h2>A qué más le puede pasar</h2>
{#if x.lista.length}
  <ul class="lista">
    {#each x.lista as z (z.id)}
      {@const a = enlace(z)}
      <li>
        <div class="linea">
          <span>
            <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- ya viene resuelto de `enlace` -->
            {#if a}<a href={a}>{z.nombre}</a>{:else}{z.nombre}{/if}
          </span>
          {#if z.resultado === 'bien'}<span class="chapa bien">Está bien</span>
          {:else if z.resultado}<span class="chapa alerta">Le pasa lo mismo</span>
          {:else}<span class="chapa aviso">Sin mirar</span>{/if}
        </div>
        {#if z.nota}<div>{z.nota}</div>{/if}
        {#if z.revisado}<div class="muted">
            {z.revisado_por ?? 'Alguien que ya no está'}, {fechaHora(z.revisado)}
          </div>{/if}
        {#if viendo === z.id}
          <form
            onsubmit={(e) => {
              e.preventDefault();
              void decir(z, 'afectado', nota);
            }}
          >
            <label>Qué se ha visto <input required maxlength="500" bind:value={nota} /></label>
            <div class="fila">
              <button class="btn primario" disabled={form.ocupado}>Guardar</button>
              <button class="btn sutil" type="button" onclick={() => (viendo = null)}>Cancelar</button>
            </div>
          </form>
        {:else if mira}
          <div class="fila">
            {#if z.resultado}
              <button class="btn sutil" type="button" disabled={form.ocupado} onclick={() => decir(z, null)}>
                Volver a mirarlo
              </button>
            {:else}
              <button class="btn" type="button" disabled={form.ocupado} onclick={() => decir(z, 'bien')}>
                Está bien
              </button>
              <button class="btn" type="button" onclick={() => ([viendo, nota] = [z.id, ''])}>Le pasa lo mismo</button>
              {#if puede}
                <button class="btn sutil" type="button" disabled={form.ocupado} onclick={() => quitar(z.id)}>
                  Quitar
                </button>
              {/if}
            {/if}
          </div>
        {/if}
      </li>
    {/each}
  </ul>
{:else}<p class="muted">Nada en la lista. Apunta aquí las máquinas, trabajos o lotes que haya que mirar.</p>{/if}

{#if anadiendo}
  <form
    onsubmit={(e) => {
      e.preventDefault();
      void anadir({ tipo, de_id: tipo === 'lote' ? null : de_id, texto });
    }}
  >
    <label>
      Qué es
      <select bind:value={tipo} onchange={() => (de_id = 0)}>
        {#each Object.entries(TIPOS_ALCANCE) as [v, n] (v)}<option value={v}>{n}</option>{/each}
      </select>
    </label>
    {#if tipo === 'lote'}
      <label>
        Cuál <input required maxlength="200" placeholder="Lote 2407, piezas del turno de noche" bind:value={texto} />
      </label>
    {:else if tipo === 'orden'}
      <label>
        Número de la orden <input
          required
          type="number"
          min="1"
          bind:value={() => de_id || '', (v) => (de_id = Number(v))}
        />
      </label>
    {:else}
      <label>
        Cuál
        <select required bind:value={de_id}>
          <option value={0} disabled>Elige</option>
          {#await opciones then l}{#each l ?? [] as o (o.id)}<option value={o.id}>{o.nombre}</option>{/each}{/await}
        </select>
      </label>
    {/if}
    <div class="fila">
      <button class="btn primario" disabled={form.ocupado || (tipo !== 'lote' && !de_id)}>Añadir</button>
      <button class="btn sutil" type="button" onclick={() => (anadiendo = false)}>Cancelar</button>
    </div>
  </form>
{:else if puede}
  <div class="fila">
    <button class="btn" type="button" onclick={() => (anadiendo = true)}>Añadir</button>
    {#if x.activo_id}
      <button class="btn sutil" type="button" disabled={form.ocupado} onclick={() => anadir({ iguales: true })}>
        Añadir las máquinas del mismo modelo
      </button>
    {/if}
  </div>
{/if}
{#if form.error}<p class="error" role="alert">{form.error}</p>{/if}

{#if x.otras.length}
  <h2>Otras que tienen que ver</h2>
  <ul class="lista">
    {#each x.otras as o (o.id)}
      <li class="linea">
        <span>
          <a href={resolve('/no-conformidades/[id]', { id: String(o.id) })}>{o.referencia} · {o.titulo}</a>
          <span class="muted">{RELACIONES[o.relacion]}, {fecha(o.detectada)}</span>
        </span>
        <span class="chapa {ESTADOS[o.estado].tono}">{ESTADOS[o.estado].nombre}</span>
        {#if o.linea && puede}
          <button class="btn sutil" type="button" disabled={form.ocupado} onclick={() => o.linea && quitar(o.linea)}>
            Quitar
          </button>
        {/if}
      </li>
    {/each}
  </ul>
{/if}

<style>
  .lista {
    display: grid;
    gap: 8px;
    max-width: 760px;
    margin: 0 0 12px;
    padding: 0;
    list-style: none;
  }
  .lista li {
    padding: 10px 14px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--hoja);
  }
  .linea {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .lista .fila {
    margin-top: 8px;
  }
  form {
    display: grid;
    gap: 12px;
    max-width: 560px;
    margin: 12px 0;
  }
  label {
    display: grid;
    gap: 4px;
  }
</style>
