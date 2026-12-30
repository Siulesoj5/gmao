<script lang="ts">
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { frecuenciaTexto } from './planes.ts';

  /** El cambio que espera un plan, para decidirlo, y las versiones que ha tenido. */
  type Plan = Respuesta<'/api/planes/{id}'>;
  let { plan, gestiona, alCambiar }: { plan: Plan; gestiona: boolean; alCambiar: () => void } = $props();
  const yo = leerSesion().yo?.id;
  const abierta = $derived(plan.versiones.find((v) => v.estado === 'pendiente' || v.estado === 'aprobada'));
  const pasadas = $derived(plan.versiones.filter((v) => v !== abierta));
  let rechazando = $state(false);
  let comentario = $state('');
  const form = new EstadoForm();
  const ESTADOS = {
    pendiente: { nombre: 'Por aprobar', tono: 'aviso' },
    aprobada: { nombre: 'Aprobada', tono: 'aviso' },
    vigente: { nombre: 'En vigor', tono: 'bien' },
    sustituida: { nombre: 'Anterior', tono: 'gris' },
    rechazada: { nombre: 'No aprobada', tono: 'alerta' },
    retirada: { nombre: 'Retirada', tono: 'gris' },
  } as const;

  const decidir = (id: number, accion: 'aprobar' | 'rechazar' | 'retirar') =>
    form.run(async () => {
      const params = { id: plan.id };
      await api('POST', '/api/planes/{id}/version', { params, body: { id, accion, comentario: comentario.trim() } });
      avisos.ok({ aprobar: 'Aprobado', rechazar: 'Rechazado', retirar: 'Retirado' }[accion]);
      rechazando = false;
      comentario = '';
      alCambiar();
    });
</script>

{#snippet comoEs(v: Plan['versiones'][number])}
  <details>
    <summary>Ver el plan en esta versión</summary>
    <p>{v.titulo}, {frecuenciaTexto(v)}.</p>
    {#if v.instrucciones}<p class="instrucciones">{v.instrucciones}</p>{/if}
  </details>
{/snippet}

{#if abierta}
  {@const v = abierta}
  <section>
    <h2>{plan.version === 0 ? 'Plan nuevo' : 'Cambio'} {v.estado === 'pendiente' ? 'por aprobar' : 'aprobado'}</h2>
    <p>
      {v.cambios}{v.motivo ? `. «${v.motivo}»` : ''}
      <span class="muted">{v.pedida ? `Lo pide ${v.pedida}, ` : ''}{fechaHora(v.creado)}</span>
    </p>
    <p class="muted">
      {#if v.desde}Valdrá desde el {fecha(v.desde)}.{:else}Valdrá en cuanto se apruebe.{/if}
      {plan.version === 0 ? 'Mientras tanto el plan está parado.' : 'Mientras tanto vale lo de ahora.'}
      {plan.orden_abierta ? `La orden ${plan.orden_abierta}, que ya está abierta, no cambia.` : ''}
    </p>
    {@render comoEs(v)}
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    {#if gestiona}
      {#if rechazando}
        <form
          onsubmit={(e) => {
            e.preventDefault();
            void decidir(v.id, 'rechazar');
          }}
        >
          <label>Por qué no<input required maxlength="300" bind:value={comentario} /></label>
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado}>Rechazar</button>
            <button class="btn sutil" type="button" onclick={() => (rechazando = false)}>Cancelar</button>
          </div>
        </form>
      {:else}
        <p class="fila">
          {#if v.estado === 'pendiente' && v.pedida_por !== yo}
            <button class="btn primario" type="button" disabled={form.ocupado} onclick={() => decidir(v.id, 'aprobar')}>
              Aprobar
            </button>
            <button class="btn" type="button" onclick={() => (rechazando = true)}>Rechazar</button>
          {:else}
            {#if v.estado === 'pendiente'}<span class="muted">Lo tiene que aprobar otra persona.</span>{/if}
            <button class="btn" type="button" disabled={form.ocupado} onclick={() => decidir(v.id, 'retirar')}>
              Retirar
            </button>
          {/if}
        </p>
      {/if}
    {/if}
  </section>
{/if}

{#if pasadas.length}
  <h2>Versiones</h2>
  <ul>
    {#each pasadas as v (v.id)}
      <li>
        <strong>{v.version === null ? 'Cambio' : `Versión ${v.version}`}</strong>
        <span class="chapa {ESTADOS[v.estado].tono}">{ESTADOS[v.estado].nombre}</span>
        <span class="muted">{fechaHora(v.vigente ?? v.decidida ?? v.creado)}</span>
        {#if v.cambios}
          <div>
            {v.cambios}{v.motivo ? `. «${v.motivo}»` : ''}
            <span class="muted">
              {v.pedida ? `Lo pidió ${v.pedida}` : ''}{v.decide ? `, lo decidió ${v.decide}` : ''}{v.comentario
                ? `: «${v.comentario}»`
                : ''}
            </span>
          </div>
        {/if}
        {@render comoEs(v)}
      </li>
    {/each}
  </ul>
{/if}

<style>
  section {
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 14px 16px;
    margin: 18px 0;
  }
  section h2 {
    margin-top: 0;
  }
  section p:last-child {
    margin-bottom: 0;
  }
  form,
  label {
    display: grid;
    gap: 6px;
    max-width: 520px;
  }
  ul {
    list-style: none;
    padding: 0;
  }
  li {
    padding: 8px 0;
    border-bottom: 1px solid var(--border);
  }
  .instrucciones {
    white-space: pre-line;
    max-width: 75ch;
  }
</style>
