<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import Criterio from '#lib/features/autoevaluacion/Criterio.svelte';
  import FormAutoevaluacion from '#lib/features/autoevaluacion/FormAutoevaluacion.svelte';
  import { cambio, ESTADOS, type FichaAutoevaluacion } from '#lib/features/autoevaluacion/vista.ts';
  import Acciones from '#lib/features/calidad/Acciones.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Una autoevaluación: primero cada uno, luego entre todos, y lo que sale de ahí. */
  const params = $derived({ id: Number(page.params.id) });
  let ficha = $state.raw<FichaAutoevaluacion | null>(null);
  let cambiando = $state(false);
  let quitando = $state(false);
  const form = new EstadoForm();
  const leer = async () => {
    ficha = await api('GET', '/api/autoevaluaciones/{id}', { params });
  };
  const carga = $derived((void params, leer()));
  const estado = (accion: 'juntar' | 'cerrar' | 'volver' | 'descartar') =>
    form.run(async () => {
      await api('POST', '/api/autoevaluaciones/{id}/estado', { params, body: { accion } });
      avisos.ok('Hecho');
      if (accion === 'descartar') await goto(resolve('/autoevaluacion'));
      else await leer();
    });
</script>

<p><a href={resolve('/autoevaluacion')}>← Autoevaluación</a></p>
<Cargando promesa={carga}>
  {#if ficha && cambiando}
    <h1>Cambiar</h1>
    <FormAutoevaluacion
      inicial={ficha}
      alGuardar={() => {
        cambiando = false;
        void leer();
      }}
      alCancelar={() => (cambiando = false)}
    />
  {:else if ficha}
    {@const x = ficha}
    <h1>{x.titulo}</h1>
    <p><span class="chapa {ESTADOS[x.estado].tono}">{ESTADOS[x.estado].nombre}</span></p>
    <p class="muted">
      {[
        `${x.modelo}${x.version ? `, versión ${x.version}` : ''}`,
        x.responsable && `la lleva ${x.responsable}`,
        x.cerrada
          ? `la terminó ${x.cerrada_por ?? 'alguien'} el ${fecha(x.cerrada)}`
          : x.fecha_limite && `para el ${fecha(x.fecha_limite)}`,
      ]
        .filter(Boolean)
        .join('; ')}.
    </p>
    {#if x.alcance}<p>{x.alcance}</p>{/if}
    {#if x.puntos !== null}
      <p class="total">
        {x.puntos.toLocaleString('es')} <span class="muted">puntos de {x.maximo}</span>
      </p>
      {#if x.antes && x.antes.puntos !== null}
        <p class="muted">
          {#if x.antes.maximo === x.maximo}Son {cambio(x.puntos, x.antes.puntos)},
          {:else}La anterior tuvo {x.antes.puntos.toLocaleString('es')} de {x.antes.maximo}, con otros pesos:
          {/if}
          <a href={resolve('/autoevaluacion/[id]', { id: String(x.antes.id) })}>{x.antes.titulo}</a>.
        </p>
      {/if}
    {/if}
    {#if x.estado === 'abierta'}
      <p class="muted">Pon tus notas sin mirar las de nadie. Se ven todas cuando se juntan.</p>
    {/if}
    {#if x.falta.length}<p class="aviso">Para seguir falta {x.falta.join(' y ')}.</p>{/if}
    {#if x.puede_planificar}
      <div class="fila">
        {#if quitando}
          <span>¿Quitarla? Se pierden las notas de todos.</span>
          <button class="btn peligro" type="button" disabled={form.ocupado} onclick={() => void estado('descartar')}>
            Sí, quitarla
          </button>
          <button class="btn sutil" type="button" onclick={() => (quitando = false)}>No</button>
        {:else}
          {#if x.estado !== 'cerrada'}
            <button
              class="btn"
              type="button"
              disabled={form.ocupado || x.falta.length > 0}
              onclick={() => void estado(x.estado === 'abierta' ? 'juntar' : 'cerrar')}
            >
              {x.estado === 'abierta' ? 'Juntar las notas' : 'Terminar'}
            </button>
          {/if}
          {#if x.estado !== 'abierta'}
            <button class="btn sutil" type="button" disabled={form.ocupado} onclick={() => void estado('volver')}>
              {x.estado === 'cerrada' ? 'Volver a abrirla' : 'Que se siga puntuando'}
            </button>
          {/if}
          {#if x.estado !== 'cerrada'}
            <button class="btn sutil" type="button" onclick={() => (cambiando = true)}>Cambiar</button>
            <button class="btn sutil" type="button" onclick={() => (quitando = true)}>Quitar</button>
          {/if}
        {/if}
      </div>
    {/if}
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}

    <h2>Criterios, de 0 a 100</h2>
    {#each x.criterios as k (k.codigo)}
      <Criterio ficha={x} criterio={k} alGuardar={() => void leer()} />
    {/each}

    {#if x.estado !== 'abierta'}
      <h2>Lo que se va a hacer</h2>
      {#key x}
        <Acciones
          acciones={x.acciones}
          de={{ autoevaluacion_id: x.id }}
          abierto={x.puede_planificar}
          puede={x.puede_planificar}
          alCambiar={() => void leer()}
        />
      {/key}
    {/if}
  {/if}
</Cargando>

<style>
  .total {
    margin: 0;
    font-size: 28px;
    font-weight: 600;
  }
  .total .muted {
    font-size: 15px;
    font-weight: 400;
  }
</style>
