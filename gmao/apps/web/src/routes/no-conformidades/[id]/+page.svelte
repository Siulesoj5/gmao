<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import Adjuntos from '#lib/features/adjuntos/Adjuntos.svelte';
  import Acciones from '#lib/features/calidad/Acciones.svelte';
  import Alcance from '#lib/features/calidad/Alcance.svelte';
  import CosteDe from '#lib/features/calidad/CosteDe.svelte';
  import OchoPasos from '#lib/features/calidad/OchoPasos.svelte';
  import Peticiones from '#lib/features/calidad/Peticiones.svelte';
  import Reclamaciones from '#lib/features/calidad/Reclamaciones.svelte';
  import Tratamiento from '#lib/features/calidad/Tratamiento.svelte';
  import {
    DISPOSICIONES,
    ESTADOS,
    type Ficha,
    GRAVEDADES,
    ORIGENES,
    perjuicio,
    QUE,
    valorVisible,
  } from '#lib/features/calidad/vista.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Una no conformidad: qué pasó, qué se decidió, qué se hace para evitarla y qué falta para cerrarla. */
  const sesion = leerSesion();
  const params = $derived({ id: Number(page.params.id) });
  let ficha = $state.raw<Ficha | null>(null);
  let editando = $state(false);
  let pasando = $state<'abierta' | 'duplicada' | null>(null);
  let texto = $state('');
  let otra = $state(0);
  const form = new EstadoForm();
  const leer = async () => {
    ficha = await api('GET', '/api/no-conformidades/{id}', { params });
  };
  const carga = $derived((void params, leer()));
  const otras = $derived(pasando === 'duplicada' ? api('GET', '/api/no-conformidades') : null);
  const pasar = (estado: Ficha['estado']) =>
    form.run(async () => {
      const body = { estado, texto: texto.trim(), ...(estado === 'duplicada' ? { duplicada_de: otra } : {}) };
      await api('POST', '/api/no-conformidades/{id}/estado', { params, body });
      avisos.ok('Hecho');
      [pasando, texto] = [null, ''];
      await leer();
    });
  const autorizar = () =>
    form.run(async () => {
      await api('POST', '/api/no-conformidades/{id}/autorizacion', { params });
      avisos.ok('Autorizado');
      await leer();
    });
</script>

<p><a href={resolve('/no-conformidades')}>← No conformidades</a></p>
<Cargando promesa={carga}>
  {#if ficha}
    {@const x = ficha}
    <h1>{x.titulo}</h1>
    <p>
      <span class="chapa {ESTADOS[x.estado].tono}">{ESTADOS[x.estado].nombre}</span>
      {#if x.gravedad}<span class="chapa {GRAVEDADES[x.gravedad].tono}">{GRAVEDADES[x.gravedad].nombre}</span>{/if}
      N.º {x.referencia}{x.tipo ? ` · ${x.tipo}` : ''}{x.area ? ` · ${x.area}` : ''} · {ORIGENES[x.origen]} · {fecha(
        x.detectada,
      )}
    </p>
    {#if x.duplicada_de}
      <p>
        Es la misma que la <a href={resolve('/no-conformidades/[id]', { id: String(x.duplicada_de) })}>
          número {x.duplicada_de_referencia}
        </a>, que es la que sigue.
      </p>
    {/if}

    {#if editando}
      <Tratamiento
        ficha={x}
        alGuardar={() => {
          editando = false;
          void leer();
        }}
        alCancelar={() => (editando = false)}
      />
    {:else}
      {#if x.estado === 'abierta'}
        <section class="falta">
          {#if x.falta.length}
            <strong>Para cerrarla falta:</strong>
            <ul>
              {#each x.falta as f (f)}<li>{f}</li>{/each}
            </ul>
          {:else}<strong>Ya está todo hecho: se puede cerrar.</strong>{/if}
          {#if x.puede_cambiar}
            <div class="fila">
              {#if !x.falta.length}
                <button class="btn primario" type="button" disabled={form.ocupado} onclick={() => pasar('cerrada')}>
                  Cerrar
                </button>
              {/if}
              <button class="btn" class:primario={x.falta.length} type="button" onclick={() => (editando = true)}>
                Completar
              </button>
              <button class="btn sutil" type="button" onclick={() => (pasando = 'duplicada')}>Está repetida</button>
            </div>
          {/if}
        </section>
      {:else if x.puede_cambiar && !pasando}
        <button class="btn" type="button" onclick={() => (pasando = 'abierta')}>Volver a abrirla</button>
      {/if}
      {#if pasando}
        <form
          onsubmit={(e) => {
            e.preventDefault();
            if (pasando) void pasar(pasando);
          }}
        >
          {#if pasando === 'duplicada'}
            <label>
              Es la misma que
              <select required bind:value={otra}>
                {#await otras then l}
                  {#each (l ?? []).filter((o) => o.id !== x.id && o.estado !== 'duplicada') as o (o.id)}
                    <option value={o.id}>{o.referencia} · {o.titulo}</option>
                  {/each}
                {/await}
              </select>
            </label>
          {:else}
            <label>Por qué se vuelve a abrir <input required maxlength="1000" bind:value={texto} /></label>
          {/if}
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado || (pasando === 'duplicada' && !otra)}>Guardar</button>
            <button class="btn sutil" type="button" onclick={() => (pasando = null)}>Cancelar</button>
          </div>
        </form>
      {/if}
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}

      {#key x}<OchoPasos ficha={x} alCambiar={() => void leer()} />{/key}

      <h2>Qué ha pasado</h2>
      <p class="texto">{x.descripcion}</p>
      <dl>
        {@render dato('Qué se incumple', x.requisito)}
        {@render dato('Cómo se sabe', x.evidencia)}
        {#if x.activo_id}
          <dt>Máquina</dt>
          <dd>
            <a href={resolve('/activos/[id]', { id: String(x.activo_id) })}>{x.activo_codigo}</a>
            {#if x.orden_id}
              (<a href={resolve('/ordenes/[id]', { id: String(x.orden_id) })}>orden {x.orden_id}</a>)
            {/if}
          </dd>
        {/if}
        {#if x.instrumento_id}
          <dt>Aparato de medida</dt>
          <dd><a href={resolve('/instrumentos/[id]', { id: String(x.instrumento_id) })}>{x.instrumento}</a></dd>
        {/if}
        {@render dato('Proveedor', x.proveedor)}
        {#each x.datos as k (k.campo_id)}{@render dato(k.nombre, valorVisible(k))}{/each}
      </dl>

      <h2>Qué se hace con ello</h2>
      <dl>
        {@render dato('Nada más verlo', x.contencion)}
        {@render dato('A qué más puede afectar', x.alcance)}
        {@render dato(
          'Con lo que está mal',
          x.disposicion &&
            `${DISPOSICIONES[x.disposicion]}${x.disposicion_detalle ? `: ${x.disposicion_detalle}` : ''}`,
        )}
        {#if x.disposicion === 'concesion'}
          <dt>Quién lo autoriza</dt>
          <dd>
            {#if x.autorizada}
              {x.autorizada_por ?? 'Alguien que ya no está'}, {fechaHora(x.autorizada)}
            {:else if x.puede_cambiar && x.estado === 'abierta'}
              {#if x.autoriza_id && x.autoriza_id !== sesion.yo?.id}<span class="muted">
                  Le toca a {x.autoriza}
                </span>{/if}
              <button class="btn" type="button" disabled={form.ocupado} onclick={autorizar}>Autorizar</button>
            {:else}<span class="muted">Nadie todavía</span>{/if}
          </dd>
        {/if}
        {@render dato('A qué perjudica', perjuicio(x))}
        {@render dato('Quién la lleva', x.responsable)}
        {@render dato(
          'Cerrada antes del',
          x.fecha_objetivo &&
            `${fecha(x.fecha_objetivo)}${x.fecha_clase === 'casa' ? '' : x.fecha_clase === 'ley' ? ', lo marca la ley' : ', lo marca el contrato'}`,
        )}
        {@render dato(
          'Quitar la causa',
          x.necesita_accion === null
            ? null
            : x.necesita_accion
              ? 'Sí, para que no se repita'
              : `No hace falta: ${x.necesita_motivo}`,
        )}
        {#if x.analisis_id}
          <dt>Análisis de la causa</dt>
          <dd><a href={resolve('/mejora/[id]', { id: String(x.analisis_id) })}>{x.analisis}</a></dd>
        {/if}
      </dl>

      {#key x}<Peticiones ficha={x} alCambiar={() => void leer()} />{/key}

      {#key x}<Reclamaciones ficha={x} alCambiar={() => void leer()} />{/key}

      {#key x}<CosteDe id={x.id} activo_id={x.activo_id} />{/key}

      <Alcance ficha={x} alCambiar={() => void leer()} />

      <h2>Acciones para que no se repita</h2>
      {#key x}<Acciones
          acciones={x.acciones}
          de={{ no_conformidad_id: x.id }}
          abierto={x.estado === 'abierta'}
          puede={x.puede_cambiar}
          alCambiar={() => void leer()}
        />{/key}

      <Adjuntos
        entidad="no_conformidad"
        id={x.id}
        yo={sesion.yo!.id}
        puedeSubir={x.estado === 'abierta' && sesion.puede('ordenes.avisar')}
        puedeFirmar={sesion.puede('ordenes.planificar')}
        puedeBorrarTodo={x.estado === 'abierta' && sesion.puede('ordenes.planificar')}
      />

      <h2>Cambios</h2>
      <ul>
        {#each x.cambios as z, i (i)}
          <li>
            <strong>{QUE[z.que]}</strong>
            {z.usuario ? `por ${z.usuario}` : ''} · {fechaHora(z.creado)}
            {#if z.detalle}<div class="muted">{z.detalle}</div>{/if}
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
</Cargando>

{#snippet dato(nombre: string, valor: string | null)}
  <dt>{nombre}</dt>
  <dd class:muted={!valor}>{valor || 'Sin apuntar'}</dd>
{/snippet}

<style>
  .falta {
    padding: 14px 16px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--hoja);
  }
  .falta ul {
    margin: 8px 0 12px;
  }
  ul {
    padding-left: 20px;
  }
  .texto,
  dd {
    white-space: pre-line;
  }
  dl {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
    max-width: 760px;
    gap: 8px 16px;
    margin: 0;
  }
  dt {
    color: var(--muted);
  }
  dd {
    margin: 0;
  }
  form {
    display: grid;
    gap: 12px;
    max-width: 560px;
    margin: 12px 0;
  }
  label {
    display: grid;
    gap: 4px;
  }
</style>
