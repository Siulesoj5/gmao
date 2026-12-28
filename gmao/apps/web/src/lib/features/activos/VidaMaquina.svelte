<script lang="ts">
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { ESTADOS_ACTIVO, EVENTOS } from './etiquetas.ts';

  type Activo = Respuesta<'/api/activos/{id}'>;

  /** Lo que le ha pasado a la máquina (traslados, códigos, bajas…), y darla de baja o volver a ponerla en uso. */
  let { activo, puedeEditar, alGuardar }: { activo: Activo; puedeEditar: boolean; alGuardar: () => void } = $props();
  const eventos = $derived(api('GET', '/api/activos/{id}/eventos', { params: { id: activo.id } }));
  const deBaja = $derived(activo.estado === 'baja');

  let abierto = $state(false);
  let pendientes = $state.raw<Respuesta<'/api/activos/{id}/pendientes'> | null>(null);
  let motivo = $state('');
  let destino = $state('');
  let cuando = $state('');
  let loSe = $state(false);
  const form = new EstadoForm();
  const aviso = $derived(
    pendientes && (pendientes.ordenes || pendientes.partes)
      ? [
          pendientes.ordenes && `${pendientes.ordenes} ${pendientes.ordenes === 1 ? 'orden' : 'órdenes'} sin acabar`,
          pendientes.partes &&
            `${pendientes.partes} ${pendientes.partes === 1 ? 'máquina que forma' : 'máquinas que forman'} parte de ella`,
        ]
          .filter(Boolean)
          .join(' y ')
      : '',
  );

  function abrir() {
    void form.run(async () => {
      pendientes = deBaja ? null : await api('GET', '/api/activos/{id}/pendientes', { params: { id: activo.id } });
      [motivo, destino, cuando, loSe] = ['', '', '', false];
      abierto = true;
    });
  }
  function enviar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const params = { id: activo.id };
      const comun = { motivo: motivo.trim(), ...(cuando ? { fecha: cuando } : {}) };
      if (deBaja) await api('POST', '/api/activos/{id}/reactivar', { params, body: comun });
      else
        await api('POST', '/api/activos/{id}/baja', {
          params,
          body: { ...comun, destino: destino.trim(), con_pendientes: loSe },
        });
      avisos.ok(deBaja ? 'Vuelve a estar en uso. Revisa sus planes: siguen parados' : 'Máquina dada de baja');
      abierto = false;
      alGuardar();
    });
  }
  const NOMBRES: Record<string, string> = ESTADOS_ACTIVO;
  const valor = (tipo: string, v: string) => (tipo === 'estado' ? (NOMBRES[v] ?? v) : v) || '—';
</script>

<section>
  <h2>Vida de la máquina <span class="muted sub">· traslados, cambios de código y bajas</span></h2>
  <Cargando promesa={eventos}>
    {#snippet children(lista)}
      {#if lista.length}
        <ol>
          {#each lista as e (e.id)}
            <li>
              <time datetime={e.fecha}>{fecha(e.fecha)}</time>
              <div>
                <strong>{EVENTOS[e.tipo]}</strong>
                {#if e.tipo === 'baja'}
                  <span>· {e.despues}</span>
                {:else if e.antes || e.despues}
                  <span>
                    · {e.tipo === 'alta' ? e.despues : `${valor(e.tipo, e.antes)} → ${valor(e.tipo, e.despues)}`}
                  </span>
                {/if}
                {#if e.motivo}<p>{e.motivo}</p>{/if}
                {#if e.persona}<p class="muted">{e.persona}</p>{/if}
              </div>
            </li>
          {/each}
        </ol>
      {:else}
        <p class="muted">Todavía no hay nada apuntado.</p>
      {/if}
    {/snippet}
  </Cargando>

  {#if puedeEditar && !abierto}
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <button class="btn" type="button" disabled={form.ocupado} onclick={abrir}>
      {deBaja ? 'Volver a ponerla en uso' : 'Dar de baja'}
    </button>
  {:else if abierto}
    <form class="formulario" onsubmit={enviar}>
      {#if deBaja}
        <p>Sus planes de mantenimiento siguen parados: revísalos y pon en uso los que hagan falta.</p>
      {:else}
        <p>
          La máquina y su historial se conservan, pero no se le pueden abrir órdenes.
          {#if pendientes?.planes}Se paran sus planes de mantenimiento ({pendientes.planes}).{/if}
        </p>
        <label class="campo">
          <span><Icono nombre="truck" tamano={16} />Qué se hace con ella</span>
          <input required maxlength="200" placeholder="Venta, desguace, almacén…" bind:value={destino} />
        </label>
      {/if}
      <label class="campo">
        <span><Icono nombre="file-text" tamano={16} />Por qué</span>
        <input required maxlength="300" bind:value={motivo} />
      </label>
      <label class="campo">
        <span><Icono nombre="calendar" tamano={16} />Cuándo</span><CampoFecha bind:value={cuando} />
        <small class="muted">Hoy, si no pones nada.</small>
      </label>
      {#if aviso}
        <label class="fila">
          <input type="checkbox" required bind:checked={loSe} /> Sé que tiene {aviso}
        </label>
      {/if}
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      <div class="fila">
        <button class="btn primario" disabled={form.ocupado}>{deBaja ? 'Ponerla en uso' : 'Dar de baja'}</button>
        <button class="btn sutil" type="button" onclick={() => (abierto = false)}>Cancelar</button>
      </div>
    </form>
  {/if}
</section>

<style>
  .sub {
    font-weight: 400;
    font-size: 15px;
  }
  ol {
    list-style: none;
    padding: 0;
    margin: 0 0 16px;
  }
  li {
    display: grid;
    grid-template-columns: 96px minmax(0, 1fr);
    gap: 12px;
    padding: 10px 0;
    border-bottom: 1px solid var(--border);
    overflow-wrap: anywhere;
  }
  li p {
    margin: 2px 0 0;
  }
</style>
