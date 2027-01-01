<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import Acciones from '#lib/features/calidad/Acciones.svelte';
  import { cifra } from '#lib/features/indicadores/catalogo.ts';
  import FormRevision from '#lib/features/sistema-calidad/FormRevision.svelte';
  import { APARTADOS, CIFRAS, estadoObjetivo, type FichaRevision } from '#lib/features/sistema-calidad/vista.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaHora, fechaLocal } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Una revisión por la dirección: las cifras, lo que se habla, lo que se decide y quién lo hace. */
  const sesion = leerSesion();
  const params = $derived({ id: Number(page.params.id) });
  let ficha = $state.raw<FichaRevision | null>(null);
  let abierto = $state<'cambiar' | 'reabrir' | 'descartar' | null>(null);
  let motivo = $state('');
  const hoy = fechaLocal();
  const form = new EstadoForm();
  const leer = async () => {
    ficha = await api('GET', '/api/sistema-calidad/revisiones/{id}', { params });
  };
  const carga = $derived((void params, leer()));
  const estado = (accion: 'cerrar' | 'reabrir' | 'descartar') =>
    form.run(async () => {
      await api('POST', '/api/sistema-calidad/revisiones/{id}/estado', {
        ...{ params, body: { accion, motivo: motivo.trim() } },
      });
      avisos.ok('Hecho');
      [abierto, motivo] = [null, ''];
      if (accion !== 'descartar') return leer();
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- la dirección sale de resolve()
      await goto(`${resolve('/sistema-calidad')}?ver=revisiones`);
    });
</script>

<p><a href="{resolve('/sistema-calidad')}?ver=revisiones">← Revisiones por la dirección</a></p>
<Cargando promesa={carga}>
  {#if ficha && abierto === 'cambiar'}
    <h1>{ficha.titulo}</h1>
    <FormRevision
      inicial={ficha}
      alGuardar={() => {
        abierto = null;
        void leer();
      }}
      alCancelar={() => (abierto = null)}
    />
  {:else if ficha}
    {@const x = ficha}
    <h1>{x.titulo}</h1>
    <p>
      <span class="chapa {x.estado === 'cerrada' ? 'bien' : 'aviso'}">
        {x.estado === 'cerrada' ? 'Hecha' : 'Preparándose'}
      </span>
      {fecha(x.fecha)}. Repasa del {fecha(x.desde)} al {fecha(x.hasta)}.
    </p>
    <p class="muted">
      {[
        x.responsable && `La prepara ${x.responsable}`,
        x.cerrada && `Cerrada por ${x.cerrada_por ?? 'alguien'} el ${fechaHora(x.cerrada)}`,
        x.proxima && `La siguiente, el ${fecha(x.proxima)}`,
      ]
        .filter(Boolean)
        .join(' · ')}
    </p>
    {#if x.puede && abierto === null}
      {#if x.falta.length}<p>Para cerrarla falta {x.falta.join(' y ')}.</p>{/if}
      <div class="fila">
        {#if x.estado === 'preparando'}
          <button
            class="btn"
            class:primario={x.falta.length > 0}
            type="button"
            onclick={() => ([abierto, form.error] = ['cambiar', ''])}
          >
            Apuntar lo hablado
          </button>
          {#if !x.falta.length}
            <button class="btn primario" type="button" disabled={form.ocupado} onclick={() => void estado('cerrar')}>
              Cerrarla
            </button>
          {/if}
          <button class="btn sutil" type="button" onclick={() => (abierto = 'descartar')}>Quitarla</button>
        {:else}
          <button class="btn sutil" type="button" onclick={() => (abierto = 'reabrir')}>Volver a abrirla</button>
        {/if}
      </div>
    {:else if abierto === 'descartar'}
      <div class="fila">
        <span>¿Quitarla? Sus encargos sin terminar también se quitan.</span>
        <button class="btn peligro" type="button" disabled={form.ocupado} onclick={() => void estado('descartar')}>
          Sí, quitarla
        </button>
        <button class="btn sutil" type="button" onclick={() => (abierto = null)}>No</button>
      </div>
    {:else if abierto === 'reabrir'}
      <form
        onsubmit={(e) => {
          e.preventDefault();
          void estado('reabrir');
        }}
      >
        <label>Por qué se vuelve a abrir <input required maxlength="500" bind:value={motivo} /></label>
        <div class="fila">
          <button class="btn primario" disabled={form.ocupado}>Volver a abrirla</button>
          <button class="btn sutil" type="button" onclick={() => (abierto = null)}>Cancelar</button>
        </div>
      </form>
    {/if}
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}

    {#if x.antes}
      <h2>Lo que se decidió la vez anterior</h2>
      <p>
        <a href={resolve('/sistema-calidad/revisiones/[id]', { id: String(x.antes.id) })}>{x.antes.titulo}</a>
      </p>
      <p class="texto">{x.antes.decisiones}</p>
      {#if x.antes.acciones.length}
        <Acciones
          acciones={x.antes.acciones}
          de={{ sgc_revision_id: x.antes.id }}
          abierto={false}
          puede={false}
          alCambiar={() => void leer()}
        />
      {/if}
    {/if}

    <h2>Las cifras</h2>
    <p class="muted">
      {x.estado === 'cerrada' ? 'Las que había al cerrarla.' : 'Salen solas de lo apuntado. Al cerrarla se guardan.'}
    </p>
    <div class="grupos">
      {#each CIFRAS as g (g.titulo)}
        <div>
          <h3>{g.titulo}</h3>
          <dl>
            {#each g.filas as f (f.clave)}
              <div>
                <dt>{f.nombre}</dt>
                <dd>{x.cifras[f.clave]}</dd>
              </div>
            {/each}
          </dl>
        </div>
      {/each}
    </div>

    {#if sesion.puede('costes.ver') && sesion.tieneModulo('costes')}
      <p>
        <a href="{resolve('/costes/sale-mal')}?desde={x.desde}&hasta={x.hasta}">Lo que ha costado lo que salió mal</a>
      </p>
    {/if}

    <h2>Los objetivos</h2>
    {#each x.objetivos as o (o.id)}
      {@const va = estadoObjetivo(o, x.estado === 'cerrada' ? x.fecha : hoy)}
      <p>
        <strong>{o.titulo}</strong> <span class="chapa {va.tono}">{va.nombre}</span>
        <span class="muted">
          {o.valor === null ? 'Sin datos' : cifra(o.valor, o)}, y se quiere {o.sentido === 'baja'
            ? 'no pasar de'
            : 'llegar a'}
          {cifra(o.meta, o)}
        </span>
      </p>
    {:else}
      <p class="muted">No había ninguno puesto.</p>
    {/each}

    {#if x.asistentes}
      <h2>Quién ha estado</h2>
      <p>{x.asistentes}</p>
    {/if}
    {#each APARTADOS as a (a.campo)}
      {#if x[a.campo]}
        <h2>{a.nombre}</h2>
        <p class="texto">{x[a.campo]}</p>
      {/if}
    {/each}

    <h2>Qué se va a hacer</h2>
    <Acciones
      acciones={x.acciones}
      de={{ sgc_revision_id: x.id }}
      abierto={true}
      puede={x.puede}
      alCambiar={() => void leer()}
    />
  {/if}
</Cargando>

<style>
  .texto {
    white-space: pre-line;
    max-width: 80ch;
  }
  form {
    display: grid;
    gap: 12px;
    max-width: 560px;
  }
  form label {
    display: grid;
    gap: 4px;
  }
  .grupos {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr));
    gap: 8px 32px;
    max-width: 900px;
  }
  h3 {
    margin: 8px 0;
  }
  dl {
    margin: 0;
  }
  dl div {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    padding: 6px 0;
    border-bottom: 1px solid var(--border);
  }
  dd {
    margin: 0;
    font-weight: 600;
  }
</style>
