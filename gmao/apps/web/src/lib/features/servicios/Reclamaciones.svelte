<script lang="ts">
  import { untrack } from 'svelte';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros, fecha, fechaLocal } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { ESTADOS_RECLAMACION, PIDE, type Reclamacion } from './vista.ts';

  /** Lo que se reclama a quien responde de la máquina, qué contesta y cómo acaba. */
  let {
    orden,
    reclamaciones,
    puede,
    alCambiar,
  }: {
    orden: Respuesta<'/api/ordenes/{id}'>;
    reclamaciones: Reclamacion[];
    puede: boolean;
    alCambiar: () => void;
  } = $props();
  const o = untrack(() => orden);
  const sesion = leerSesion();
  const viva = $derived(reclamaciones.find((x) => ['enviada', 'aceptada', 'parcial'].includes(x.estado)));
  type Paso = 'aceptada' | 'parcial' | 'rechazada' | 'resuelta' | 'retirada';
  let nueva = $state(false);
  let paso = $state<Paso | null>(null);
  let pide = $state<keyof typeof PIDE>('reparacion');
  let detalle = $state(untrack(() => orden.descripcion || orden.titulo));
  let enviada = $state(fechaLocal());
  let referencia = $state('');
  let importe = $state<number | null>(null);
  let texto = $state('');
  const form = new EstadoForm();

  const TEXTOS: Record<Paso, { boton: string; pregunta: string }> = {
    aceptada: { boton: 'La acepta', pregunta: 'Qué ha contestado' },
    parcial: { boton: 'Acepta una parte', pregunta: 'Qué acepta y qué no' },
    rechazada: { boton: 'La rechaza', pregunta: 'Por qué la rechaza' },
    resuelta: { boton: 'Ya está resuelta', pregunta: 'Cómo ha quedado' },
    retirada: { boton: 'Retirarla', pregunta: 'Por qué se retira' },
  };
  const pasos = $derived<Paso[]>(
    viva?.estado === 'enviada'
      ? ['aceptada', 'parcial', 'rechazada', 'retirada']
      : viva
        ? ['resuelta', 'retirada']
        : [],
  );
  const pideImporte = $derived(viva?.pide === 'abono' && (paso === 'aceptada' || paso === 'parcial'));

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      if (paso && viva)
        await api('POST', '/api/ordenes/{id}/reclamaciones/{reclamacion}/paso', {
          params: { id: o.id, reclamacion: viva.id },
          body: { a: paso, texto: texto.trim(), ...(pideImporte ? { importe } : {}) },
        });
      else
        await api('POST', '/api/ordenes/{id}/reclamaciones', {
          params: { id: o.id },
          body: { pide, detalle: detalle.trim(), enviada, referencia, importe: pide === 'abono' ? importe : null },
        });
      avisos.ok('Guardado');
      alCambiar();
    });
  }
</script>

<section>
  <h2>Reclamación al proveedor</h2>
  {#each reclamaciones as x (x.id)}
    <div class="una">
      <p>
        <span class="chapa {ESTADOS_RECLAMACION[x.estado].tono}">{ESTADOS_RECLAMACION[x.estado].nombre}</span>
        <strong>{PIDE[x.pide]}</strong>{x.importe ? ` (${euros(x.importe)})` : ''}, a {x.proveedor} el {fecha(
          x.enviada,
        )}
        por «{x.cobertura}»{x.referencia ? `, número ${x.referencia}` : ''}
      </p>
      <p>{x.detalle}</p>
      {#if x.respuesta || x.importe_aceptado}
        <p>
          <strong>Contesta:</strong>
          {x.importe_aceptado ? `Devuelve ${euros(x.importe_aceptado)}.` : ''}
          {x.respuesta}
        </p>
      {/if}
      {#if x.resultado}<p><strong>Quedó así:</strong> {x.resultado}</p>{/if}
    </div>
  {/each}
  {#if puede && !nueva && !paso}
    {#if viva}
      <div class="fila">
        {#each pasos as p (p)}
          <button
            class={p === 'retirada' ? 'btn sutil' : 'btn'}
            type="button"
            onclick={() => ([paso, texto, importe] = [p, '', p === 'aceptada' ? viva.importe : null])}
          >
            {TEXTOS[p].boton}
          </button>
        {/each}
      </div>
    {:else}
      <button class="btn" type="button" onclick={() => (nueva = true)}>
        {reclamaciones.length ? 'Hacer otra' : 'Apuntar una reclamación'}
      </button>
    {/if}
  {/if}
  {#if nueva || paso}
    <form class="formulario" onsubmit={enviar}>
      {#if paso}
        {#if pideImporte}
          <label>
            Cuánto devuelve (€) <input required type="number" min="0.01" step="0.01" bind:value={importe} />
          </label>
        {/if}
        <label>
          {TEXTOS[paso].pregunta}
          <textarea required={paso !== 'aceptada'} maxlength="1000" bind:value={texto}></textarea>
        </label>
        {#if paso === 'resuelta' && viva?.pide === 'abono'}
          <p class="muted">
            {sesion.puede('costes.gestionar')
              ? 'El dinero entra en los costes como dinero que vuelve.'
              : 'La cierra quien lleva los costes, porque el dinero entra en las cuentas.'}
          </p>
        {/if}
      {:else}
        <div class="pestanas" role="group" aria-label="Qué se pide">
          {#each Object.entries(PIDE) as [v, n] (v)}
            <button type="button" aria-pressed={pide === v} onclick={() => (pide = v as typeof pide)}>{n}</button>
          {/each}
        </div>
        <label>Qué ha pasado <textarea required maxlength="2000" bind:value={detalle}></textarea></label>
        {#if pide === 'abono'}
          <label>Cuánto se pide (€) <input required type="number" min="0.01" step="0.01" bind:value={importe} /></label>
        {/if}
        <label>Cuándo se envió <CampoFecha required bind:value={enviada} /></label>
        <label>Número de la reclamación <input maxlength="80" bind:value={referencia} /></label>
        <p class="muted">Aquí queda apuntada. El mensaje se lo mandas tú al proveedor.</p>
      {/if}
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      <div class="fila">
        <button class="btn primario" disabled={form.ocupado}>Guardar</button>
        <button class="btn sutil" type="button" onclick={() => ([nueva, paso] = [false, null])}>Cancelar</button>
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
  .una + .una {
    border-top: 1px solid var(--border);
  }
  form label {
    display: grid;
    gap: 4px;
  }
</style>
