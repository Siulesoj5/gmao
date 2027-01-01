<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import EditorPanel from '#lib/features/inicio/EditorPanel.svelte';
  import Panel from '#lib/features/inicio/Panel.svelte';
  import { loQueVe, type MiPanel, type Pieza } from '#lib/features/inicio/panel.ts';
  import PestanasPanel from '#lib/features/inicio/PestanasPanel.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import SolicitarSoporte from '#lib/features/organizaciones/SolicitarSoporte.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** «Mi resumen»: el panel que ha preparado la organización o el que se ha hecho cada uno. */
  const sesion = leerSesion();
  const yo = sesion.yo!;
  // El personal de soporte sin un acceso autorizado no ve ninguna organización: solo puede pedir acceso.
  const sinAcceso = !yo.organizacion || !sesion.puede('activos.ver');
  const NADA: MiPanel = { organizacion: null, base: [], vistas: [], disponibles: [] };
  let vez = $state(0);
  const panel = $derived((void vez, sinAcceso ? Promise.resolve(NADA) : api('GET', '/api/mi-panel')));

  let editando = $state(false);
  /** El panel propio que se está cambiando; null si se hace uno nuevo. */
  let cual = $state<number | null>(null);
  let nombre = $state('');
  let piezas = $state<Pieza[]>([]);
  let borrar = $state(false);
  const form = new EstadoForm();

  function editar(p: MiPanel, nuevo = false) {
    const v = loQueVe(p);
    cual = nuevo ? null : v.id;
    nombre = cual === null ? (p.vistas.length ? '' : 'Mi panel') : v.nombre;
    piezas = v.piezas.map((x) => ({ ...x }));
    [editando, borrar] = [true, false];
  }
  function hacer(que: () => Promise<unknown>, texto: string) {
    void form.run(async () => {
      await que();
      if (texto) avisos.ok(texto);
      editando = false;
      vez++;
    });
  }
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    const body = { nombre: nombre.trim(), bloques: piezas };
    const id = cual;
    hacer(
      () =>
        id === null
          ? api('POST', '/api/mi-panel/vistas', { body })
          : api('PUT', '/api/mi-panel/vistas/{id}', { params: { id }, body }),
      'Panel guardado',
    );
  }
  const elegir = (vista_id: number | null) => hacer(() => api('PUT', '/api/mi-panel', { body: { vista_id } }), '');
</script>

<PestanasPanel actual="resumen" />
{#if yo.rol === 'soporte' || yo.rol === 'plataforma'}
  <SolicitarSoporte alCambiar={() => window.location.reload()} />
{/if}

<Cargando promesa={panel}>
  {#snippet children(p)}
    {@const v = loQueVe(p)}
    {#if editando}
      <form class="editor" onsubmit={guardar}>
        <h1>{cual === null ? 'Hacer mi panel' : 'Cambiar mi panel'}</h1>
        <p class="muted">Elige qué quieres ver al entrar, en qué orden y a qué ancho. Solo cambia para ti.</p>
        {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
        <label class="nombre">
          Nombre
          <input required maxlength="40" placeholder="Mi panel" bind:value={nombre} />
        </label>
        <EditorPanel bind:piezas disponibles={p.disponibles} />
        <div class="fila">
          <button class="btn primario" disabled={form.ocupado}>Guardar</button>
          <button class="btn sutil" type="button" onclick={() => (editando = false)}>Cancelar</button>
          {#if cual !== null}
            {@const id = cual}
            {#if borrar}
              <button
                class="btn"
                type="button"
                disabled={form.ocupado}
                onclick={() =>
                  hacer(() => api('DELETE', '/api/mi-panel/vistas/{id}', { params: { id } }), 'Panel borrado')}
              >
                Sí, borrarlo y volver al de siempre
              </button>
            {:else}
              <button class="btn sutil" type="button" onclick={() => (borrar = true)}>Borrar este panel</button>
            {/if}
          {/if}
        </div>
        {#if sesion.puede('organizaciones.gestionar')}
          <p class="muted">
            Para preparar el panel de los demás, ve a <a href={resolve('/paneles')}>los paneles de la organización</a>.
          </p>
        {/if}
      </form>
    {:else}
      {#key vez}
        <Panel piezas={v.piezas}>
          {#snippet acciones()}
            {#if p.vistas.length}
              <select
                aria-label="Panel"
                value={v.id ?? 0}
                disabled={form.ocupado}
                onchange={(e) => {
                  const id = Number(e.currentTarget.value);
                  if (id < 0) editar(p, true);
                  else elegir(id || null);
                }}
              >
                <option value={0}>{p.organizacion ?? 'El de siempre'}</option>
                {#each p.vistas as x (x.id)}<option value={x.id}>{x.nombre}</option>{/each}
                <option value={-1}>Hacer otro…</option>
              </select>
            {/if}
            {#if p.disponibles.length}
              <button class="btn" type="button" onclick={() => editar(p)}>
                <Icono nombre="sliders-horizontal" tamano={15} />{v.id === null ? 'Hacer mi panel' : 'Cambiarlo'}
              </button>
            {/if}
          {/snippet}
        </Panel>
      {/key}
    {/if}
  {/snippet}
</Cargando>

<style>
  .editor h1 {
    margin-bottom: 4px;
  }
  .nombre {
    display: grid;
    gap: 4px;
    max-width: 320px;
    margin: 12px 0 8px;
  }
  select {
    max-width: 200px;
  }
</style>
