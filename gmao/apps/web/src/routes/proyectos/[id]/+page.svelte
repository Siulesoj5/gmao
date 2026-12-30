<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import { diaMes } from '#lib/features/almacen/vistas.ts';
  import Adjuntos from '#lib/features/adjuntos/Adjuntos.svelte';
  import Acciones from '#lib/features/calidad/Acciones.svelte';
  import LineaMes from '#lib/features/indicadores/LineaMes.svelte';
  import Entregas from '#lib/features/mejora/Entregas.svelte';
  import FormProyecto from '#lib/features/mejora/FormProyecto.svelte';
  import {
    avance,
    ESTADOS_PROYECTO,
    FASES,
    type FichaProyecto,
    METODOS,
    type Paso,
    QUE_PASO,
  } from '#lib/features/mejora/proyectos.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaHora, fechaLocal, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Un proyecto de mejora: por qué fase va, qué falta para pasar a la siguiente y si el número se mueve. */
  const sesion = leerSesion();
  const params = $derived({ id: Number(page.params.id) });
  let ficha = $state.raw<FichaProyecto | null>(null);
  let editando = $state(false);
  let pasando = $state<Paso | null>(null);
  let texto = $state('');
  let midiendo = $state(false);
  let dia = $state(fechaLocal());
  let valor = $state<number | null>(null);
  let nota = $state('');
  const form = new EstadoForm();
  const leer = async () => {
    ficha = await api('GET', '/api/proyectos/{id}', { params });
  };
  const carga = $derived((void params, leer()));
  const hacer = (que: () => Promise<unknown>, dicho: string) =>
    form.run(async () => {
      await que();
      avisos.ok(dicho);
      await leer();
    });
  const abrir = (que: Paso | null) => {
    [pasando, texto, form.error] = [que, '', ''];
  };
  function pasar(e: SubmitEvent) {
    e.preventDefault();
    void hacer(async () => {
      await api('POST', '/api/proyectos/{id}/paso', { params, body: { que: pasando!, texto: texto.trim() } });
      abrir(null);
    }, 'Hecho');
  }
  function medir(e: SubmitEvent) {
    e.preventDefault();
    void hacer(async () => {
      await api('POST', '/api/proyectos/{id}/medidas', { params, body: { fecha: dia, valor: valor!, nota } });
      [midiendo, valor, nota] = [false, null, ''];
    }, 'Medida apuntada');
  }
  const quitar = (medida: number) =>
    hacer(
      () => api('DELETE', '/api/proyectos/{id}/medidas/{medida}', { params: { ...params, medida } }),
      'Medida quitada',
    );
  const PREGUNTA: Record<Paso, string> = {
    pasar: 'Qué se ha hecho en esta fase',
    volver: 'Por qué se vuelve atrás',
    otra_vuelta: 'Por qué hace falta otra vuelta',
    cerrar: 'Qué se ha aprendido, para la próxima vez',
    cancelar: 'Por qué se deja',
  };
</script>

<p><a href={resolve('/proyectos')}>← Proyectos de mejora</a></p>
<Cargando promesa={carga}>
  {#if ficha && editando}
    <FormProyecto
      inicial={ficha}
      alGuardar={() => {
        editando = false;
        void leer();
      }}
      alCancelar={() => (editando = false)}
    />
  {:else if ficha}
    {@const x = ficha}
    {@const abierto = x.estado === 'abierto'}
    {@const fases = METODOS[x.metodo].fases as readonly FichaProyecto['fase'][]}
    {@const n = fases.indexOf(x.fase)}
    {@const v = avance(x.logro)}
    <h1>{x.titulo}</h1>
    <p>
      <span class="chapa {ESTADOS_PROYECTO[x.estado].tono}">{ESTADOS_PROYECTO[x.estado].nombre}</span>
      {x.responsable ? `Lo lleva ${x.responsable}` : 'Nadie lo lleva todavía'}{x.fecha_limite
        ? `, para el ${fecha(x.fecha_limite)}`
        : ''}
      {#if abierto && x.puede_cambiar}
        <button class="btn sutil" type="button" onclick={() => (editando = true)}>Cambiar</button>
      {/if}
    </p>
    <p>{x.problema}</p>
    {#if x.aprendido}<p><strong>Qué se aprendió:</strong> {x.aprendido}</p>{/if}

    <ol class="fases" aria-label="Fases">
      {#each fases as f, i (f)}
        <li class:hecha={i < n || x.estado === 'cerrado'} aria-current={abierto && i === n ? 'step' : undefined}>
          {FASES[f].nombre}
        </li>
      {/each}
    </ol>
    {#if abierto}
      <p>
        {#if x.vuelta > 1}<b>Vuelta {x.vuelta}.</b>{/if}
        {FASES[x.fase].ayuda}
      </p>
      {#if x.falta.length}<p class="aviso">Falta {x.falta.join(', ')}.</p>{/if}
      {#if pasando}
        <form onsubmit={pasar}>
          <label>{PREGUNTA[pasando]} <textarea required maxlength="2000" bind:value={texto}></textarea></label>
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado}>Guardar</button>
            <button class="btn sutil" type="button" onclick={() => abrir(null)}>Dejarlo</button>
          </div>
        </form>
      {:else if x.puede_llevar}
        <div class="fila">
          {#if n < fases.length - 1}
            <button class="btn primario" type="button" disabled={x.falta.length > 0} onclick={() => abrir('pasar')}>
              Pasar a {FASES[fases[n + 1]!].nombre.toLowerCase()}
            </button>
          {:else}
            {#if x.puede_cambiar}
              <button class="btn primario" type="button" disabled={x.falta.length > 0} onclick={() => abrir('cerrar')}>
                Terminar el proyecto
              </button>
            {/if}
            <button class="btn" type="button" disabled={x.falta.length > 0} onclick={() => abrir('otra_vuelta')}>
              Dar otra vuelta
            </button>
          {/if}
          {#if n > 0}
            <button class="btn sutil" type="button" onclick={() => abrir('volver')}>Volver atrás</button>
          {/if}
          {#if x.puede_cambiar}
            <button class="btn sutil" type="button" onclick={() => abrir('cancelar')}>Cancelar el proyecto</button>
          {/if}
        </div>
      {/if}
    {/if}
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}

    <h2>{x.medida}</h2>
    <p>
      <span class="chapa {v.tono}">{v.texto}</span>
      {#if x.partida !== null}
        Al empezar, <b>{numero(x.partida)}</b>
        {x.unidad}{x.partida_fuente ? ` (${x.partida_fuente})` : ''}.
      {/if}
      {#if x.objetivo !== null}Se quiere llegar a <b>{numero(x.objetivo)}</b> {x.unidad}.{/if}
      {#if x.ultimo !== null}Ahora, <b>{numero(x.ultimo)}</b> {x.unidad}.{/if}
    </p>
    {#if x.medidas.length}
      <div class="grafica">
        <LineaMes
          titulo="{x.medida}: últimas medidas"
          unidad={x.unidad}
          puntos={[
            ...(x.partida === null || x.medidas.length > 11
              ? []
              : [{ clave: 'inicio', etiqueta: 'Al empezar', valor: x.partida }]),
            ...x.medidas
              .slice(-12)
              .map((m) => ({ clave: `${m.fecha} ${m.id}`, etiqueta: diaMes(m.fecha), valor: m.valor })),
          ]}
        />
      </div>
      <details>
        <summary>Ver las medidas ({x.medidas.length})</summary>
        <ul class="medidas">
          {#each x.medidas as m (m.id)}
            <li>
              {fecha(m.fecha)}: <b>{numero(m.valor)}</b>
              {x.unidad}
              {#if m.nota}· {m.nota}{/if}
              <span class="muted">{m.usuario ?? ''}</span>
              {#if abierto && x.puede_llevar}
                <button class="btn sutil" type="button" disabled={form.ocupado} onclick={() => quitar(m.id)}>
                  Quitar
                </button>
              {/if}
            </li>
          {/each}
        </ul>
      </details>
    {/if}
    {#if midiendo}
      <form onsubmit={medir}>
        <label>Día <CampoFecha required bind:value={dia} /></label>
        <label>
          Cuánto da{x.unidad ? `, en ${x.unidad}` : ''} <input type="number" step="any" required bind:value={valor} />
        </label>
        <label>Nota <input maxlength="300" placeholder="De dónde sale" bind:value={nota} /></label>
        <div class="fila">
          <button class="btn primario" disabled={form.ocupado}>Guardar</button>
          <button class="btn sutil" type="button" onclick={() => (midiendo = false)}>Cancelar</button>
        </div>
      </form>
    {:else if abierto && x.puede_llevar}
      <button class="btn" type="button" onclick={() => (midiendo = true)}>Apuntar una medida</button>
    {/if}

    <Entregas proyecto={x} alCambiar={() => void leer()} />
    <Adjuntos
      entidad="proyecto"
      id={x.id}
      yo={sesion.yo!.id}
      puedeSubir={abierto && x.puede_llevar}
      puedeBorrarTodo={abierto && x.puede_cambiar}
      puedeFirmar={x.puede_cambiar}
    />

    <h2>Acciones</h2>
    {#key x}
      <Acciones
        acciones={x.lista_acciones}
        de={{ proyecto_id: x.id }}
        {abierto}
        puede={x.puede_cambiar}
        alCambiar={() => void leer()}
      />
    {/key}

    {#if x.analisis_id}
      <h2>Causa</h2>
      <p><a href={resolve('/mejora/[id]', { id: String(x.analisis_id) })}>{x.analisis}</a></p>
    {/if}
    {#if x.pasos.length}
      <h2>Qué se ha ido haciendo</h2>
      <ul class="medidas">
        {#each x.pasos as p, i (i)}
          <li>
            <b>{QUE_PASO[p.que]} {FASES[p.fase].nombre.toLowerCase()}</b>{p.vuelta > 1 ? `, vuelta ${p.vuelta}` : ''}: {p.texto}
            <div class="muted">{p.usuario ?? ''}, {fechaHora(p.creado)}</div>
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
</Cargando>

<style>
  .fases {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    list-style: none;
    padding: 0;
  }
  .fases li {
    padding: 6px 14px;
    border: 1px solid var(--border);
    border-radius: 6px;
    color: var(--muted);
  }
  .fases .hecha {
    background: var(--panel-2);
    color: var(--text);
  }
  .fases [aria-current] {
    border-color: var(--accent);
    color: var(--text);
    font-weight: 600;
  }
  form {
    display: grid;
    gap: 12px;
    max-width: 480px;
    margin: 12px 0;
  }
  form label {
    display: grid;
    gap: 4px;
  }
  .grafica {
    max-width: 640px;
  }
  .medidas {
    list-style: none;
    padding: 0;
  }
  .medidas li {
    padding: 8px 0;
    border-bottom: 1px solid var(--border);
  }
</style>
