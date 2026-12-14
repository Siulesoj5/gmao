<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Planes de mantenimiento preventivo, por calendario (cada N días) o por uso (cada N horas de máquina).
   * Cada hora el servidor crea la orden de los planes que tocan; aquí también se puede pedir en el momento.
   */
  const sesion = leerSesion();
  const gestiona = sesion.puede('preventivo.gestionar');
  let version = $state(0);
  const planes = $derived.by(() => {
    void version;
    return api('GET', '/api/planes');
  });
  const activos = api('GET', '/api/activos');

  let nuevo = $state(false);
  let activo_id = $state(0);
  let titulo = $state('');
  let instrucciones = $state('');
  let frecuencia_tipo = $state<'dias' | 'horas'>('dias');
  let frecuencia_valor = $state<number | null>(null);
  const form = new EstadoForm();

  function crear(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/planes', {
        body: {
          activo_id,
          titulo: titulo.trim(),
          instrucciones,
          frecuencia_tipo,
          frecuencia_valor: frecuencia_valor ?? 0,
        },
      });
      avisos.ok('Plan creado');
      nuevo = false;
      titulo = '';
      instrucciones = '';
      version++;
    });
  }

  async function generar() {
    const r = await api('POST', '/api/planes/generar');
    avisos.ok(r.creadas ? `Creadas ${r.creadas} órdenes preventivas` : 'No toca ninguna todavía');
    version++;
  }
</script>

<div class="fila cabeza">
  <h1>Preventivo</h1>
  {#if gestiona}
    <span class="fila">
      <button class="btn" type="button" onclick={generar}>Generar las que tocan</button>
      <button class="btn primario" type="button" onclick={() => (nuevo = !nuevo)}>Nuevo plan</button>
    </span>
  {/if}
</div>

{#if nuevo}
  <form class="panel plan" onsubmit={crear}>
    <div class="rejilla">
      <label class="campo">
        <span>Máquina</span>
        <select required bind:value={activo_id}>
          <option value={0} disabled>Elige…</option>
          {#await activos then lista}
            {#each lista as a (a.id)}<option value={a.id}>{a.codigo} · {a.nombre}</option>{/each}
          {/await}
        </select>
      </label>
      <label class="campo"><span>Tarea</span><input required maxlength="160" bind:value={titulo} /></label>
      <label class="campo">
        <span>Cada</span>
        <span class="fila">
          <input type="number" min="1" required bind:value={frecuencia_valor} />
          <select bind:value={frecuencia_tipo}>
            <option value="dias">días</option>
            <option value="horas">horas de uso</option>
          </select>
        </span>
      </label>
    </div>
    <label class="campo"><span>Instrucciones</span><textarea bind:value={instrucciones}></textarea></label>
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <div><button class="btn primario" disabled={form.ocupado}>Crear plan</button></div>
  </form>
{/if}

<Cargando promesa={planes}>
  {#snippet children(lista)}
    <table>
      <thead>
        <tr><th>Máquina</th><th>Tarea</th><th>Frecuencia</th><th>Última vez</th><th>Próxima</th><th>Estado</th></tr>
      </thead>
      <tbody>
        {#each lista as p (p.id)}
          <tr>
            <td>{p.activo_codigo}</td>
            <td>{p.titulo}</td>
            <td>cada {p.frecuencia_valor} {p.frecuencia_tipo === 'dias' ? 'días' : 'h de uso'}</td>
            <td>{p.frecuencia_tipo === 'dias' ? p.ultima_fecha : `${p.ultimas_horas} h`}</td>
            <td>{p.proxima_fecha ?? `${p.proximas_horas} h (ahora ${p.horas_uso} h)`}</td>
            <td>
              {#if !p.activo}<span class="chapa">Parado</span>
              {:else if p.vencido}<span class="chapa alerta">Toca</span>
              {:else}<span class="chapa bien">Al día</span>{/if}
            </td>
          </tr>
        {:else}
          <tr><td colspan="6" class="muted">No hay planes todavía.</td></tr>
        {/each}
      </tbody>
    </table>
  {/snippet}
</Cargando>

<style>
  .cabeza {
    justify-content: space-between;
  }
  .plan {
    display: grid;
    gap: 12px;
    margin-bottom: 16px;
  }
</style>
