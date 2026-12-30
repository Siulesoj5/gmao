<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import Acciones from '#lib/features/calidad/Acciones.svelte';
  import FormRiesgo from '#lib/features/sistema-calidad/FormRiesgo.svelte';
  import Valorar from '#lib/features/sistema-calidad/Valorar.svelte';
  import { type FichaRiesgo, IMPACTO, NIVELES, PROBABILIDAD, tonoDe } from '#lib/features/sistema-calidad/vista.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Un riesgo o una oportunidad: cuánto importa, qué se hace con ello y cómo ha ido cambiando. */
  const params = $derived({ id: Number(page.params.id) });
  let ficha = $state.raw<FichaRiesgo | null>(null);
  let abierto = $state<'cambiar' | 'valorar' | 'estado' | null>(null);
  let probabilidad = $state(1);
  let impacto = $state(1);
  let motivo = $state('');
  let revisar = $state('');
  const form = new EstadoForm();
  const leer = async () => {
    ficha = await api('GET', '/api/sistema-calidad/riesgos/{id}', { params });
  };
  const carga = $derived((void params, leer()));
  const abrir = (que: 'cambiar' | 'valorar' | 'estado', x: FichaRiesgo) => {
    [abierto, motivo, revisar, probabilidad, impacto, form.error] = [que, '', '', x.probabilidad, x.impacto, ''];
  };
  const hacer = (e: SubmitEvent, que: () => Promise<unknown>) => {
    e.preventDefault();
    void form.run(async () => {
      await que();
      avisos.ok('Hecho');
      abierto = null;
      await leer();
    });
  };
  const valorar = () =>
    api('POST', '/api/sistema-calidad/riesgos/{id}/valorar', {
      params,
      body: { probabilidad, impacto, motivo: motivo.trim(), revisar: revisar || null },
    });
  const estado = (accion: 'cerrar' | 'reabrir') =>
    api('POST', '/api/sistema-calidad/riesgos/{id}/estado', { params, body: { accion, motivo: motivo.trim() } });
</script>

<p><a href="{resolve('/sistema-calidad')}?ver=riesgos">← Riesgos y oportunidades</a></p>
<Cargando promesa={carga}>
  {#if ficha && abierto === 'cambiar'}
    <h1>Cambiar</h1>
    <FormRiesgo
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
      <span class="chapa {x.cerrado ? 'gris' : tonoDe(x)}">
        {x.cerrado
          ? 'Cerrado'
          : `${x.tipo === 'riesgo' ? 'Riesgo' : 'Oportunidad'}: ${NIVELES[x.nivel].nombre.toLowerCase()}`}
      </span>
      {PROBABILIDAD[x.probabilidad - 1]} ({x.probabilidad}) × {IMPACTO[x.impacto - 1]?.toLowerCase()} ({x.impacto}) = {x.probabilidad *
        x.impacto} de 25
    </p>
    <p class="muted">
      {[
        x.responsable ? `Lo lleva ${x.responsable}` : 'Nadie lo lleva todavía',
        x.proceso && `proceso: ${x.proceso}`,
        x.revisar && !x.cerrado && `se vuelve a mirar el ${fecha(x.revisar)}`,
      ]
        .filter(Boolean)
        .join(' · ')}
    </p>
    {#if x.descripcion}<p class="texto">{x.descripcion}</p>{/if}
    {#if x.cerrado}
      <p>Se cerró el {fechaHora(x.cerrado)}{x.cerrado_por ? `, por ${x.cerrado_por}` : ''}: {x.cerrado_motivo}</p>
    {/if}

    {#if abierto === 'valorar'}
      <form onsubmit={(e) => hacer(e, valorar)}>
        <Valorar tipo={x.tipo} bind:probabilidad bind:impacto />
        <label>En qué te basas <textarea required maxlength="500" bind:value={motivo}></textarea></label>
        <label>Cuándo se vuelve a mirar <CampoFecha bind:value={revisar} /></label>
        {@render botones('Guardar')}
      </form>
    {:else if abierto === 'estado'}
      <form onsubmit={(e) => hacer(e, () => estado(x.cerrado ? 'reabrir' : 'cerrar'))}>
        <label>
          {x.cerrado ? 'Por qué se vuelve a abrir' : 'Por qué ya no hace falta mirarlo'}
          <textarea required maxlength="500" bind:value={motivo}></textarea>
        </label>
        {@render botones(x.cerrado ? 'Volver a abrirlo' : 'Cerrarlo')}
      </form>
    {:else if x.puede}
      <div class="fila">
        {#if x.cerrado}
          <button class="btn" type="button" onclick={() => abrir('estado', x)}>Volver a abrirlo</button>
        {:else}
          <button class="btn primario" type="button" onclick={() => abrir('valorar', x)}>Valorarlo otra vez</button>
          <button class="btn" type="button" onclick={() => abrir('cambiar', x)}>Cambiar</button>
          <button class="btn sutil" type="button" onclick={() => abrir('estado', x)}>Cerrarlo</button>
        {/if}
      </div>
    {/if}

    <h2>Qué se hace</h2>
    {#if x.tipo === 'riesgo' && x.nivel === 'alto' && !x.cerrado && !x.acciones}
      <p class="aviso">Es un riesgo alto y todavía no se ha encargado nada.</p>
    {/if}
    <Acciones
      acciones={x.lista_acciones}
      de={{ sgc_riesgo_id: x.id }}
      abierto={!x.cerrado}
      puede={x.puede}
      alCambiar={() => void leer()}
    />

    <h2>Cómo ha ido cambiando</h2>
    <ul>
      {#each x.valoraciones as v, i (i)}
        <li>
          <strong>{NIVELES[v.nivel].nombre}</strong>, {v.probabilidad} × {v.impacto} = {v.probabilidad * v.impacto}
          <span class="muted">{v.usuario ? `${v.usuario} · ` : ''}{fechaHora(v.creado)}</span>
          {#if v.motivo}<div>{v.motivo}</div>{/if}
        </li>
      {/each}
    </ul>
  {/if}
</Cargando>

{#snippet botones(texto: string)}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>{texto}</button>
    <button class="btn sutil" type="button" onclick={() => (abierto = null)}>Cancelar</button>
  </div>
{/snippet}

<style>
  .aviso {
    font-weight: 600;
  }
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
  li {
    padding: 4px 0;
  }
</style>
