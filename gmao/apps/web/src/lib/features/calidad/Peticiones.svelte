<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { ESTADOS_PETICION, type Ficha, type Peticion, PETICIONES } from './vista.ts';

  /** Lo que se pide a otros por una no conformidad y lo que contestan. */
  let { ficha: x, alCambiar }: { ficha: Ficha; alCambiar: () => void } = $props();
  const sesion = leerSesion();
  const abierta = $derived(x.estado === 'abierta');
  const puede = $derived(abierta && (x.puede_cambiar || sesion.puede('ordenes.ejecutar')));
  // Lo urgente lo pide cualquiera que trabaje en ello.
  const clases = $derived(
    (Object.keys(PETICIONES) as Peticion['clase'][]).filter((k) => x.puede_cambiar || k === 'parar' || k === 'apartar'),
  );
  let pidiendo = $state(false);
  let clase = $state<Peticion['clase']>('parar');
  let texto = $state('');
  let activo_id = $state(0);
  let negando = $state<number | null>(null);
  let respuesta = $state('');
  const deMaquina = $derived(clase === 'parar' || clase === 'orden');
  const maquinas = $derived(pidiendo ? api('GET', '/api/activos') : null);
  const form = new EstadoForm();

  const abrir = () => ([pidiendo, clase, texto, activo_id] = [true, 'parar', '', x.activo_id ?? 0]);
  const pedir = (e: SubmitEvent) => {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/no-conformidades/{id}/peticiones', {
        params: { id: x.id },
        body: { clase, texto: texto.trim(), activo_id: deMaquina ? activo_id || null : null },
      });
      avisos.ok('Pedido');
      pidiendo = false;
      alCambiar();
    });
  };
  const contestar = (z: Peticion, estado: 'hecha' | 'rechazada' | 'retirada') =>
    form.run(async () => {
      await api('PUT', '/api/no-conformidades/{id}/peticiones/{peticion}', {
        params: { id: x.id, peticion: z.id },
        body: { estado, respuesta: estado === 'rechazada' ? respuesta.trim() : '' },
      });
      avisos.ok(estado === 'hecha' && z.clase === 'orden' ? 'Orden creada' : 'Guardado');
      [negando, respuesta] = [null, ''];
      alCambiar();
    });
</script>

<h2>Lo que se pide a otros</h2>
{#if x.peticiones.length}
  <ul class="lista">
    {#each x.peticiones as z (z.id)}
      <li>
        <div class="linea">
          <strong>
            {PETICIONES[z.clase].nombre}
            {#if z.activo_id}
              <a href={resolve('/activos/[id]', { id: String(z.activo_id) })}>{z.activo_codigo}</a>
            {/if}
          </strong>
          <span class="chapa {ESTADOS_PETICION[z.estado].tono}">{ESTADOS_PETICION[z.estado].nombre}</span>
        </div>
        <div>{z.texto}</div>
        <div class="muted">Lo pide {z.pedida_por ?? 'alguien que ya no está'}, {fechaHora(z.pedida)}</div>
        {#if z.contestada}
          <div>
            {#if z.respuesta}{z.respuesta}{/if}
            {#if z.orden_id}<a href={resolve('/ordenes/[id]', { id: String(z.orden_id) })}>Orden {z.orden_id}</a>{/if}
            <span class="muted">{z.contestada_por ?? 'Alguien que ya no está'}, {fechaHora(z.contestada)}</span>
          </div>
        {/if}
        {#if negando === z.id}
          <form
            onsubmit={(e) => {
              e.preventDefault();
              void contestar(z, 'rechazada');
            }}
          >
            <label>Por qué no <input required maxlength="500" bind:value={respuesta} /></label>
            <div class="fila">
              <button class="btn primario" disabled={form.ocupado}>Guardar</button>
              <button class="btn sutil" type="button" onclick={() => (negando = null)}>Cancelar</button>
            </div>
          </form>
        {:else if z.puede_contestar || z.puede_retirar}
          <div class="fila">
            {#if z.puede_contestar}
              <button class="btn" type="button" disabled={form.ocupado} onclick={() => contestar(z, 'hecha')}>
                {z.clase === 'orden' ? 'Crear la orden' : 'Ya está hecho'}
              </button>
              <button class="btn sutil" type="button" onclick={() => ([negando, respuesta] = [z.id, ''])}>
                No se va a hacer
              </button>
            {/if}
            {#if z.puede_retirar}
              <button class="btn sutil" type="button" disabled={form.ocupado} onclick={() => contestar(z, 'retirada')}>
                Ya no hace falta
              </button>
            {/if}
          </div>
        {/if}
      </li>
    {/each}
  </ul>
{:else}<p class="muted">Nada. Pide aquí que paren la máquina, aparten material o revisen un procedimiento.</p>{/if}

{#if pidiendo}
  <form onsubmit={pedir}>
    <label>
      Qué hace falta
      <select bind:value={clase}>
        {#each clases as k (k)}<option value={k}>{PETICIONES[k].nombre}</option>{/each}
      </select>
      <small class="muted">Le llega a {PETICIONES[clase].quien}.</small>
    </label>
    {#if deMaquina}
      <label>
        Máquina
        <select required bind:value={activo_id}>
          <option value={0} disabled>Elige</option>
          {#await maquinas then l}{#each l ?? [] as a (a.id)}<option value={a.id}>
                {a.codigo} · {a.nombre}
              </option>{/each}{/await}
        </select>
      </label>
    {/if}
    <label>
      Detalle <input required maxlength="500" placeholder={PETICIONES[clase].ejemplo} bind:value={texto} />
    </label>
    <div class="fila">
      <button class="btn primario" disabled={form.ocupado || (deMaquina && !activo_id)}>Pedir</button>
      <button class="btn sutil" type="button" onclick={() => (pidiendo = false)}>Cancelar</button>
    </div>
  </form>
{:else if puede}
  <button class="btn" type="button" onclick={abrir}>Pedir algo</button>
{/if}
{#if form.error}<p class="error" role="alert">{form.error}</p>{/if}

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
