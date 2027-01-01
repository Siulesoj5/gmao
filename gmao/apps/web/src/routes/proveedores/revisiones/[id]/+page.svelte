<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Acciones from '#lib/features/calidad/Acciones.svelte';
  import CifrasExternalizacion from '#lib/features/proveedores/CifrasExternalizacion.svelte';
  import { DECISIONES, ESTADOS_REVISION } from '#lib/features/proveedores/externalizacion.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Una revisión: cómo ha ido el proveedor, qué se propone, qué se decidió y lo que hay que hacer. */
  type Ficha = Respuesta<'/api/externalizacion/{id}'>;
  const sesion = leerSesion();
  const params = $derived({ id: Number(page.params.id) });
  let x = $state.raw<Ficha | null>(null);
  let descartando = $state(false);
  let respuesta = $state('');
  const form = new EstadoForm();
  const leer = async () => {
    x = await api('GET', '/api/externalizacion/{id}', { params });
  };
  const carga = $derived((void params, leer()));
  const decidir = (accion: 'aprobar' | 'descartar') =>
    form.run(async () => {
      await api('POST', '/api/externalizacion/{id}/estado', { params, body: { accion, respuesta: respuesta.trim() } });
      avisos.ok(accion === 'aprobar' ? 'Aprobada' : 'Descartada');
      descartando = false;
      await leer();
    });
</script>

<p><a href={resolve('/proveedores/revisiones')}>← Si compensa encargar fuera</a></p>
<Cargando promesa={carga}>
  {#if x}
    {@const r = x}
    <h1>{r.proveedor}: {DECISIONES[r.decision].toLowerCase()}</h1>
    <p>
      <span class="chapa {ESTADOS_REVISION[r.estado].tono}">{ESTADOS_REVISION[r.estado].nombre}</span>
      <a href={resolve('/proveedores/[id]', { id: String(r.proveedor_id) })}>{r.proveedor}</a>
      {#if r.cobertura_id}
        · <a href={resolve('/contratos/[id]', { id: String(r.cobertura_id) })}>{r.contrato}</a>
      {/if}
      · del {fecha(r.desde)} al {fecha(r.hasta)}
    </p>
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    {#if r.estado === 'propuesta'}
      {#if descartando}
        <form
          class="decidir"
          onsubmit={(e) => {
            e.preventDefault();
            void decidir('descartar');
          }}
        >
          <label>Por qué no<input required maxlength="1000" bind:value={respuesta} /></label>
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado}>Descartar</button>
            <button class="btn sutil" type="button" onclick={() => (descartando = false)}>Volver</button>
          </div>
        </form>
      {:else if sesion.puede('catalogos.gestionar')}
        <p class="fila">
          {#if r.puede_aprobar}
            <button class="btn primario" type="button" disabled={form.ocupado} onclick={() => void decidir('aprobar')}>
              Aprobar
            </button>
          {/if}
          <button class="btn" type="button" onclick={() => (descartando = true)}>Descartar</button>
        </p>
        {#if !r.puede_aprobar}<p class="muted">Propone un cambio: lo tiene que aprobar otra persona.</p>{/if}
      {/if}
    {/if}

    <h2>Por qué</h2>
    <p class="texto">{r.motivo}</p>
    {#if r.riesgos}
      <h3>Qué puede salir mal</h3>
      <p class="texto">{r.riesgos}</p>
    {/if}
    <h2>Cómo ha ido</h2>
    <CifrasExternalizacion cifras={r.resultado} antes={r.antes?.resultado ?? null} />
    {#if r.antes}
      <p>
        La otra vez, <a href={resolve('/proveedores/revisiones/[id]', { id: String(r.antes.id) })}>
          del {fecha(r.antes.desde)} al {fecha(r.antes.hasta)}
        </a>, se decidió: {DECISIONES[r.antes.decision].toLowerCase()}.
      </p>
    {/if}

    {#if r.acciones.length || r.puede_encargar}
      <h2>Qué hay que hacer</h2>
      {#if r.decision !== 'seguir'}
        <p class="muted">Aprobarla no cambia ningún contrato ni a quién se encarga: apunta aquí quién lo hace.</p>
      {/if}
      <Acciones
        acciones={r.acciones}
        de={{ externalizacion_id: r.id }}
        abierto={r.estado !== 'descartada'}
        puede={r.puede_encargar}
        alCambiar={() => void leer()}
      />
    {/if}
    <p class="muted">
      {r.creado_por ? `La hizo ${r.creado_por}` : 'Se hizo'} el {fecha(r.creado)}.{#if r.decidida}
        {ESTADOS_REVISION[r.estado].nombre} el {fechaHora(r.decidida)}{r.decidida_por
          ? ` por ${r.decidida_por}`
          : ''}{r.respuesta ? `: «${r.respuesta}»` : ''}.{/if}
      {#if r.proxima}Toca volver a mirarlo el {fecha(r.proxima)}.{/if}
    </p>
  {/if}
</Cargando>

<style>
  .texto {
    white-space: pre-wrap;
  }
  .decidir {
    display: grid;
    gap: 12px;
    max-width: 520px;
  }
  .decidir label {
    display: grid;
    gap: 4px;
  }
</style>
