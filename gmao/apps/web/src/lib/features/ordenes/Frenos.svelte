<script lang="ts">
  import { untrack } from 'svelte';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { QUE_FRENA } from '#lib/features/plan/cambio.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { fechaCorta } from './etiquetas.ts';

  /** Lo que impide hacer la orden y las veces que ha cambiado de día. */
  let { orden, alCambiar }: { orden: Respuesta<'/api/ordenes/{id}'>; alCambiar: () => void } = $props();
  const sesion = leerSesion();
  // Quien lo usa lo monta de nuevo cuando cambia la orden.
  const params = untrack(() => ({ id: orden.id }));
  const datos = api('GET', '/api/ordenes/{id}/fechas', { params }).catch(() => null);
  let nuevo = $state(false);
  let que = $state<keyof typeof QUE_FRENA>('material');
  let detalle = $state('');
  let responsable_id = $state<number | null>(null);
  let previsto = $state('');
  const personas = $derived(
    nuevo && sesion.puede('ordenes.planificar') ? api('GET', '/api/asignables').catch(() => []) : [],
  );
  const form = new EstadoForm();
  const apuntar = () =>
    form.run(async () => {
      await api('POST', '/api/ordenes/{id}/frenos', {
        params,
        body: { que, detalle: detalle.trim(), responsable_id, previsto: previsto || null },
      });
      avisos.ok('Apuntado');
      alCambiar();
    });
  const resolver = (freno: number) =>
    form.run(async () => {
      await api('POST', '/api/ordenes/{id}/frenos/{freno}/resolver', { params: { ...params, freno } });
      avisos.ok('Resuelto');
      alCambiar();
    });
  const dia = (f: string | null) => (f ? `el ${fecha(f)}` : 'sin día');
</script>

{#await datos then d}
  {#if d && (d.puede_frenar || d.frenos.length || d.cambios.length)}
    <section>
      {#each d.frenos as f (f.id)}
        <p class:muted={f.resuelto}>
          <span class="chapa {f.resuelto ? 'gris' : 'aviso'}">{f.resuelto ? 'Resuelto' : QUE_FRENA[f.que]}</span>
          {f.detalle}.
          {f.responsable ? `Lo mueve ${f.responsable}` : 'No lo lleva nadie'}{f.previsto
            ? `, para el ${fecha(f.previsto)}`
            : ''}.
          {#if !f.resuelto && d.puede_frenar}
            <button class="btn sutil peq" type="button" disabled={form.ocupado} onclick={() => void resolver(f.id)}>
              Ya está
            </button>
          {/if}
        </p>
      {/each}
      {#if d.puede_frenar}
        {#if nuevo}
          <form
            class="formulario"
            onsubmit={(e) => {
              e.preventDefault();
              void apuntar();
            }}
          >
            <label class="campo">
              <span>Qué falta</span>
              <select bind:value={que}>
                {#each Object.entries(QUE_FRENA) as [v, n] (v)}<option value={v}>{n}</option>{/each}
              </select>
            </label>
            <label class="campo">
              <span>Qué pasa</span>
              <input required maxlength="300" placeholder="Añadir" bind:value={detalle} />
            </label>
            {#await personas then lista}
              {#if lista.length}
                <label class="campo">
                  <span>Quién lo mueve</span>
                  <select bind:value={responsable_id}>
                    <option value={null}>Nadie todavía</option>
                    {#each lista as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
                  </select>
                </label>
              {/if}
            {/await}
            <label class="campo"><span>Para cuándo</span><CampoFecha bind:value={previsto} /></label>
            <div class="fila">
              <button class="btn primario" disabled={form.ocupado}>Guardar</button>
              <button class="btn" type="button" onclick={() => (nuevo = false)}>Cancelar</button>
            </div>
          </form>
        {:else}
          <button class="btn" type="button" onclick={() => (nuevo = true)}>Apuntar que algo impide hacerla</button>
        {/if}
      {/if}
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      {#if d.cambios.length}
        <details>
          <summary>
            Ha cambiado de día o de persona {d.cambios.length === 1 ? '1 vez' : `${d.cambios.length} veces`}
          </summary>
          <ul>
            {#each d.cambios as x (x.id)}
              <li>
                {#if x.de !== x.a}Estaba {dia(x.de)} y pasó a estar {dia(x.a)}.{/if}
                {#if x.de_persona !== x.a_persona}
                  De {x.de_persona ?? 'nadie'} a {x.a_persona ?? 'nadie'}.
                {/if}
                {x.motivo ? `${x.motivo}.` : ''}
                {x.nota}
                <span class="muted">{x.usuario ?? 'Alguien'}, {fechaCorta(x.creado)}</span>
              </li>
            {/each}
          </ul>
        </details>
      {/if}
    </section>
  {/if}
{/await}

<style>
  section {
    max-width: 760px;
    margin: 16px 0;
  }
  summary {
    cursor: pointer;
  }
  .fila {
    display: flex;
    gap: 10px;
  }
</style>
