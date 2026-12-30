<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import HojaMedidas from '#lib/features/instrumentos/HojaMedidas.svelte';
  import { DECISIONES, estadoEstudio, type FichaMedicion, TIPOS_ESTUDIO } from '#lib/features/instrumentos/medicion.ts';
  import Resultado from '#lib/features/instrumentos/Resultado.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Un estudio de medición: las casillas, lo que sale y la decisión de quien lo cierra. */
  const params = $derived({ id: Number(page.params.id), estudio: Number(page.params.estudio) });
  let ficha = $state.raw<FichaMedicion | null>(null);
  let version = $state(0);
  let pide = $state<'cerrar' | 'anular' | null>(null);
  let decision = $state<keyof typeof DECISIONES>('sirve');
  let conclusion = $state('');
  const form = new EstadoForm();
  const leer = async () => {
    ficha = await api('GET', '/api/instrumentos/{id}/estudios/{estudio}', { params });
    version++;
  };
  const carga = $derived((void params, leer()));
  function enviar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/instrumentos/{id}/estudios/{estudio}/estado', {
        params,
        body: { accion: pide!, conclusion, ...(pide === 'cerrar' ? { decision } : {}) },
      });
      avisos.ok('Hecho');
      [pide, conclusion] = [null, ''];
      await leer();
    });
  }
</script>

<Cargando promesa={carga}>
  {#if ficha}
    {@const x = ficha}
    {@const e = estadoEstudio(x)}
    {@const sale = Boolean(x.repetir || x.sesgo || x.estabilidad)}
    <p><a href={resolve('/instrumentos/[id]', { id: String(x.instrumento_id) })}>← {x.instrumento}</a></p>
    <h1>{x.titulo}</h1>
    <p><span class="chapa {e.tono}">{e.nombre}</span> {TIPOS_ESTUDIO[x.tipo].pregunta}</p>
    {#if x.conclusion}
      <p class="texto">{x.conclusion}</p>
      <p class="muted">{x.cerrado_por ?? 'Alguien'}, {fechaHora(x.cerrado!)}</p>
    {/if}

    <h2>Qué sale</h2>
    <Resultado estudio={x} />
    {#if x.puede && x.estado !== 'anulado'}
      {#if pide}
        <form class="cierre" onsubmit={enviar}>
          {#if pide === 'cerrar'}
            <label>
              Para lo que se usa
              <select bind:value={decision}>
                {#each Object.entries(DECISIONES) as [v, d] (v)}<option value={v}>{d.nombre}</option>{/each}
              </select>
            </label>
          {/if}
          <label>
            {pide === 'cerrar' ? 'Por qué, y qué se va a hacer' : 'Por qué se anula'}
            <textarea required maxlength="2000" bind:value={conclusion}></textarea>
          </label>
          {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado}>{pide === 'cerrar' ? 'Cerrarlo' : 'Anularlo'}</button>
            <button class="btn sutil" type="button" onclick={() => (pide = null)}>Cancelar</button>
          </div>
        </form>
      {:else}
        <div class="fila">
          {#if x.estado === 'abierto' && sale}
            <button class="btn" type="button" onclick={() => (pide = 'cerrar')}>Decidir y cerrarlo</button>
          {/if}
          <button class="btn sutil" type="button" onclick={() => (pide = 'anular')}>Anularlo</button>
        </div>
      {/if}
    {/if}

    <h2>Medidas</h2>
    {#if x.puede && x.estado === 'abierto'}
      {#key version}<HojaMedidas estudio={x} alGuardar={() => void leer()} />{/key}
    {:else if x.medidas.length}
      <details>
        <summary>Ver las {x.medidas.length} medidas</summary>
        <div class="tabla-ancha">
          <table>
            <thead>
              <tr>
                <th>{x.tipo === 'estabilidad' ? 'Día' : 'Pieza'}</th>
                {#if x.tipo === 'repetir'}<th>Quién</th>{/if}
                <th class="num">Vez</th>
                <th class="num">Medida</th>
              </tr>
            </thead>
            <tbody>
              {#each x.medidas as m (`${m.pieza}:${m.persona}:${m.repeticion}`)}
                <tr>
                  <td>{m.fecha ? fecha(m.fecha) : m.pieza + 1}</td>
                  {#if x.tipo === 'repetir'}<td>{x.personas[m.persona]}</td>{/if}
                  <td class="num">{m.repeticion + 1}</td>
                  <td class="num">{m.valor.toLocaleString('es-ES', { maximumSignificantDigits: 8 })}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </details>
    {:else}
      <p class="muted">Todavía ninguna.</p>
    {/if}

    <h2>Cómo se ha hecho</h2>
    <p class="texto">{x.diseno}</p>
    {#if x.supuestos}<p class="texto">Se da por supuesto: {x.supuestos}</p>{/if}
    <p class="muted">
      {[
        `Empezado el ${fecha(x.fecha)}`,
        x.tipo === 'repetir' && `${x.piezas} piezas, ${x.personas.length} personas y ${x.repeticiones} veces`,
        x.tolerancia !== null && `tolerancia ${x.tolerancia.toLocaleString('es-ES')} ${x.unidad}`,
      ]
        .filter(Boolean)
        .join(' · ')}
    </p>
  {/if}
</Cargando>

<style>
  .cierre {
    display: grid;
    gap: 12px;
    max-width: 560px;
  }
  .cierre label {
    display: grid;
    gap: 4px;
  }
  .texto {
    white-space: pre-line;
    max-width: 80ch;
  }
</style>
