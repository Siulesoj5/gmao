<script lang="ts">
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { api, type Esquema, type Respuesta } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal, numero } from '#lib/ui/formato.ts';
  import Correcciones from './Correcciones.svelte';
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
    correcciones,
    yo,
    puedeApuntar,
    puedeCorregir,
    planifica,
    personas = [],
    alCambiar,
  }: {
    ordenId: number;
    partes: Parte[];
    correcciones: Esquema<'Correccion'>[];
    yo: number;
    puedeApuntar: boolean;
    puedeCorregir: boolean;
    planifica: boolean;
    personas?: { id: number; nombre: string }[];
    alCambiar: () => void;
  } = $props();
  let horas = $state<number | null>(null);
  let dia = $state(fechaLocal());
  let comentario = $state('');
  let usuario_id = $state(0);
  const sesion = leerSesion();
  let clase_hora_id = $state(0);
  const clases = $derived(
    puedeApuntar && sesion.tieneModulo('costes')
      ? api('GET', '/api/clases-hora').then((d) => d.clases.filter((x) => !x.retirada))
      : null,
  );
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
          ...(clase_hora_id ? { clase_hora_id } : {}),
        },
      });
      horas = null;
      clase_hora_id = 0;
      comentario = '';
      avisos.hecho(
        'Horas apuntadas',
        () => api('DELETE', '/api/ordenes/{id}/partes/{parte}', { params: { ...params, parte } }),
        recargar,
      );
      recargar();
    });
  }

  // Lo apuntado no se borra: se corrige diciendo por qué, y queda lo que ponía.
  let corrige = $state<{ id: number; horas: number; fecha: string; comentario: string; motivo: string } | null>(null);
  function corregir(quitar: boolean) {
    const x = corrige!;
    void form.run(async () => {
      if (!x.motivo.trim()) throw new Error('Di por qué se corrige');
      await api('PUT', '/api/ordenes/{id}/partes/{parte}', {
        params: { id: ordenId, parte: x.id },
        body: quitar
          ? { quitar, motivo: x.motivo.trim() }
          : { horas: x.horas, fecha: x.fecha, comentario: x.comentario.trim(), motivo: x.motivo.trim() },
      });
      avisos.ok(quitar ? 'Horas quitadas' : 'Horas corregidas');
      corrige = null;
      alCambiar();
    });
  }
  const porAprobar = $derived(partes.filter((p) => !p.aprobado && p.usuario_id !== yo).length);
  const aprobar = () =>
    form.run(async () => {
      await api('POST', '/api/ordenes/{id}/partes/aprobar', { params: { id: ordenId } });
      avisos.ok('Horas dadas por buenas');
      alCambiar();
    });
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
              <td class="num">
                {numero(p.horas)}{#if p.clase}<br /><span class="muted">{p.clase}</span>{/if}
              </td>
              <td>{p.comentario}</td>
              <td>
                {#if p.aprobado}
                  <span class="chapa bien" title={p.aprobado_por ? `Las dio por buenas ${p.aprobado_por}` : undefined}>
                    Dadas por buenas
                  </span>
                {/if}
                {#if puedeCorregir && (planifica || (p.usuario_id === yo && !p.aprobado))}
                  <button
                    class="btn sutil"
                    type="button"
                    disabled={form.ocupado}
                    onclick={() =>
                      (corrige = { id: p.id, horas: p.horas, fecha: p.fecha, comentario: p.comentario, motivo: '' })}
                  >
                    Corregir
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
  {#if corrige}
    <form
      class="corregir"
      onsubmit={(e) => {
        e.preventDefault();
        corregir(false);
      }}
    >
      <strong>Corregir unas horas</strong>
      <div class="fila apuntar">
        <label class="campo">
          <span>Día</span><CampoFecha max={fechaLocal()} required bind:value={corrige.fecha} />
        </label>
        <label class="campo">
          <span>Horas</span>
          <input type="number" min="0.05" max="24" step="any" required bind:value={corrige.horas} />
        </label>
        <label class="campo crece">
          <span>Qué se hizo</span><input maxlength="300" bind:value={corrige.comentario} />
        </label>
      </div>
      <label class="campo">
        <span>Por qué se corrige</span><input required maxlength="300" bind:value={corrige.motivo} />
      </label>
      <div class="fila">
        <button class="btn primario" disabled={form.ocupado}>Guardar</button>
        <button class="btn" type="button" disabled={form.ocupado} onclick={() => corregir(true)}>Quitarlas</button>
        <button class="btn sutil" type="button" onclick={() => (corrige = null)}>Cancelar</button>
      </div>
    </form>
  {/if}
  {#if planifica && puedeCorregir && porAprobar && !corrige}
    <p>
      <button class="btn" type="button" disabled={form.ocupado} onclick={aprobar}>
        Dar por buenas las horas de los demás
      </button>
    </p>
  {/if}
  <Correcciones lista={correcciones} />
  {#if puedeApuntar && !corrige}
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
      {#await clases then l}
        {#if l?.length}
          <label class="campo">
            <span>Son horas</span>
            <select bind:value={clase_hora_id}>
              <option value={0}>Normales</option>
              {#each l as x (x.id)}<option value={x.id}>{x.nombre}</option>{/each}
            </select>
          </label>
        {/if}
      {/await}
      <label class="campo crece">
        <span>Qué hiciste (opcional)</span><input maxlength="300" bind:value={comentario} />
      </label>
      <button class="btn" disabled={form.ocupado}>Apuntar horas</button>
    </form>
  {/if}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
</section>

<style>
  .corregir {
    display: grid;
    gap: 10px;
    margin: 10px 0;
  }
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
