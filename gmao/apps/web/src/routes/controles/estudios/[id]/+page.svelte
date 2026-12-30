<script lang="ts">
  import { untrack } from 'svelte';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import {
    AVISOS,
    cifra,
    esDeMedidas,
    type FichaEstudio,
    GRAFICOS,
    indice,
    leerFilas,
    SENALES,
    veredicto,
  } from '#lib/features/calidad/estudios.ts';
  import FormEstudio from '#lib/features/calidad/FormEstudio.svelte';
  import GraficoControl from '#lib/features/calidad/GraficoControl.svelte';
  import Histograma from '#lib/features/calidad/Histograma.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaHora, fechaLocal } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Un proceso que se sigue: sus gráficas, qué señales hay, cuánto cabe en lo que se pide y qué se concluye. */
  const params = $derived({ id: Number(page.params.id) });
  let x = $state.raw<FichaEstudio | null>(null);
  let conApartados = $state(false);
  const leer = async () => {
    x = await api('GET', '/api/estudios/{id}', { params, query: conApartados ? { con_apartados: 1 } : {} });
  };
  const carga = $derived((void params, untrack(leer)));
  const form = new EstadoForm();
  let abierto = $state<'' | 'pegar' | 'limites' | 'cambiar' | 'conclusion'>('');
  let texto = $state('');
  let dia = $state(fechaLocal(new Date()));
  let elegido = $state<number | null>(null);
  let apartado = $state(false);
  let motivo = $state('');
  let nota = $state('');
  const hacer = (que: () => Promise<string>) =>
    form.run(async () => {
      avisos.ok(await que());
      [abierto, texto, elegido] = ['', '', null];
      await leer();
    });
  const abrir = (que: typeof abierto, t = '') => {
    [abierto, texto, elegido, form.error] = [que, t, null, ''];
  };
  const traer = () =>
    hacer(async () => {
      const r = await api('POST', '/api/estudios/{id}/traer', { params });
      const saltados = r.saltados ? `. ${r.saltados} no tienen bastantes medidas` : '';
      return r.nuevos
        ? `${r.nuevos === 1 ? 'Un punto nuevo' : `${r.nuevos} puntos nuevos`}${saltados}`
        : `No hay nada nuevo${saltados}`;
    });
  function pegar(ev: SubmitEvent) {
    ev.preventDefault();
    const filas = leerFilas(texto);
    const mala = filas.findIndex((f) => f.includes(null));
    if (mala >= 0) {
      form.error = `Fila ${mala + 1}: hay algo que no es un número`;
      return;
    }
    void hacer(async () => {
      const r = await api('POST', '/api/estudios/{id}/puntos', {
        params,
        body: { fecha: dia, filas: filas as number[][] },
      });
      return r.nuevos === 1 ? 'Un punto nuevo' : `${r.nuevos} puntos nuevos`;
    });
  }
  const mandar = (ev: SubmitEvent, que: 'limites' | 'conclusion') => {
    ev.preventDefault();
    void hacer(async () => {
      if (que === 'limites') await api('POST', '/api/estudios/{id}/limites', { params, body: { motivo: texto } });
      else await api('POST', '/api/estudios/{id}/conclusion', { params, body: { texto } });
      return 'Guardado';
    });
  };
  function elegir(numero: number) {
    const d = x?.datos.find((p) => p.numero === numero);
    if (!d) return;
    abrir('');
    [elegido, apartado, motivo, nota] = [numero, d.apartado, d.motivo, d.nota];
  }
  function guardarPunto(ev: SubmitEvent) {
    ev.preventDefault();
    const numero = elegido!;
    void hacer(async () => {
      await api('PUT', '/api/estudios/{id}/puntos/{numero}', {
        params: { ...params, numero },
        body: { apartado, motivo, nota },
      });
      return 'Guardado';
    });
  }
  const archivar = (archivado: boolean) =>
    hacer(async () => {
      await api('POST', '/api/estudios/{id}/estado', { params, body: { archivado } });
      return 'Hecho';
    });
  const pista = (e: FichaEstudio) =>
    e.grafico === 'p'
      ? 'Una fila por vez: cuántas malas y de cuántas. Por ejemplo, 2 50'
      : e.grafico === 'u'
        ? 'Una fila por vez: cuántos defectos y en cuántas unidades. Por ejemplo, 3 10'
        : e.grafico === 'x_r' || e.grafico === 'x_s'
          ? `Una fila por grupo, con ${e.tamano} medidas separadas por espacios`
          : 'Un número por fila';
  const senales = $derived(
    [...(x?.principal?.puntos ?? []), ...(x?.variacion?.puntos ?? [])].filter((p) => p.senales.length),
  );
</script>

<p><a href={resolve('/controles/estudios')}>← Procesos que se siguen</a></p>
<Cargando promesa={carga}>
  {#if x}
    {@const e = x}
    <h1>{e.nombre}</h1>
    <p>
      {#if e.archivado}<span class="chapa gris">Archivado</span>{/if}
      {e.caracteristica}{e.unidad ? ` (${e.unidad})` : ''}
      {#if e.activo_id}
        · <a href={resolve('/activos/[id]', { id: String(e.activo_id) })}>{e.activo}</a>{/if}
      {#if e.plan}· del plan de control «{e.plan}»{/if}
      <span class="muted">
        · {GRAFICOS[e.grafico].nombre}{e.tamano > 1 ? ` de ${e.tamano}` : ''}{e.por_que ? `: ${e.por_que}` : ''}
      </span>
    </p>
    {#if e.condiciones}<p class="texto muted">{e.condiciones}</p>{/if}

    {#if abierto === 'cambiar'}
      <FormEstudio
        estudio={e}
        alGuardar={() => {
          abierto = '';
          void leer();
        }}
        alCancelar={() => (abierto = '')}
      />
    {:else if e.puede}
      <div class="fila">
        {#if e.archivado}
          <button class="btn" type="button" disabled={form.ocupado} onclick={() => archivar(false)}>Recuperarlo</button>
        {:else}
          {#if e.plan_id}
            <button class="btn primario" type="button" disabled={form.ocupado} onclick={traer}>
              Traer las medidas nuevas
            </button>
          {/if}
          <button class="btn" class:primario={!e.plan_id} type="button" onclick={() => abrir('pegar')}>
            Pegar medidas
          </button>
          <button class="btn" type="button" onclick={() => abrir('cambiar')}>Cambiar</button>
          <button class="btn sutil" type="button" disabled={form.ocupado} onclick={() => archivar(true)}>
            Archivar
          </button>
        {/if}
      </div>
    {/if}
    {#if abierto === 'pegar'}
      <form class="paso" onsubmit={pegar}>
        <label>
          {pista(e)}
          <textarea required rows="6" aria-label="Medidas" bind:value={texto}></textarea>
        </label>
        <label>Cuándo se midió <CampoFecha required bind:value={dia} /></label>
        <div class="fila">
          <button class="btn primario" disabled={form.ocupado}>Añadir</button>
          <button class="btn sutil" type="button" onclick={() => abrir('')}>Cancelar</button>
        </div>
      </form>
    {/if}
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}

    {#if e.principal}
      <p>
        {#if senales.length}
          <span class="chapa alerta">Ha cambiado algo</span>
          Mira {senales.length === 1 ? 'el punto marcado' : 'los puntos marcados'} y apunta qué pasó.
        {:else}<span class="chapa bien">Sin señales</span> No se ve que haya cambiado nada.{/if}
      </p>
      <GraficoControl carta={e.principal} titulo={GRAFICOS[e.grafico].valor} {elegido} alElegir={elegir} />
      {#if e.variacion?.puntos.length}
        <GraficoControl carta={e.variacion} titulo={GRAFICOS[e.grafico].variacion ?? ''} {elegido} alElegir={elegir} />
      {/if}
      {#if elegido === null}
        <p class="muted">Pulsa un punto para ver de dónde sale.</p>
      {:else}
        {@const d = e.datos.find((p) => p.numero === elegido)}
        {@const s = new Set(senales.filter((p) => p.numero === elegido).flatMap((p) => p.senales))}
        {#if d}
          <form class="paso" onsubmit={guardarPunto}>
            <strong>Punto {d.numero}, {fecha(d.fecha)}</strong>
            <p>
              {d.valores.map(cifra).join(' · ')}{d.tamano ? ` de ${d.tamano}` : ''}
              {#if d.control_id}
                <a href={resolve('/controles/[id]', { id: String(d.control_id) })}>Ver el control {d.control_id}</a>
              {/if}
            </p>
            {#each s as k (k)}<p><span class="chapa alerta">{SENALES[k]}</span></p>{/each}
            {#if e.puede && !e.archivado}
              <label>Qué pasó y qué se hizo <textarea maxlength="1000" bind:value={nota}></textarea></label>
              <label class="marca">
                <input type="checkbox" bind:checked={apartado} /> No contarlo, porque se sabe qué lo causó
              </label>
              {#if apartado}
                <label>Qué lo causó <input required maxlength="500" bind:value={motivo} /></label>
              {/if}
              <div class="fila">
                <button class="btn primario" disabled={form.ocupado}>Guardar</button>
                <button class="btn sutil" type="button" onclick={() => (elegido = null)}>Cerrar</button>
              </div>
            {:else}
              {#if d.nota}<p class="texto">{d.nota}</p>{/if}
              {#if d.apartado}<p>No se cuenta: {d.motivo}</p>{/if}
            {/if}
          </form>
        {/if}
      {/if}
      {#if e.datos.some((d) => d.apartado)}
        <label class="marca">
          <input type="checkbox" bind:checked={conApartados} onchange={() => void leer()} />
          Ver cómo quedaría contando también los apartados
        </label>
      {/if}

      <section>
        <h2>Límites</h2>
        {#if e.limites[0]}
          {@const l = e.limites[0]}
          <p>
            Fijados con {l.puntos} puntos, hasta el {l.hasta}: {l.motivo}
            <span class="muted">({l.aprobado_por ?? ''} · {fechaHora(l.creado)})</span>
          </p>
          <p class="muted">No se mueven con lo que llegue después: así se ve si el proceso cambia.</p>
        {:else}
          <p>
            Se calculan con todo lo que hay, así que cambian con cada punto. Cuando el proceso vaya bien, fíjalos.
            {e.datos.length < 25 ? 'Conviene tener al menos 25 puntos.' : ''}
          </p>
        {/if}
        {#if abierto === 'limites'}
          <form class="paso" onsubmit={(ev) => mandar(ev, 'limites')}>
            {#if senales.length}<p>Hay señales. Fíjalos solo si sabes qué pasó.</p>{/if}
            <label>
              Por qué valen
              <input required maxlength="500" placeholder="Máquina ajustada y herramienta nueva" bind:value={texto} />
            </label>
            <div class="fila">
              <button class="btn primario" disabled={form.ocupado}>Fijar</button>
              <button class="btn sutil" type="button" onclick={() => abrir('')}>Cancelar</button>
            </div>
          </form>
        {:else if e.puede && !e.archivado}
          <button class="btn" type="button" onclick={() => abrir('limites')}>
            {e.limites.length ? 'Calcularlos otra vez y fijarlos' : 'Fijarlos'}
          </button>
        {/if}
        {#if e.limites.length > 1}
          <details>
            <summary>Los de antes</summary>
            <ul>
              {#each e.limites.slice(1) as l (l.numero)}
                <li>
                  Centro {cifra(l.centro)}, con {l.puntos} puntos: {l.motivo}
                  <span class="muted">({l.aprobado_por ?? ''} · {fechaHora(l.creado)})</span>
                </li>
              {/each}
            </ul>
          </details>
        {/if}
      </section>
    {:else}
      <p class="muted">Todavía no hay bastantes medidas para dibujar nada: hacen falta al menos dos puntos.</p>
    {/if}

    {#if e.capacidad && (e.min !== null || e.max !== null)}
      {@const c = e.capacidad}
      {@const v = veredicto(c, e.objetivo)}
      <section>
        <h2>Si cabe en lo que se pide</h2>
        {#if v}<p><span class="chapa {v.tono}">{v.texto}</span></p>{/if}
        {#if c.avisos.length}
          <ul>
            {#each c.avisos as a (a)}<li>
                {AVISOS[a]}{a === 'pocos' ? `: ${c.n} de ${e.de_maquina ? 50 : 100}` : ''}.
              </li>{/each}
          </ul>
        {/if}
        <Histograma
          valores={e.datos.flatMap((d) => (d.apartado && !conApartados ? [] : d.valores))}
          min={e.min}
          max={e.max}
          unidad={e.unidad}
        />
        <div class="tabla-ancha">
          <table>
            <tbody>
              {#if e.de_maquina}
                <tr>
                  <td><b>Cm</b></td><td>{indice(c.pp)}</td><td>Lo que cabría si estuviera centrado</td>
                </tr>
                <tr><td><b>Cmk</b></td><td>{indice(c.ppk)}</td><td>Lo que cabe tal como está</td></tr>
              {:else}
                <tr>
                  <td><b>Pp y Ppk</b></td>
                  <td>{indice(c.pp)} y {indice(c.ppk)}</td>
                  <td>Lo que ha dado de verdad: si estuviera centrado, y tal como está</td>
                </tr>
                <tr>
                  <td><b>Cp y Cpk</b></td>
                  <td>{indice(c.cp)} y {indice(c.cpk)}</td>
                  <td>Lo que daría si no cambiara nada entre un rato y otro</td>
                </tr>
              {/if}
              <tr>
                <td><b>Media</b></td><td>{cifra(c.media)} {e.unidad}</td>
                <td>De {c.n} medidas, entre {cifra(c.minimo)} y {cifra(c.maximo)}</td>
              </tr>
              <tr>
                <td><b>Desviación</b></td><td>{cifra(c.sigma_total)} {e.unidad}</td>
                <td>{cifra(c.sigma_dentro)} mirando solo de una medida a otra cercana</td>
              </tr>
              {#if c.normalidad}
                <tr>
                  <td><b>Reparto normal</b></td><td>p = {cifra(Number(c.normalidad.p.toFixed(4)))}</td>
                  <td>Por debajo de 0,05 no lo parece (prueba de Anderson-Darling)</td>
                </tr>
              {/if}
            </tbody>
          </table>
        </div>
      </section>
    {:else if esDeMedidas(e.grafico) && e.principal}
      <p class="muted">Si pones el mínimo o el máximo que se pide, se calcula también si el proceso cabe.</p>
    {/if}

    <section>
      <h2>Conclusión</h2>
      {#if abierto === 'conclusion'}
        <form class="paso" onsubmit={(ev) => mandar(ev, 'conclusion')}>
          <label>Qué se decide <textarea maxlength="2000" bind:value={texto}></textarea></label>
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado}>Guardar</button>
            <button class="btn sutil" type="button" onclick={() => abrir('')}>Cancelar</button>
          </div>
        </form>
      {:else}
        {#if e.conclusion}
          <p class="texto">{e.conclusion}</p>
          <p class="muted">{e.concluido_por ?? ''}{e.concluido ? ` · ${fechaHora(e.concluido)}` : ''}</p>
        {:else}<p class="muted">Todavía sin escribir.</p>{/if}
        {#if e.puede && !e.archivado}
          <button class="btn" type="button" onclick={() => abrir('conclusion', e.conclusion)}>
            {e.conclusion ? 'Cambiarla' : 'Escribirla'}
          </button>
        {/if}
      {/if}
    </section>

    {#if e.datos.length}
      <details>
        <summary>Todos los puntos</summary>
        <div class="tabla-ancha">
          <table>
            <thead><tr><th>Punto</th><th>Fecha</th><th>Medidas</th><th>Qué pasó</th></tr></thead>
            <tbody>
              {#each e.datos as d (d.numero)}
                <tr>
                  <td>{d.numero}</td>
                  <td>{fecha(d.fecha)}</td>
                  <td>{d.valores.map(cifra).join(' · ')}{d.tamano ? ` de ${d.tamano}` : ''}</td>
                  <td>{[d.apartado ? `No se cuenta: ${d.motivo}` : '', d.nota].filter(Boolean).join('. ')}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </details>
    {/if}
  {/if}
</Cargando>

<style>
  .paso {
    display: grid;
    gap: 12px;
    max-width: 640px;
    padding: 14px 16px;
    margin: 12px 0;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--hoja);
  }
  .paso label:not(.marca) {
    display: grid;
    gap: 4px;
  }
  .paso p {
    margin: 0;
  }
  .texto {
    white-space: pre-line;
  }
  section {
    margin-top: 20px;
  }
  details {
    margin-top: 14px;
  }
  summary {
    cursor: pointer;
    font-weight: 600;
  }
</style>
