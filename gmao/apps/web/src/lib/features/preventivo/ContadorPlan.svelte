<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal, numero, sumarDias } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Si el plan también toca al llegar a unos kilómetros, ciclos o piezas. */
  let {
    plan,
    activo,
    gestiona,
    alCambiar,
  }: { plan: number; activo: number; gestiona: boolean; alCambiar: () => void } = $props();
  const yo = leerSesion().yo?.id;
  const params = $derived({ id: plan });
  let version = $state(0);
  const datos = $derived((void version, api('GET', '/api/planes/{id}/contador', { params })));
  let abierto = $state(false);
  let contador_id = $state(0);
  let cada = $state<number | null>(null);
  let ultimo = $state<number | null>(null);
  const form = new EstadoForm();
  const hecho = (texto: string) => {
    avisos.ok(texto);
    abierto = false;
    version++;
    alCambiar();
  };
  const poner = (id: number | null) =>
    form.run(async () => {
      const r = await api('PUT', '/api/planes/{id}/contador', {
        params,
        body: id === null ? { contador_id: null } : { contador_id: id, cada: cada ?? 0, ultimo },
      });
      hecho(r.por_aprobar ? 'Falta que lo apruebe otra persona' : 'Guardado');
    });
  const aprobar = () =>
    form.run(async () => {
      await api('POST', '/api/planes/{id}/contador/aprobar', { params });
      hecho('Aprobado');
    });
  /** El día en que llegará, al ritmo que lleva. */
  const llegara = (falta: number, al_dia: number | null | undefined) =>
    al_dia && falta > 0 && falta / al_dia < 3650 ? sumarDias(fechaLocal(), Math.ceil(falta / al_dia)) : null;
</script>

<Cargando promesa={datos}>
  {#snippet children(d)}
    {@const p = d.puesto}
    {#if p || (gestiona && d.contadores.length)}
      <h2>Por contador</h2>
      {#if p}
        {@const falta = p.ultimo + p.cada - p.valor}
        {@const dia = llegara(falta, d.contadores.find((x) => x.id === p.contador_id)?.al_dia)}
        <p>
          También cada <strong>{numero(p.cada)} {p.unidad}</strong> ({p.nombre}), lo que llegue antes.
          {#if !p.vale}
            <span class="chapa alerta">Es de otra máquina: elige uno de esta</span>
          {:else if !p.aprobado}
            <span class="chapa aviso">Sin aprobar: todavía no cuenta</span>
          {:else if falta <= 0}
            <span class="chapa alerta">Ya ha llegado</span>
          {:else}
            <span class="muted">Faltan {numero(falta)} {p.unidad}{dia ? `, hacia el ${fecha(dia)}` : ''}.</span>
          {/if}
        </p>
      {/if}
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      {#if abierto}
        <form
          class="formulario"
          onsubmit={(e) => {
            e.preventDefault();
            void poner(contador_id);
          }}
        >
          <label class="campo">
            <span>Contador</span>
            <select bind:value={contador_id}>
              {#each d.contadores as x (x.id)}
                <option value={x.id}>{x.nombre}: lleva {numero(x.valor)} {x.unidad}</option>
              {/each}
            </select>
          </label>
          <label class="campo">
            <span>Toca cada</span><input type="number" min="0.01" step="any" required bind:value={cada} />
          </label>
          <label class="campo">
            <span>Cuánto llevaba la última vez</span>
            <input type="number" min="0" step="any" placeholder="Lo que lleva ahora" bind:value={ultimo} />
          </label>
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado || !contador_id}>Guardar</button>
            <button class="btn sutil" type="button" onclick={() => (abierto = false)}>Cancelar</button>
          </div>
        </form>
      {:else if gestiona}
        <p class="fila">
          {#if p && !p.aprobado && p.pedido_por !== yo}
            <button class="btn primario" type="button" disabled={form.ocupado} onclick={aprobar}>Aprobar</button>
          {/if}
          {#if d.contadores.length}
            <button
              class="btn"
              type="button"
              onclick={() => {
                const suyo = p?.vale ? p : null;
                [contador_id, cada, ultimo] = [
                  ...([suyo?.contador_id ?? d.contadores[0]!.id, p?.cada ?? null, suyo?.ultimo ?? null] as const),
                ];
                [abierto, form.error] = [true, ''];
              }}
            >
              {p ? 'Cambiar' : 'Que toque también por un contador'}
            </button>
          {/if}
          {#if p}
            <button class="btn sutil" type="button" disabled={form.ocupado} onclick={() => poner(null)}>Quitar</button>
            <a class="btn sutil" href={resolve('/activos/[id]', { id: String(activo) })}>Ver la máquina</a>
          {/if}
        </p>
      {/if}
    {/if}
  {/snippet}
</Cargando>
