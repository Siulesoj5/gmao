<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import FormPunto from '#lib/features/preventivo/FormPunto.svelte';
  import Gamas from '#lib/features/preventivo/Gamas.svelte';
  import Reglamentario from '#lib/features/preventivo/Reglamentario.svelte';
  import { NIVELES } from '#lib/features/preventivo/etiquetas.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Mantenimiento preventivo según la UNE-EN 13306:2018, que lo divide en dos:
   * - Sistemático (predeterminado, 7.3): planes por calendario (cada N días) o por uso (cada N horas de máquina).
   * - Basado en la condición (7.4): puntos de medida con umbrales de alerta y alarma. Su variante predictiva (7.5)
   *   extrapola la tendencia de las medidas y crea la orden antes de que se llegue a la alarma.
   * Cada hora el servidor crea las órdenes que tocan; aquí también se puede pedir en el momento.
   */
  const FRECUENCIA = { dias: 'días', meses: 'meses', horas: 'h de uso' } as const;
  const sesion = leerSesion();
  const gestiona = sesion.puede('preventivo.gestionar');
  const mide = sesion.puede('preventivo.medir');
  type Pestana = 'sistematico' | 'condicion' | 'gamas' | 'reglamentario';
  const VISTAS: readonly Pestana[] = ['sistematico', 'condicion', 'gamas', 'reglamentario'];
  const vista = page.url.searchParams.get('vista') as Pestana | null;
  let pestana = $state<Pestana>(vista && VISTAS.includes(vista) ? vista : 'sistematico');
  let version = $state(0);
  const planes = $derived.by(() => {
    void version;
    return api('GET', '/api/planes').then((l) => l.filter((p) => !p.tipo_inspeccion));
  });
  const gamas = gestiona
    ? api('GET', '/api/gamas')
        .then((l) => l.filter((g) => g.activo))
        .catch(() => [])
    : Promise.resolve([]);
  const puntos = $derived.by(() => {
    void version;
    return pestana === 'condicion' ? api('GET', '/api/puntos') : Promise.resolve([]);
  });
  const activos = api('GET', '/api/activos');
  const especialidades = api('GET', '/api/maestros/{lista}', { params: { lista: 'especialidades' } });
  let especialidad = $state('');
  let nuevoPunto = $state(false);

  // Medida rápida desde la lista.
  let midiendo = $state(0);
  let valor = $state<number | null>(null);
  const formMedida = new EstadoForm();
  function medir(e: SubmitEvent, id: number) {
    e.preventDefault();
    void formMedida.run(async () => {
      const r = await api('POST', '/api/puntos/{id}/lecturas', { params: { id }, body: { valor: valor ?? 0 } });
      avisos.ok(
        r.orden_id
          ? `Medida guardada: ${NIVELES[r.nivel].nombre.toLowerCase()}. Se ha creado la orden ${r.orden_id}`
          : `Medida guardada: ${NIVELES[r.nivel].nombre.toLowerCase()}`,
      );
      midiendo = 0;
      valor = null;
      version++;
    });
  }

  let nuevo = $state(false);
  let activo_id = $state(0);
  let titulo = $state('');
  let instrucciones = $state('');
  let frecuencia_tipo = $state<'dias' | 'meses' | 'horas'>('dias');
  let frecuencia_valor = $state<number | null>(null);
  let gama_id = $state(0);
  const form = new EstadoForm();

  function crear(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/planes', {
        body: {
          activo_id,
          titulo: titulo.trim(),
          instrucciones,
          frecuencia_tipo,
          frecuencia_valor: frecuencia_valor ?? 0,
          especialidad,
          ...(gama_id ? { gama_id } : {}),
        },
      });
      avisos.ok('Plan creado');
      nuevo = false;
      titulo = '';
      instrucciones = '';
      version++;
    });
  }

  async function generar() {
    const r = await api('POST', '/api/planes/generar');
    avisos.ok(
      r.creadas
        ? `Creadas ${r.creadas} órdenes: ${r.sistematicas} sistemáticas y ${r.condicionales} por condición`
        : 'No toca ninguna todavía',
    );
    version++;
  }
</script>

<div class="fila cabeza">
  <h1>Preventivo</h1>
  {#if gestiona}
    <span class="fila">
      <button class="btn" type="button" onclick={generar}>Generar las que tocan</button>
      {#if pestana === 'sistematico'}
        <button class="btn primario" type="button" onclick={() => (nuevo = !nuevo)}>Nuevo plan</button>
      {:else if pestana === 'condicion'}
        <button class="btn primario" type="button" onclick={() => (nuevoPunto = !nuevoPunto)}>
          Nuevo punto de medida
        </button>
      {/if}
    </span>
  {/if}
</div>

<div class="pestanas" role="group" aria-label="Tipo de preventivo">
  <button type="button" aria-pressed={pestana === 'sistematico'} onclick={() => (pestana = 'sistematico')}>
    Sistemático
  </button>
  <button type="button" aria-pressed={pestana === 'condicion'} onclick={() => (pestana = 'condicion')}>
    Condicional y predictivo
  </button>
  <button type="button" aria-pressed={pestana === 'gamas'} onclick={() => (pestana = 'gamas')}>Gamas</button>
  <button type="button" aria-pressed={pestana === 'reglamentario'} onclick={() => (pestana = 'reglamentario')}>
    Inspecciones obligatorias
  </button>
</div>

{#if pestana === 'sistematico'}
  {#if nuevo}
    <form class="panel plan" onsubmit={crear}>
      <div class="rejilla">
        <label class="campo">
          <span>Máquina</span>
          <select required bind:value={activo_id}>
            <option value={0} disabled>Elige…</option>
            {#await activos then lista}
              {#each lista as a (a.id)}<option value={a.id}>{a.codigo} · {a.nombre}</option>{/each}
            {/await}
          </select>
        </label>
        <label class="campo"><span>Tarea</span><input required maxlength="160" bind:value={titulo} /></label>
        <label class="campo">
          <span>Cada</span>
          <span class="fila">
            <input type="number" min="1" required bind:value={frecuencia_valor} />
            <select bind:value={frecuencia_tipo}>
              <option value="dias">días</option>
              <option value="meses">meses</option>
              <option value="horas">horas de uso</option>
            </select>
          </span>
        </label>
        <label class="campo">
          <span>Especialidad</span>
          <select bind:value={especialidad}>
            <option value="">Cualquiera</option>
            {#await especialidades then m}
              {#each m.filas.filter((x) => x.activo) as x (x.codigo)}<option value={x.codigo}>{x.nombre}</option>{/each}
            {/await}
          </select>
        </label>
      </div>
      {#await gamas then lista}
        {#if lista.length}
          <label class="campo">
            <span>Gama (checklist, horas y repuestos de cada orden)</span>
            <select bind:value={gama_id}>
              <option value={0}>Sin gama</option>
              {#each lista as g (g.id)}<option value={g.id}>{g.codigo} · {g.nombre}</option>{/each}
            </select>
          </label>
        {/if}
      {/await}
      <label class="campo"><span>Instrucciones</span><textarea bind:value={instrucciones}></textarea></label>
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      <div><button class="btn primario" disabled={form.ocupado}>Crear plan</button></div>
    </form>
  {/if}

  <Cargando promesa={planes}>
    {#snippet children(lista)}
      <table>
        <thead>
          <tr><th>Máquina</th><th>Tarea</th><th>Frecuencia</th><th>Última vez</th><th>Próxima</th><th>Estado</th></tr>
        </thead>
        <tbody>
          {#each lista as p (p.id)}
            <tr>
              <td>{p.activo_codigo}</td>
              <td>
                {p.titulo}
                {#if p.gama}<div class="muted">Gama: {p.gama}</div>{/if}
              </td>
              <td>cada {numero(p.frecuencia_valor)} {FRECUENCIA[p.frecuencia_tipo]}</td>
              <td>{p.frecuencia_tipo === 'horas' ? `${numero(p.ultimas_horas)} h` : fecha(p.ultima_fecha)}</td>
              <td>
                {p.proxima_fecha
                  ? fecha(p.proxima_fecha)
                  : `${numero(p.proximas_horas)} h (ahora ${numero(p.horas_uso)} h)`}
              </td>
              <td>
                {#if !p.activo}<span class="chapa">Parado</span>
                {:else if p.vencido}<span class="chapa alerta">Toca</span>
                {:else}<span class="chapa bien">Al día</span>{/if}
                {#if p.orden_abierta}
                  <a href={resolve('/ordenes/[id]', { id: String(p.orden_abierta) })}>OT {p.orden_abierta}</a>
                {/if}
              </td>
            </tr>
          {:else}
            <tr><td colspan="6" class="muted">No hay planes todavía.</td></tr>
          {/each}
        </tbody>
      </table>
    {/snippet}
  </Cargando>
{:else if pestana === 'gamas'}
  <Gamas {gestiona} />
{:else if pestana === 'reglamentario'}
  <Reglamentario {gestiona} {version} alCambiar={() => version++} />
{:else}
  {#if nuevoPunto}
    <FormPunto
      alGuardar={(id) => goto(resolve('/preventivo/puntos/[id]', { id: String(id) }))}
      alCancelar={() => (nuevoPunto = false)}
    />
  {/if}
  <Cargando promesa={puntos}>
    {#snippet children(lista)}
      {@const enUso = lista.filter((p) => p.activo)}
      <div class="cifras">
        <div><span class="grande">{enUso.length}</span> puntos de medida</div>
        <div class:alerta={enUso.some((p) => p.toca_medir)}>
          <span class="grande">{enUso.filter((p) => p.toca_medir).length}</span> toca medir
        </div>
        <div class:alerta={enUso.some((p) => p.nivel === 'alerta')}>
          <span class="grande">{enUso.filter((p) => p.nivel === 'alerta').length}</span> en alerta
        </div>
        <div class:alerta={enUso.some((p) => p.nivel === 'alarma')}>
          <span class="grande">{enUso.filter((p) => p.nivel === 'alarma').length}</span> en alarma
        </div>
        <div class:alerta={enUso.some((p) => p.fecha_alarma_prevista)}>
          <span class="grande">{enUso.filter((p) => p.fecha_alarma_prevista).length}</span> con alarma prevista
        </div>
      </div>
      <div class="tabla-ancha">
        <table>
          <thead>
            <tr>
              <th>Máquina</th><th>Punto</th><th class="num">Última medida</th><th class="num">Alerta / alarma</th>
              <th>Estado</th><th>Alarma prevista</th><th>Próxima medida</th><th></th>
            </tr>
          </thead>
          <tbody>
            {#each lista as p (p.id)}
              <tr class:inactiva={!p.activo}>
                <td><a href={resolve('/activos/[id]', { id: String(p.activo_id) })}>{p.activo_codigo}</a></td>
                <td>
                  <a href={resolve('/preventivo/puntos/[id]', { id: String(p.id) })}>{p.nombre}</a>
                  {#if p.elemento}<span class="muted"> · {p.elemento}</span>{/if}
                </td>
                <td class="num">
                  {p.ultimo_valor === null ? '—' : `${numero(p.ultimo_valor)} ${p.unidad}`}
                  <div class="muted">{fecha(p.ultima_fecha)}</div>
                </td>
                <td class="num">{p.valor_alerta === null ? '—' : numero(p.valor_alerta)} / {numero(p.valor_alarma)}</td>
                <td>
                  <span class="chapa {NIVELES[p.nivel].tono}">{NIVELES[p.nivel].nombre}</span>
                  {#if p.orden_abierta}
                    <a href={resolve('/ordenes/[id]', { id: String(p.orden_abierta) })}>OT {p.orden_abierta}</a>
                  {/if}
                </td>
                <td>{fecha(p.fecha_alarma_prevista)}</td>
                <td>
                  {#if p.toca_medir}<span class="chapa aviso">Toca</span>{:else}{fecha(p.proxima_medida)}{/if}
                </td>
                <td>
                  {#if mide && p.activo}
                    {#if midiendo === p.id}
                      <form class="fila medida" onsubmit={(e) => medir(e, p.id)}>
                        <input type="number" step="any" required aria-label="Valor en {p.unidad}" bind:value={valor} />
                        <span class="muted">{p.unidad}</span>
                        <button class="btn primario" disabled={formMedida.ocupado}>Guardar</button>
                        <button class="btn sutil" type="button" onclick={() => (midiendo = 0)}>Cancelar</button>
                      </form>
                    {:else}
                      <button
                        class="btn sutil"
                        type="button"
                        onclick={() => {
                          midiendo = p.id;
                          valor = null;
                        }}
                      >
                        Medir
                      </button>
                    {/if}
                  {/if}
                </td>
              </tr>
            {:else}
              <tr><td colspan="8" class="muted">No hay puntos de medida todavía.</td></tr>
            {/each}
          </tbody>
        </table>
      </div>
      {#if formMedida.error}<p class="error" role="alert">{formMedida.error}</p>{/if}
      <p class="muted nota">
        Al pasar el umbral de alarma se crea una orden de preventivo condicional. Con tres medidas o más se ajusta una
        recta por mínimos cuadrados (ISO 13381-1:2015, extrapolación de tendencia): si llegará a la alarma antes de la
        antelación fijada, se crea una orden de preventivo predictivo.
      </p>
    {/snippet}
  </Cargando>
{/if}

<style>
  .cabeza {
    justify-content: space-between;
  }
  .plan {
    display: grid;
    gap: 12px;
    margin-bottom: 16px;
  }
  .medida input {
    width: 90px;
  }
  .nota {
    font-size: 13px;
  }
</style>
