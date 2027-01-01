<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { ESTADOS, tonoEstado, VINCULOS } from './etiquetas.ts';

  /** Las otras órdenes de la misma avería, las averías para las que es esta y las que tienen que ver. */
  type Orden = Respuesta<'/api/ordenes/{id}'>;
  type Vinculo = Respuesta<'/api/ordenes/{id}/vinculos'>['ordenes'][number];
  let { orden, planifica, alCambiar }: { orden: Orden; planifica: boolean; alCambiar: () => void } = $props();
  const params = $derived({ id: orden.id });
  let vez = $state(0);
  const datos = $derived((void vez, api('GET', '/api/ordenes/{id}/vinculos', { params })));
  let abierto = $state(false);
  let tipo = $state<keyof typeof VINCULOS>('diagnostico');
  let cual = $state(0);
  let titulo = $state('');
  let motivo = $state('');
  let frena = $state(true);
  let quitando = $state(0);
  let porque = $state('');
  const form = new EstadoForm();
  const abiertas = $derived(
    abierto
      ? api('GET', '/api/ordenes', { query: { estado: 'abiertas' } }).then((l) =>
          l
            .filter((x) => x.id !== orden.id)
            .sort((x, y) => Number(y.activo_id === orden.activo_id) - Number(x.activo_id === orden.activo_id)),
        )
      : Promise.resolve([]),
  );

  function anadir(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const body = { tipo, frena: frena && tipo !== 'relacionada', motivo: motivo.trim() };
      const { id } = await api('POST', '/api/ordenes/{id}/vinculos', {
        params,
        body: cual ? { ...body, orden_id: cual } : { ...body, titulo: titulo.trim() },
      });
      avisos.ok(cual ? `Unida a la orden ${id}` : `Orden ${id} creada`);
      [abierto, cual, titulo, motivo] = [false, 0, '', ''];
      vez++;
      alCambiar();
    });
  }
  function quitar(e: SubmitEvent, vinculo: number) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/ordenes/{id}/vinculos/{vinculo}/quitar', {
        params: { ...params, vinculo },
        body: { motivo: porque.trim() },
      });
      avisos.ok('Separadas');
      [quitando, porque] = [0, ''];
      vez++;
      alCambiar();
    });
  }
</script>

{#snippet lista(titulo: string, filas: Vinculo[], conTipo: boolean)}
  {#if filas.length}
    <h2>{titulo}</h2>
    <ul>
      {#each filas as x (x.id)}
        <li>
          <a href={resolve('/ordenes/[id]', { id: String(x.orden_id) })}>{x.orden_id} · {x.titulo}</a>
          <span class="chapa {tonoEstado(x.estado)}">{ESTADOS[x.estado]}</span>
          {#if x.frena}<span class="chapa aviso">{conTipo ? 'Hay que cerrarla antes' : 'Espera a esta'}</span>{/if}
          <div class="muted">
            {[x.activo_codigo, x.tipo === 'relacionada' ? '' : VINCULOS[x.tipo], x.motivo].filter(Boolean).join(' · ')}
          </div>
          {#if planifica}
            {#if quitando === x.id}
              <form class="fila" onsubmit={(e) => quitar(e, x.id)}>
                <input
                  required
                  maxlength="500"
                  placeholder="Por qué"
                  aria-label="Por qué se separa"
                  bind:value={porque}
                />
                <button class="btn" disabled={form.ocupado}>Separar</button>
                <button class="btn sutil" type="button" onclick={() => (quitando = 0)}>Cancelar</button>
              </form>
              {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
            {:else if !['cerrada', 'cancelada'].includes(conTipo ? orden.estado : x.estado)}
              <button
                class="btn sutil"
                type="button"
                onclick={() => ([quitando, porque, form.error, abierto] = [x.id, '', '', false])}
              >
                Separar
              </button>
            {/if}
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
{/snippet}

<Cargando promesa={datos}>
  {#snippet children(d)}
    {@render lista('Otras órdenes de esta avería', d.ordenes, true)}
    {@render lista('Esta orden es para', d.averias, false)}
    {@render lista('Tienen que ver', d.relacionadas, false)}
    {#if d.puede_anadir}
      {#if abierto}
        <form class="formulario" onsubmit={anadir}>
          <h2>Otra orden para esta avería</h2>
          <label class="campo">
            <span>Para qué</span>
            <select bind:value={tipo}>
              {#each Object.entries(VINCULOS) as [k, v] (k)}<option value={k}>{v}</option>{/each}
            </select>
          </label>
          <label class="campo">
            <span>Orden</span>
            <select bind:value={cual}>
              <option value={0} disabled={tipo === 'relacionada'}>
                {tipo === 'relacionada' ? 'Elige…' : 'Crear una nueva'}
              </option>
              {#await abiertas then l}
                {#each l.filter((x) => tipo === 'relacionada' || x.estado !== 'aviso') as x (x.id)}
                  <option value={x.id}>{x.id} · {x.activo_codigo} · {x.titulo}</option>
                {/each}
              {/await}
            </select>
          </label>
          {#if !cual && tipo !== 'relacionada'}
            <label class="campo">
              <span>Qué hay que hacer</span>
              <input maxlength="160" placeholder="{VINCULOS[tipo]}: {orden.titulo}" bind:value={titulo} />
            </label>
          {/if}
          <label class="campo">
            <span>Por qué</span>
            <input maxlength="500" placeholder="Añadir" bind:value={motivo} />
          </label>
          {#if tipo !== 'relacionada'}
            <label class="fila">
              <input type="checkbox" bind:checked={frena} /><span class="junto">Hay que cerrarla antes que esta</span>
            </label>
          {/if}
          {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado || (tipo === 'relacionada' && !cual)}>Añadir</button>
            <button class="btn sutil" type="button" onclick={() => (abierto = false)}>Cancelar</button>
          </div>
        </form>
      {:else}
        <p>
          <button class="btn" type="button" onclick={() => ([abierto, form.error, quitando] = [true, '', 0])}>
            Otra orden para esta avería
          </button>
        </p>
      {/if}
    {/if}
  {/snippet}
</Cargando>

<style>
  ul {
    display: grid;
    gap: 10px;
    padding-left: 18px;
  }
  .junto {
    flex: 1;
  }
</style>
