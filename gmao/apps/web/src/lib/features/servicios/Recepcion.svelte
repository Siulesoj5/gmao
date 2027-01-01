<script lang="ts">
  import { untrack } from 'svelte';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaHora, fechaLocal } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { RESULTADOS, type Servicios } from './vista.ts';

  /** Qué tiene que cumplir el trabajo del proveedor y cada vez que se ha mirado cómo ha quedado. */
  let {
    orden,
    criterios,
    recepciones,
    puede,
    alCambiar,
  }: {
    orden: Respuesta<'/api/ordenes/{id}'>;
    criterios: string;
    recepciones: Servicios['recepciones'];
    puede: boolean;
    alCambiar: () => void;
  } = $props();
  const id = untrack(() => orden.id);
  const terminada = $derived(['terminada', 'cerrada', 'cancelada'].includes(orden.estado));
  let abierto = $state<'criterios' | 'recepcion' | null>(null);
  let pedido = $state(untrack(() => criterios));
  let resultado = $state<keyof typeof RESULTADOS>('todo');
  let comprobado = $state('');
  let falta = $state('');
  let antes = $state('');
  const form = new EstadoForm();
  const guardar = (e: SubmitEvent) => {
    e.preventDefault();
    void form.run(async () => {
      if (abierto === 'criterios')
        await api('PUT', '/api/ordenes/{id}/criterios', { params: { id }, body: { criterios: pedido.trim() } });
      else
        await api('POST', '/api/ordenes/{id}/recepcion', {
          params: { id },
          body: {
            ...{ resultado, comprobado: comprobado.trim() },
            ...(resultado === 'todo' ? {} : { falta: falta.trim(), antes_de: antes || null }),
          },
        });
      avisos.ok('Guardado');
      alCambiar();
    });
  };
</script>

<section>
  <h2>Aceptar el trabajo del proveedor</h2>
  {#if criterios}<p class="texto"><strong>Tiene que cumplir:</strong> {criterios}</p>{/if}
  {#each recepciones as x, i (x.id)}
    <div class="una">
      <p>
        <span class="chapa {RESULTADOS[x.resultado].tono}">{RESULTADOS[x.resultado].nombre}</span>
        {x.proveedor} <span class="muted">· {fechaHora(x.creado)}{x.creado_por ? `, ${x.creado_por}` : ''}</span>
      </p>
      <p class="texto"><strong>Se ha comprobado:</strong> {x.comprobado}</p>
      {#if x.falta}
        <p class="texto">
          <strong>Tiene que arreglar:</strong>
          {x.falta}
          {#if x.antes_de}
            <span class="chapa {i === 0 && x.antes_de < fechaLocal() ? 'alerta' : 'gris'}">
              Antes del {fecha(x.antes_de)}
            </span>
          {/if}
        </p>
      {/if}
    </div>
  {/each}
  {#if recepciones[0] && recepciones[0].resultado !== 'todo'}
    <p class="muted">Hasta que se acepte del todo, la orden no se puede cerrar.</p>
  {/if}
  {#if puede && !abierto}
    <div class="fila">
      <button class="btn" type="button" onclick={() => (abierto = 'recepcion')}>
        {recepciones.length ? 'Volver a mirarlo' : 'Decir cómo ha quedado'}
      </button>
      {#if !recepciones.length && !terminada}
        <button class="btn sutil" type="button" onclick={() => (abierto = 'criterios')}>
          {criterios ? 'Cambiar qué tiene que cumplir' : 'Poner qué tiene que cumplir'}
        </button>
      {/if}
    </div>
  {/if}
  {#if abierto}
    <form class="formulario" onsubmit={guardar}>
      {#if abierto === 'criterios'}
        <label>
          Qué tiene que cumplir el trabajo
          <textarea
            required
            maxlength="2000"
            placeholder="El husillo gira sin ruido a 3.000 vueltas y trae el informe de medidas"
            bind:value={pedido}></textarea>
        </label>
        <p class="muted">Cuando se mire el trabajo ya no se podrá cambiar.</p>
      {:else}
        <div class="pestanas" role="group" aria-label="Cómo ha quedado">
          {#each Object.entries(RESULTADOS) as [v, r] (v)}
            <button type="button" aria-pressed={resultado === v} onclick={() => (resultado = v as typeof resultado)}>
              {r.nombre}
            </button>
          {/each}
        </div>
        <label>Qué se ha comprobado <textarea required maxlength="2000" bind:value={comprobado}></textarea></label>
        {#if resultado !== 'todo'}
          <label>Qué tiene que arreglar <textarea required maxlength="2000" bind:value={falta}></textarea></label>
          <label>Para cuándo <CampoFecha min={fechaLocal()} bind:value={antes} /></label>
        {/if}
      {/if}
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      <div class="fila">
        <button class="btn primario" disabled={form.ocupado}>Guardar</button>
        <button class="btn sutil" type="button" onclick={() => (abierto = null)}>Cancelar</button>
      </div>
    </form>
  {/if}
</section>

<style>
  form {
    display: grid;
    gap: 12px;
    margin-top: 12px;
  }
  form label {
    display: grid;
    gap: 4px;
  }
  .fila,
  .pestanas {
    flex-wrap: wrap;
  }
  .texto {
    white-space: pre-line;
  }
  .una + .una {
    margin-top: 12px;
    padding-top: 12px;
    border-top: 1px solid var(--linea);
  }
</style>
