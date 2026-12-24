<script lang="ts">
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal, numero } from '#lib/ui/formato.ts';
  import { conFicha } from '#lib/features/usuarios/ficha-breve.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  type Parte = Respuesta<'/api/ordenes/{id}'>['partes'][number];

  /**
   * Partes de horas: cada persona que trabaja en la orden apunta las suyas (también los ayudantes). La suma es la
   * mano de obra de la orden y lo que cuenta en los costes.
   */
  let {
    ordenId,
    partes,
    yo,
    puedeApuntar,
    planifica,
    personas = [],
    alCambiar,
  }: {
    ordenId: number;
    partes: Parte[];
    yo: number;
    puedeApuntar: boolean;
    planifica: boolean;
    personas?: { id: number; nombre: string }[];
    alCambiar: () => void;
  } = $props();
  let horas = $state<number | null>(null);
  let dia = $state(fechaLocal());
  let comentario = $state('');
  let usuario_id = $state(0);
  const form = new EstadoForm();
  const total = $derived(partes.reduce((s, p) => s + p.horas, 0));

  function apuntar(e: SubmitEvent) {
    e.preventDefault();
    const params = { id: ordenId };
    const recargar = alCambiar;
    void form.run(async () => {
      const { id: parte } = await api('POST', '/api/ordenes/{id}/partes', {
        params,
        body: {
          horas: horas ?? 0,
          fecha: dia,
          ...(comentario.trim() ? { comentario: comentario.trim() } : {}),
          ...(usuario_id ? { usuario_id } : {}),
        },
      });
      horas = null;
      comentario = '';
      avisos.hecho(
        'Horas apuntadas',
        () => api('DELETE', '/api/ordenes/{id}/partes/{parte}', { params: { ...params, parte } }),
        recargar,
      );
      recargar();
    });
  }
  function borrar(p: Parte) {
    const params = { id: ordenId };
    const recargar = alCambiar;
    const antes = { usuario_id: p.usuario_id, fecha: p.fecha, horas: p.horas, comentario: p.comentario };
    void form.run(async () => {
      await api('DELETE', '/api/ordenes/{id}/partes/{parte}', { params: { ...params, parte: p.id } });
      avisos.hecho(
        'Parte de horas borrado',
        () => api('POST', '/api/ordenes/{id}/partes', { params, body: antes }),
        recargar,
      );
      recargar();
    });
  }
</script>

<section>
  <h2>Horas de trabajo <span class="muted">({numero(total)} h)</span></h2>
  {#if partes.length}
    <div class="tabla-ancha">
      <table>
        <thead><tr><th>Día</th><th>Quién</th><th class="num">Horas</th><th>Qué</th><th></th></tr></thead>
        <tbody>
          {#each partes as p (p.id)}
            <tr>
              <td>{fecha(p.fecha)}</td>
              <td><span {...conFicha(p.usuario_id, p.usuario)}>{p.usuario}</span></td>
              <td class="num">{numero(p.horas)}</td>
              <td>{p.comentario}</td>
              <td>
                {#if puedeApuntar && (planifica || p.usuario_id === yo)}
                  <button class="btn sutil" type="button" disabled={form.ocupado} onclick={() => borrar(p)}>
                    Borrar
                  </button>
                {/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {:else}
    <p class="muted">Nadie ha apuntado horas todavía. Si no se apuntan, al cerrar se escriben las horas totales.</p>
  {/if}
  {#if puedeApuntar}
    <form class="fila apuntar" onsubmit={apuntar}>
      {#if planifica && personas.length}
        <label class="campo">
          <span>Quién</span>
          <select bind:value={usuario_id}>
            <option value={0}>Yo</option>
            {#each personas.filter((p) => p.id !== yo) as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
          </select>
        </label>
      {/if}
      <label class="campo"><span>Día</span><CampoFecha max={fechaLocal()} required bind:value={dia} /></label>
      <label class="campo">
        <span>Horas</span><input type="number" min="0.25" max="24" step="0.25" required bind:value={horas} />
      </label>
      <label class="campo crece">
        <span>Qué hiciste (opcional)</span><input maxlength="300" bind:value={comentario} />
      </label>
      <button class="btn" disabled={form.ocupado}>Apuntar horas</button>
    </form>
  {/if}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
</section>

<style>
  .apuntar {
    align-items: end;
    flex-wrap: wrap;
    margin-top: 8px;
  }
  .apuntar input[type='number'] {
    width: 90px;
  }
  .crece {
    flex: 1 1 200px;
  }
</style>
