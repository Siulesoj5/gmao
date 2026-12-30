<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import Fallo from '#lib/features/amfe/Fallo.svelte';
  import FormAmfe from '#lib/features/amfe/FormAmfe.svelte';
  import FormFallo from '#lib/features/amfe/FormFallo.svelte';
  import { ESTADOS, type FichaAmfe } from '#lib/features/amfe/vista.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Lo que puede fallar en una máquina o un trabajo, lo peor primero, y qué se hace con cada cosa. */
  const params = $derived({ id: Number(page.params.id) });
  let ficha = $state.raw<FichaAmfe | null>(null);
  let abierto = $state<'cambiar' | 'fallo' | 'aprobar' | null>(null);
  let revisar = $state('');
  const form = new EstadoForm();
  const leer = async () => {
    ficha = await api('GET', '/api/amfes/{id}', { params });
  };
  const carga = $derived((void params, leer()));
  const cerrar = () => {
    abierto = null;
    void leer();
  };
  const estado = (accion: 'aprobar' | 'retirar' | 'recuperar') =>
    form.run(async () => {
      const body = accion === 'aprobar' ? { accion, revisar } : { accion };
      await api('POST', '/api/amfes/{id}/estado', { params, body });
      avisos.ok('Hecho');
      abierto = null;
      await leer();
    });
</script>

<p><a href={resolve('/amfe')}>← Qué puede fallar</a></p>
<Cargando promesa={carga}>
  {#if ficha && abierto === 'cambiar'}
    <h1>Cambiar</h1>
    <FormAmfe inicial={ficha} alGuardar={cerrar} alCancelar={() => (abierto = null)} />
  {:else if ficha}
    {@const x = ficha}
    <h1>{x.titulo}</h1>
    <p>
      <span class="chapa {ESTADOS[x.estado].tono}">{ESTADOS[x.estado].nombre}</span>
      {#if x.activo_id}
        <a href={resolve('/activos/[id]', { id: String(x.activo_id) })}>{x.activo_codigo} · {x.activo}</a>
      {:else}{x.clase ? `Todas las de la clase ${x.clase}` : 'Forma de trabajar'}{/if}
    </p>
    <p class="muted">
      {[
        x.responsable ? `Lo lleva ${x.responsable}` : 'Nadie lo lleva todavía',
        x.revisar && `toca revisarlo el ${fecha(x.revisar)}`,
        x.aprobado && `lo aprobó ${x.aprobado_por ?? 'alguien'} el ${fecha(x.aprobado)}`,
      ]
        .filter(Boolean)
        .join(', ')}.
    </p>
    {#if x.alcance}<p>{x.alcance}</p>{/if}
    {#if x.puede_cambiar && x.estado !== 'aprobado' && x.falta.length}
      <p class="aviso">Para aprobarlo falta {x.falta.join(' y ')}.</p>
    {/if}
    {#if abierto === 'aprobar'}
      <form
        onsubmit={(e) => {
          e.preventDefault();
          void estado('aprobar');
        }}
      >
        <label>Cuándo toca revisarlo otra vez <CampoFecha required bind:value={revisar} /></label>
        <div class="fila">
          <button class="btn primario" disabled={form.ocupado}>Aprobar</button>
          <button class="btn sutil" type="button" onclick={() => (abierto = null)}>Cancelar</button>
        </div>
      </form>
    {:else if x.puede_planificar}
      <div class="fila">
        {#if x.puede_cambiar}
          <button class="btn" type="button" onclick={() => (abierto = 'fallo')}>
            <Icono nombre="plus" tamano={15} />Apuntar un fallo posible
          </button>
          <button
            class="btn"
            type="button"
            disabled={x.falta.length > 0}
            onclick={() => ([abierto, revisar] = ['aprobar', ''])}
          >
            {x.estado === 'aprobado' ? 'Ya se ha revisado' : 'Aprobar'}
          </button>
          <button class="btn sutil" type="button" onclick={() => (abierto = 'cambiar')}>Cambiar</button>
          <button class="btn sutil" type="button" disabled={form.ocupado} onclick={() => estado('retirar')}>
            Retirar
          </button>
        {:else}
          <button class="btn" type="button" disabled={form.ocupado} onclick={() => estado('recuperar')}>
            Recuperar
          </button>
        {/if}
      </div>
    {/if}
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    {#if abierto === 'fallo'}<FormFallo amfe={x} alGuardar={cerrar} alCancelar={() => (abierto = null)} />{/if}

    <h2>Lo que puede fallar, lo peor primero</h2>
    {#each x.filas as f (f.id)}
      <Fallo amfe={x} fallo={f} alCambiar={() => void leer()} />
    {:else}
      <p class="muted">Todavía nada. Empieza por la pieza que más problemas da.</p>
    {/each}
  {/if}
</Cargando>

<style>
  form {
    display: grid;
    gap: 12px;
    max-width: 360px;
  }
  label {
    display: grid;
    gap: 4px;
  }
</style>
