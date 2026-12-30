<script lang="ts">
  import LotesQueEntran from '#lib/features/almacen/LotesQueEntran.svelte';
  import { loteVacio, paraEnviar } from '#lib/features/almacen/lotes.ts';
  import ControlesDe from '#lib/features/calidad/ControlesDe.svelte';
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import { DESTINOS, type Revision } from '#lib/features/almacen/solicitudes.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaHora, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { cantidadDe } from '#lib/ui/valores-campo.ts';

  /** Lo que ha llegado y hay que mirar antes de usarlo. Hasta que se acepta no cuenta en el almacén. */
  const sesion = leerSesion();
  const decide = sesion.puede('almacen.gestionar');
  let version = $state(0);
  const lista = $derived((void version, api('GET', '/api/almacen/revisiones')));
  const form = new EstadoForm();
  let abierta = $state(0);
  let entran = $state([loteVacio()]);
  let aceptada = $state<number | null>(null);
  let destino = $state<NonNullable<Revision['destino']>>('reponer');
  let comentario = $state('');

  function abrir(r: Revision) {
    [abierta, aceptada, destino, comentario] = [r.id, r.cantidad, 'reponer', ''];
    entran = [loteVacio()];
    form.error = '';
  }
  function decidir(e: SubmitEvent, r: Revision) {
    e.preventDefault();
    void form.run(async () => {
      const mal = (aceptada ?? 0) < r.cantidad;
      await api('POST', '/api/almacen/revisiones/{id}/decision', {
        params: { id: r.id },
        body: {
          aceptada: aceptada ?? 0,
          comentario: comentario.trim(),
          ...(mal ? { destino } : {}),
          ...(aceptada ? paraEnviar(r.control, entran) : {}),
        },
      });
      avisos.ok(aceptada ? `${numero(aceptada)} ${r.unidad} al almacén` : 'No ha entrado nada en el almacén');
      abierta = 0;
      version++;
    });
  }
</script>

{#snippet que(r: Revision)}
  <div class="que">
    <a href={resolve('/almacen/[id]', { id: String(r.repuesto_id) })}>{r.descripcion}</a>
    <span class="muted">
      {r.codigo} · <a href={resolve('/almacen/pedidos/[id]', { id: String(r.pedido_id) })}>Pedido {r.pedido_id}</a>
      de {r.proveedor}
    </span>
  </div>
{/snippet}

<h1>Material por revisar</h1>
<Cargando promesa={lista}>
  {#snippet children(l)}
    {@const faltan = l.filter((r) => !r.decidido)}
    {@const hechas = l.filter((r) => r.decidido)}
    <ul class="lineas">
      {#each faltan as r (r.id)}
        <li>
          {@render que(r)}
          <div>
            <strong>{numero(r.cantidad)} {r.unidad}</strong> para {r.almacen}
            <div class="muted">Llegó el {fechaHora(r.creado)}{r.recibido_por ? ` · ${r.recibido_por}` : ''}</div>
          </div>
          {#if decide && abierta !== r.id}
            <button class="btn" type="button" onclick={() => abrir(r)}>Revisar</button>
          {/if}
          <div class="controles"><ControlesDe revision={r.id} /></div>
          {#if abierta === r.id}
            <form onsubmit={(e) => decidir(e, r)}>
              <label class="corta">
                Cuánto está bien, de {numero(r.cantidad)}
                <input type="number" {...cantidadDe(r.unidad, true)} max={r.cantidad} required bind:value={aceptada} />
              </label>
              {#if aceptada}
                <LotesQueEntran control={r.control} cantidad={aceptada} nombre={r.codigo} bind:lotes={entran} />
              {/if}
              {#if (aceptada ?? 0) < r.cantidad}
                <label>
                  Qué le pasa al resto
                  <input required maxlength="300" placeholder="Golpeado, no es la medida…" bind:value={comentario} />
                </label>
                <label>
                  Qué se hace con ello
                  <select bind:value={destino}>
                    {#each Object.entries(DESTINOS) as [v, n] (v)}<option value={v}>{n}</option>{/each}
                  </select>
                </label>
              {/if}
              {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
              <div class="fila">
                <button class="btn primario" disabled={form.ocupado}>
                  {aceptada === r.cantidad ? 'Está todo bien' : 'Guardar'}
                </button>
                <button class="btn sutil" type="button" onclick={() => (abierta = 0)}>Cancelar</button>
              </div>
            </form>
          {/if}
        </li>
      {:else}<li class="muted">No hay nada por revisar.</li>{/each}
    </ul>
    {#if hechas.length}
      <h2>Ya revisado</h2>
      <ul class="lineas">
        {#each hechas as r (r.id)}
          <li>
            {@render que(r)}
            <div>
              {r.rechazada
                ? `${numero(r.aceptada)} bien y ${numero(r.rechazada)} mal`
                : `${numero(r.aceptada)} ${r.unidad}, todo bien`}
              <div class="muted">
                {r.comentario ? `«${r.comentario}». ` : ''}{r.destino ? `${DESTINOS[r.destino]}. ` : ''}{fechaHora(
                  r.decidido,
                )}{r.decidido_por ? ` · ${r.decidido_por}` : ''}
              </div>
            </div>
          </li>
        {/each}
      </ul>
    {/if}
  {/snippet}
</Cargando>

<style>
  .lineas {
    list-style: none;
    padding: 0;
  }
  .lineas li {
    display: grid;
    grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) auto;
    gap: 8px 20px;
    align-items: center;
    padding: 12px 0;
    border-bottom: 1px solid var(--border);
  }
  .que {
    display: grid;
  }
  .controles {
    grid-column: 1 / -1;
  }
  form {
    display: grid;
    grid-column: 1 / -1;
    gap: 12px;
    max-width: 560px;
    padding: 8px 0;
  }
  label {
    display: grid;
    gap: 4px;
  }
  .corta input {
    width: 120px;
  }
  @media (max-width: 640px) {
    .lineas li {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
