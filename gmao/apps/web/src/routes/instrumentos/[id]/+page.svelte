<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import Adjuntos from '#lib/features/adjuntos/Adjuntos.svelte';
  import FormActuacion from '#lib/features/instrumentos/FormActuacion.svelte';
  import FormInstrumento from '#lib/features/instrumentos/FormInstrumento.svelte';
  import { APTITUD, EVALUACION, type Ficha, rango, RESULTADOS, TIPOS } from '#lib/features/instrumentos/vista.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Un aparato de medida: si se puede usar, sus calibraciones y las medidas que dejó en duda. */
  const sesion = leerSesion();
  const params = $derived({ id: Number(page.params.id) });
  let ficha = $state.raw<Ficha | null>(null);
  let haciendo = $state<'editar' | 'actuacion' | null>(null);
  // Lo que pide un motivo: cambiar el estado, anular una actuación o decidir sobre una medida.
  let pide = $state<{ titulo: string; hacer: (motivo: string) => Promise<unknown> } | null>(null);
  let motivo = $state('');
  const form = new EstadoForm();
  const leer = async () => {
    ficha = await api('GET', '/api/instrumentos/{id}', { params });
  };
  const carga = $derived((void params, leer()));
  const hecho = () => {
    [haciendo, pide, motivo] = [null, null, ''];
    void leer();
  };
  const pedir = (titulo: string, hacer: (motivo: string) => Promise<unknown>) =>
    ([pide, motivo] = [{ titulo, hacer }, '']);
  const estado = (e: Ficha['estado'], titulo: string) =>
    pedir(titulo, (m) => api('POST', '/api/instrumentos/{id}/estado', { params, body: { estado: e, motivo: m } }));
  const anular = (actuacion: number) =>
    pedir('Anular lo apuntado', (m) =>
      api('POST', '/api/instrumentos/{id}/actuaciones/{actuacion}/anular', {
        params: { ...params, actuacion },
        body: { motivo: m },
      }),
    );
  const evaluar = (impacto: number, evaluacion: keyof typeof EVALUACION) =>
    pedir(`Medida en duda: ${EVALUACION[evaluacion].nombre.toLowerCase()}`, (nota) =>
      api('PUT', '/api/instrumentos/{id}/impactos/{impacto}', {
        params: { ...params, impacto },
        body: { evaluacion, nota },
      }),
    );
</script>

{#if haciendo === 'editar' && ficha}
  <FormInstrumento inicial={ficha} alGuardar={hecho} alCancelar={() => (haciendo = null)} />
{:else}
  <p><a href={resolve('/instrumentos')}>← Aparatos de medida</a></p>
  <Cargando promesa={carga}>
    {#if ficha}
      {@const x = ficha}
      {@const dudas = x.impactos.filter((i) => !i.evaluacion).length}
      <h1>{x.codigo} · {x.nombre}</h1>
      <p>
        <span class="chapa {APTITUD[x.aptitud].tono}">{APTITUD[x.aptitud].nombre}</span>
        {x.estado === 'en_uso' ? x.motivo : x.estado_motivo}
        {#if x.vence}<span class="muted">Calibración hasta el {fecha(x.vence)}</span>{/if}
      </p>
      {#if x.puede_cambiar && !haciendo && !pide}
        <div class="fila">
          {#if x.estado !== 'retirado'}
            <button class="btn primario" type="button" onclick={() => (haciendo = 'actuacion')}>
              Apuntar calibración
            </button>
          {/if}
          <button class="btn" type="button" onclick={() => (haciendo = 'editar')}>Cambiar la ficha</button>
          {#if x.estado === 'en_uso'}
            <button
              class="btn sutil"
              type="button"
              onclick={() => estado('fuera_servicio', 'Dejarlo fuera de servicio')}
            >
              Dejar de usarlo
            </button>
          {:else}
            <button class="btn sutil" type="button" onclick={() => estado('en_uso', 'Volver a usarlo')}>
              Volver a usarlo
            </button>
          {/if}
          {#if x.estado !== 'retirado'}
            <button class="btn sutil" type="button" onclick={() => estado('retirado', 'Retirarlo')}>Retirar</button>
          {/if}
        </div>
      {/if}
      {#if pide}
        <form
          class="motivo"
          onsubmit={(e) => {
            e.preventDefault();
            void form.run(async () => {
              await pide!.hacer(motivo.trim());
              avisos.ok('Hecho');
              hecho();
            });
          }}
        >
          <strong>{pide.titulo}</strong>
          <label>Por qué <input required maxlength="300" bind:value={motivo} /></label>
          {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado}>Guardar</button>
            <button class="btn sutil" type="button" onclick={() => (pide = null)}>Cancelar</button>
          </div>
        </form>
      {/if}
      {#if haciendo === 'actuacion'}
        <FormActuacion ficha={x} alGuardar={hecho} alCancelar={() => (haciendo = null)} />
      {/if}

      {#if x.impactos.length}
        <h2>Medidas en duda</h2>
        <p>
          Se tomaron con este aparato cuando ya podía medir mal.
          {dudas ? `${dudas === 1 ? 'Falta 1' : `Faltan ${dudas}`} por mirar.` : 'Ya están todas miradas.'}
          {#if sesion.puede('ordenes.ver_todas') && sesion.puede('ordenes.avisar')}
            <a href="{resolve('/no-conformidades')}?instrumento={x.id}">Apuntar una no conformidad</a>
          {/if}
        </p>
        {#each x.impactos as i (i.id)}
          <div class="linea">
            <a href={resolve('/preventivo/puntos/[id]', { id: String(i.punto_id) })}>{i.activo} · {i.punto}</a>
            <span>{numero(i.valor)} {x.unidad}, el {fecha(i.fecha)}</span>
            {#if i.evaluacion}
              <span class="chapa {EVALUACION[i.evaluacion].tono}">{EVALUACION[i.evaluacion].nombre}</span>
              <span class="muted">{i.nota}{i.usuario ? ` (${i.usuario})` : ''}</span>
            {:else if x.puede_cambiar}
              <span class="fila">
                {#each Object.entries(EVALUACION) as [v, e] (v)}
                  <button class="btn" type="button" onclick={() => evaluar(i.id, v as keyof typeof EVALUACION)}>
                    {e.nombre}
                  </button>
                {/each}
              </span>
            {/if}
          </div>
        {/each}
      {/if}

      <h2>Calibraciones y comprobaciones</h2>
      {#each x.actuaciones as a (a.id)}
        <details class:anulada={a.anulada}>
          <summary>
            <strong>{TIPOS[a.tipo]}</strong>
            {fecha(a.fecha)}
            {#if a.anulada}<span class="chapa gris">Anulada</span>
            {:else if a.resultado}
              <span class="chapa {RESULTADOS[a.resultado].tono}">{RESULTADOS[a.resultado].nombre}</span>
              {#if a.resultado_antes !== a.resultado && a.resultado_antes}
                <span class="muted">Llegó así: {RESULTADOS[a.resultado_antes].nombre.toLowerCase()}</span>
              {/if}
            {/if}
          </summary>
          <p>
            {[
              a.proveedor ? `En ${a.proveedor}` : 'En casa',
              a.certificado && `certificado ${a.certificado}`,
              a.patron && `con el patrón ${a.patron}`,
              a.metodo,
              a.condiciones,
              a.usuario && `lo apuntó ${a.usuario}`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {#if a.nota}<p>{a.nota}</p>{/if}
          {#if a.anulada}<p>Se anuló: {a.anulada_motivo}</p>{/if}
          {#if a.resultados.length}
            <p class="muted">
              Error permitido: {numero(a.error_maximo)}
              {x.unidad}{a.regla === 'guarda' ? ', contando la incertidumbre' : ''}
            </p>
            <div class="tabla-ancha">
              <table>
                <thead>
                  <tr>
                    <th class="num">Tenía que marcar</th><th class="num">Marcaba</th><th class="num">Error</th>
                    <th class="num">Corrección</th><th class="num">U</th><th class="num">k</th><th>Cuándo</th>
                  </tr>
                </thead>
                <tbody>
                  {#each a.resultados as r, i (i)}
                    <tr>
                      <td class="num">{numero(r.referencia)}</td>
                      <td class="num">{numero(r.indicacion)}</td>
                      <td class="num">{numero(r.error)}</td>
                      <td class="num">{numero(-r.error || 0)}</td>
                      <td class="num">{r.incertidumbre === null ? '—' : numero(r.incertidumbre)}</td>
                      <td class="num">{r.factor_k === null ? '—' : numero(r.factor_k)}</td>
                      <td>{r.momento === 'antes' ? 'Como llegó' : 'Ajustado'}</td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
          {/if}
          <Adjuntos
            entidad="calibracion"
            id={a.id}
            yo={sesion.yo!.id}
            puedeSubir={x.puede_cambiar && !a.anulada}
            puedeBorrarTodo={x.puede_cambiar && !a.anulada}
          />
          {#if x.puede_cambiar && !a.anulada}
            <button class="btn sutil" type="button" onclick={() => anular(a.id)}>Está mal apuntada</button>
          {/if}
        </details>
      {:else}
        <p class="muted">Todavía ninguna.</p>
      {/each}

      <h2>Datos</h2>
      <dl>
        {@render dato('Qué mide', `${x.magnitud_nombre} (${x.unidad})`)}
        {@render dato('Rango', rango(x))}
        {@render dato(
          'Lo más pequeño que distingue',
          x.resolucion === null ? '' : `${numero(x.resolucion)} ${x.unidad}`,
        )}
        {@render dato('Error máximo permitido', `${numero(x.error_maximo)} ${x.unidad}`)}
        {@render dato(
          'Incertidumbre máxima',
          x.incertidumbre_maxima === null ? '' : `${numero(x.incertidumbre_maxima)} ${x.unidad}`,
        )}
        {@render dato(
          'Se calibra',
          `${x.cada_meses === 1 ? 'Cada mes' : `Cada ${x.cada_meses} meses`}: ${x.cada_motivo}`,
        )}
        {@render dato('Para qué no vale', x.restriccion)}
        {@render dato('Dónde está', x.ubicacion)}
        {@render dato('Quién lo guarda', x.custodio)}
        {@render dato('Número de serie', x.numero_serie)}
        {@render dato('Clase', x.clase)}
        {#if x.repuesto_id}
          <dt>Artículo del almacén</dt>
          <dd><a href={resolve('/almacen/[id]', { id: String(x.repuesto_id) })}>{x.repuesto}</a></dd>
        {/if}
      </dl>
    {/if}
  </Cargando>
{/if}

{#snippet dato(nombre: string, valor: string | null)}
  <dt>{nombre}</dt>
  <dd class:muted={!valor}>{valor || 'Sin apuntar'}</dd>
{/snippet}

<style>
  .motivo {
    display: grid;
    gap: 12px;
    max-width: 560px;
    margin: 12px 0;
  }
  label {
    display: grid;
    gap: 4px;
  }
  .linea {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 12px;
    align-items: center;
    padding: 8px 0;
    border-bottom: 1px solid var(--border);
  }
  details {
    padding: 8px 0;
    border-bottom: 1px solid var(--border);
  }
  summary {
    cursor: pointer;
  }
  .anulada {
    color: var(--muted);
  }
  dl {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
    gap: 8px 16px;
    max-width: 760px;
    margin: 0;
  }
  dt {
    color: var(--muted);
  }
  dd {
    margin: 0;
  }
</style>
