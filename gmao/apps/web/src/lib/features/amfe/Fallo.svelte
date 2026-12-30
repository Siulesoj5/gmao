<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import Acciones from '#lib/features/calidad/Acciones.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import FormFallo from './FormFallo.svelte';
  import Puntos from './Puntos.svelte';
  import { EJES, type Eje, type Fallo, type FichaAmfe, significa, SITUACIONES } from './vista.ts';

  /** Un fallo posible: qué pasaría, cuántos puntos tiene, por qué, y qué se hace con él. */
  let { amfe: x, fallo: f, alCambiar }: { amfe: FichaAmfe; fallo: Fallo; alCambiar: () => void } = $props();
  let abierto = $state<'puntuar' | 'aceptar' | 'quitar' | 'cambiar' | null>(null);
  let motivo = $state('');
  let puntos = $state({ gravedad: 0, frecuencia: 0, deteccion: 0 });
  const form = new EstadoForm();
  const abrir = (que: typeof abierto) => {
    puntos = { gravedad: f.gravedad, frecuencia: f.frecuencia, deteccion: f.deteccion };
    [abierto, motivo, form.error] = [que, '', ''];
  };
  const PREGUNTA = {
    puntuar: 'Por qué cambia',
    aceptar: 'Por qué se deja así',
    quitar: 'Por qué se quita',
  } as const;
  function decidir(e: SubmitEvent, que: keyof typeof PREGUNTA) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/amfes/{id}/filas/{fila}/decidir', {
        params: { id: x.id, fila: f.id },
        body: { que, motivo: motivo.trim(), ...(que === 'puntuar' ? puntos : {}) },
      });
      avisos.ok('Guardado');
      abierto = null;
      alCambiar();
    });
  }
</script>

<article>
  <header>
    <span class="nota" title="Gravedad × frecuencia × si se ve venir">{f.npr}</span>
    <div>
      <h3>{f.fallo}</h3>
      <p class="muted">{f.elemento ? `${f.elemento}. ` : ''}{f.funcion}</p>
    </div>
    <span class="chapa {SITUACIONES[f.situacion].tono}">{SITUACIONES[f.situacion].nombre}</span>
  </header>
  <p><b>Qué pasaría:</b> {f.efecto}</p>
  {#if f.causa}<p><b>Por qué:</b> {f.causa}</p>{/if}
  {#if f.control}<p><b>Qué se hace ya:</b> {f.control}</p>{/if}
  {#if f.aceptado}<p><b>Se deja así:</b> {f.aceptado}</p>{/if}
  {#if f.averias !== null}
    <p class="muted">
      En el último año, {f.averias === 0
        ? 'esta pieza no ha tenido averías'
        : `esta pieza ha tenido ${f.averias} ${f.averias === 1 ? 'avería' : 'averías'}`}.
    </p>
  {/if}
  <details>
    <summary>Puntos y acciones{f.acciones.length ? ` (${f.acciones.length})` : ''}</summary>
    <ul>
      {#each Object.entries(EJES) as [k, n] (k)}
        <li>{n}: <b>{f[k as Eje]}</b>, {significa(x.escala, k as Eje, f[k as Eje]).toLowerCase()}</li>
      {/each}
    </ul>
    {#if f.veces.length > 1}
      <ul>
        {#each f.veces as v, i (i)}
          <li class="muted">
            {fecha(v.creado)}: {v.npr}{v.motivo ? `. ${v.motivo}` : ', la primera vez'}{v.usuario
              ? ` (${v.usuario})`
              : ''}
          </li>
        {/each}
      </ul>
    {/if}
    {#key f}
      <Acciones
        acciones={f.acciones}
        de={{ amfe_fila_id: f.id }}
        abierto={x.puede_cambiar}
        puede={x.puede_cambiar}
        {alCambiar}
      />
    {/key}
  </details>
  {#if abierto === 'cambiar'}
    <FormFallo
      amfe={x}
      fallo={f}
      alGuardar={() => {
        abierto = null;
        alCambiar();
      }}
      alCancelar={() => (abierto = null)}
    />
  {:else if abierto}
    {@const que = abierto}
    <form onsubmit={(e) => decidir(e, que)}>
      {#if que === 'puntuar'}<Puntos escala={x.escala} bind:puntos />{/if}
      <label>{PREGUNTA[que]} <input required maxlength="500" bind:value={motivo} /></label>
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      <div class="fila">
        <button class="btn primario" disabled={form.ocupado}>{que === 'quitar' ? 'Quitar' : 'Guardar'}</button>
        <button class="btn sutil" type="button" onclick={() => (abierto = null)}>Cancelar</button>
      </div>
    </form>
  {:else if x.puede_cambiar}
    <div class="fila">
      <button class="btn" type="button" onclick={() => abrir('puntuar')}>Volver a puntuar</button>
      {#if f.situacion === 'sin_decidir'}
        <button class="btn" type="button" onclick={() => abrir('aceptar')}>Dejarlo así</button>
      {/if}
      <button class="btn sutil" type="button" onclick={() => abrir('cambiar')}>Cambiar</button>
      <button class="btn sutil" type="button" onclick={() => abrir('quitar')}>Quitar</button>
    </div>
  {/if}
</article>

<style>
  article {
    padding: 14px 0;
    border-bottom: 1px solid var(--border);
  }
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
    margin-bottom: 8px;
  }
  header div {
    flex: 1 1 200px;
  }
  h3,
  header p {
    margin: 0;
  }
  .nota {
    min-width: 48px;
    padding: 6px 8px;
    border-radius: 6px;
    background: var(--panel-2);
    font-size: 18px;
    font-weight: 600;
    text-align: center;
  }
  p {
    margin: 0 0 6px;
  }
  details {
    margin: 8px 0 12px;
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
</style>
