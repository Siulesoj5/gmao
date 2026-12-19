<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Mejora: análisis de causa raíz de las averías que se repiten (5 porqués o diagrama de causa y efecto de
   * Ishikawa con las 6 M) y las acciones que salen de ellos, con responsable, fecha límite y si fueron eficaces.
   */
  const sesion = leerSesion();
  const planifica = sesion.puede('ordenes.planificar');
  const yo = sesion.yo!.id;
  const SEIS_M = {
    mano_obra: 'Mano de obra',
    metodo: 'Método',
    maquina: 'Máquina',
    material: 'Material',
    medicion: 'Medición',
    medio_ambiente: 'Medio ambiente',
  } as const;
  type M = keyof typeof SEIS_M;
  const ESTADOS_ACCION = {
    pendiente: 'Pendiente',
    en_curso: 'En curso',
    hecha: 'Hecha',
    descartada: 'Descartada',
  } as const;

  let pestana = $state<'analisis' | 'acciones'>(planifica ? 'analisis' : 'acciones');
  let version = $state(0);
  const analisis = $derived.by(() => {
    void version;
    return api('GET', '/api/analisis');
  });
  const candidatos = $derived.by(() => {
    void version;
    return planifica ? api('GET', '/api/analisis/candidatos') : Promise.resolve([]);
  });
  let soloMias = $state(!planifica);
  const acciones = $derived.by(() => {
    void version;
    return api('GET', '/api/acciones', { query: soloMias ? { mias: '1' } : {} });
  });
  const personas = planifica ? api('GET', '/api/asignables') : Promise.resolve([]);
  const activos = api('GET', '/api/activos');
  const form = new EstadoForm();

  // Editor de un análisis.
  let abierto = $state<number | 'nuevo' | null>(null);
  let titulo = $state('');
  let activo_id = $state(0);
  let elemento_id = $state<number | null>(null);
  let metodo = $state<'5porques' | 'ishikawa'>('5porques');
  let problema = $state('');
  let porques = $state<string[]>(['']);
  let ishikawa = $state<Record<M, string>>({
    mano_obra: '',
    metodo: '',
    maquina: '',
    material: '',
    medicion: '',
    medio_ambiente: '',
  });
  let causa_raiz = $state('');
  let responsable_id = $state(0);
  let ordenes = $state<number[]>([]);
  let estado = $state<'abierto' | 'cerrado'>('abierto');
  let detalle = $state<Awaited<ReturnType<typeof leer>> | null>(null);
  const leer = (id: number) => api('GET', '/api/analisis/{id}', { params: { id } });

  async function abrir(
    id: number | 'nuevo',
    base?: { activo_id: number; elemento_id: number; elemento: string; activo_codigo: string; ordenes: number[] },
  ) {
    form.error = '';
    if (id === 'nuevo') {
      detalle = null;
      titulo = base ? `${base.activo_codigo}: ${base.elemento}` : '';
      activo_id = base?.activo_id ?? 0;
      elemento_id = base?.elemento_id ?? null;
      [metodo, problema, porques, causa_raiz, responsable_id, estado] = ['5porques', '', [''], '', 0, 'abierto'];
      ishikawa = { mano_obra: '', metodo: '', maquina: '', material: '', medicion: '', medio_ambiente: '' };
      ordenes = base?.ordenes ?? [];
    } else {
      const d = await leer(id);
      detalle = d;
      [titulo, activo_id, elemento_id, metodo, problema, causa_raiz, responsable_id, estado] = [
        d.titulo,
        d.activo_id ?? 0,
        d.elemento_id,
        d.metodo,
        d.problema,
        d.causa_raiz,
        d.responsable_id ?? 0,
        d.estado,
      ];
      porques = d.porques.length ? [...d.porques] : [''];
      ishikawa = Object.fromEntries(Object.keys(SEIS_M).map((m) => [m, d.ishikawa[m as M].join('\n')])) as Record<
        M,
        string
      >;
      ordenes = d.ordenes.map((o) => o.id);
    }
    abierto = id;
  }

  function guardar(e: SubmitEvent, cerrar = false) {
    e.preventDefault();
    void form.run(async () => {
      const body = {
        titulo: titulo.trim(),
        activo_id: activo_id || null,
        elemento_id,
        metodo,
        problema,
        porques: porques.filter((p) => p.trim()),
        ishikawa: Object.fromEntries(
          Object.entries(ishikawa).map(([m, t]) => [
            m,
            t
              .split('\n')
              .map((x) => x.trim())
              .filter(Boolean),
          ]),
        ),
        causa_raiz,
        responsable_id: responsable_id || null,
        ordenes,
      };
      if (abierto === 'nuevo') {
        const { id } = await api('POST', '/api/analisis', { body });
        avisos.ok('Análisis guardado');
        version++;
        await abrir(id);
      } else if (abierto !== null) {
        await api('PUT', '/api/analisis/{id}', {
          params: { id: abierto },
          body: { ...body, estado: cerrar ? 'cerrado' : estado },
        });
        avisos.ok(cerrar ? 'Análisis cerrado' : 'Análisis guardado');
        version++;
        await abrir(abierto);
      }
    });
  }

  // Acciones.
  let a_titulo = $state('');
  let a_responsable = $state(0);
  let a_fecha = $state('');
  function nuevaAccion(e: SubmitEvent, analisis_id: number | null) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/acciones', {
        body: {
          analisis_id,
          titulo: a_titulo.trim(),
          responsable_id: a_responsable || null,
          fecha_limite: a_fecha || null,
        },
      });
      a_titulo = '';
      a_fecha = '';
      version++;
      if (typeof abierto === 'number') await abrir(abierto);
    });
  }
  function cambiarAccion(
    id: number,
    body: { estado?: keyof typeof ESTADOS_ACCION; eficacia?: '' | 'eficaz' | 'no_eficaz' },
  ) {
    void form.run(async () => {
      await api('PUT', '/api/acciones/{id}', { params: { id }, body });
      version++;
      if (typeof abierto === 'number') await abrir(abierto);
    });
  }
  const vencida = (f: string | null, e: string) =>
    f !== null && f < fechaLocal() && (e === 'pendiente' || e === 'en_curso');
</script>

<h1>Causa raíz y mejora</h1>
<div class="pestanas" role="group" aria-label="Vista">
  <button type="button" aria-pressed={pestana === 'analisis'} onclick={() => (pestana = 'analisis')}>Análisis</button>
  <button type="button" aria-pressed={pestana === 'acciones'} onclick={() => (pestana = 'acciones')}>Acciones</button>
</div>

{#snippet filaAccion(x: Awaited<ReturnType<typeof leer>>['lista_acciones'][number])}
  <tr>
    <td>
      {x.titulo}
      {#if x.analisis && pestana === 'acciones'}<div class="muted pequeno">{x.analisis}</div>{/if}
    </td>
    <td>{x.responsable ?? '—'}</td>
    <td class:rojo={vencida(x.fecha_limite, x.estado)}>{fecha(x.fecha_limite)}</td>
    <td>
      {#if planifica || x.responsable_id === yo}
        <select
          value={x.estado}
          aria-label="Estado"
          onchange={(e) =>
            cambiarAccion(x.id, { estado: e.currentTarget.value as keyof typeof ESTADOS_ACCION, eficacia: '' })}
        >
          {#each Object.entries(ESTADOS_ACCION) as [v, n] (v)}<option value={v}>{n}</option>{/each}
        </select>
      {:else}{ESTADOS_ACCION[x.estado]}{/if}
    </td>
    <td>
      {#if x.estado === 'hecha' && (planifica || x.responsable_id === yo)}
        <select
          value={x.eficacia}
          aria-label="¿Ha funcionado?"
          onchange={(e) => cambiarAccion(x.id, { eficacia: e.currentTarget.value as '' | 'eficaz' | 'no_eficaz' })}
        >
          <option value="">Sin valorar</option>
          <option value="eficaz">Eficaz: no se ha repetido</option>
          <option value="no_eficaz">No eficaz: se repite</option>
        </select>
      {:else if x.eficacia}{x.eficacia === 'eficaz' ? 'Eficaz' : 'No eficaz'}{/if}
    </td>
  </tr>
{/snippet}

{#if pestana === 'analisis'}
  {#if planifica}
    <Cargando promesa={candidatos}>
      {#snippet children(lista)}
        {#if lista.length}
          <h2>Averías que se repiten</h2>
          <p class="muted">El mismo elemento de la misma máquina, 3 veces o más en 180 días y sin análisis abierto.</p>
          <ul class="candidatos">
            {#each lista as c (`${c.activo_id}-${c.elemento_id}`)}
              <li>
                <span>
                  <strong>{c.activo_codigo}</strong> · {c.elemento}: {c.averias} averías (la última el {fecha(
                    c.ultima,
                  )})
                </span>
                <button class="btn" type="button" onclick={() => abrir('nuevo', c)}>Analizar</button>
              </li>
            {/each}
          </ul>
        {/if}
      {/snippet}
    </Cargando>
    {#if abierto === null}<p>
        <button class="btn primario" type="button" onclick={() => abrir('nuevo')}>Nuevo análisis</button>
      </p>{/if}
  {/if}

  {#if abierto !== null}
    <form class="formulario editor" onsubmit={(e) => guardar(e)}>
      <h2>{abierto === 'nuevo' ? 'Nuevo análisis' : titulo}</h2>
      <div class="rejilla">
        <label class="campo">
          <span>Título</span><input required maxlength="160" bind:value={titulo} disabled={!planifica} />
        </label>
        <label class="campo">
          <span>Máquina</span>
          <select bind:value={activo_id} disabled={!planifica}>
            <option value={0}>Ninguna en concreto</option>
            {#await activos then l}{#each l as a (a.id)}<option value={a.id}>
                  {a.codigo} · {a.nombre}
                </option>{/each}{/await}
          </select>
        </label>
        {#await personas then l}
          {#if planifica}
            <label class="campo">
              <span>Responsable del análisis</span>
              <select bind:value={responsable_id}>
                <option value={0}>Sin indicar</option>
                {#each l as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
              </select>
            </label>
          {/if}
        {/await}
      </div>
      <label class="campo">
        <span>Problema (qué pasa, dónde, cuándo, cuánto)</span><textarea bind:value={problema} disabled={!planifica}
        ></textarea>
      </label>
      {#if detalle?.ordenes.length}
        <p class="muted">
          Averías estudiadas:
          {#each detalle.ordenes as o, i (o.id)}{i ? ', ' : ''}<a href={resolve('/ordenes/[id]', { id: String(o.id) })}>
              OT {o.id}
            </a>{o.horas_parada ? ` (${numero(o.horas_parada)} h parada)` : ''}{/each}
        </p>
      {:else if ordenes.length}
        <p class="muted">Se enlazarán {ordenes.length} averías.</p>
      {/if}
      <div class="pestanas" role="group" aria-label="Método">
        <button type="button" aria-pressed={metodo === '5porques'} onclick={() => (metodo = '5porques')}>
          5 porqués
        </button>
        <button type="button" aria-pressed={metodo === 'ishikawa'} onclick={() => (metodo = 'ishikawa')}>
          Causa y efecto (6 M)
        </button>
      </div>
      {#if metodo === '5porques'}
        <ol class="porques">
          {#each porques.keys() as i (i)}
            <li>
              <label class="campo">
                <span>¿Por qué{i === 0 ? ' pasa' : ''}?</span>
                <input maxlength="300" bind:value={porques[i]} disabled={!planifica} />
              </label>
            </li>
          {/each}
        </ol>
        {#if planifica && porques.length < 7}
          <div><button class="btn sutil" type="button" onclick={() => porques.push('')}>Otro porqué</button></div>
        {/if}
      {:else}
        <div class="ishikawa">
          {#each Object.entries(SEIS_M) as [m, n] (m)}
            <label class="campo">
              <span>{n}</span>
              <textarea rows="3" placeholder="Una causa por línea" bind:value={ishikawa[m as M]} disabled={!planifica}
              ></textarea>
            </label>
          {/each}
        </div>
      {/if}
      <label class="campo">
        <span>Causa raíz</span><textarea bind:value={causa_raiz} disabled={!planifica}></textarea>
      </label>
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      {#if planifica}
        <div class="fila">
          <button class="btn primario" disabled={form.ocupado}>Guardar</button>
          {#if abierto !== 'nuevo' && estado === 'abierto'}
            <button
              class="btn"
              type="button"
              disabled={form.ocupado}
              onclick={(e) => guardar(e as unknown as SubmitEvent, true)}
            >
              Cerrar el análisis
            </button>
          {/if}
          <button class="btn sutil" type="button" onclick={() => (abierto = null)}>Volver</button>
        </div>
      {:else}
        <button class="btn sutil" type="button" onclick={() => (abierto = null)}>Volver</button>
      {/if}
    </form>

    {#if detalle}
      <h3>Acciones</h3>
      <table>
        <thead><tr><th>Qué</th><th>Quién</th><th>Antes del</th><th>Estado</th><th>¿Ha funcionado?</th></tr></thead>
        <tbody>
          {#each detalle.lista_acciones as x (x.id)}{@render filaAccion(x)}{:else}<tr>
              <td colspan="5" class="muted">Sin acciones todavía.</td>
            </tr>{/each}
        </tbody>
      </table>
      {#if planifica}
        {@const d = detalle}
        <form class="fila nueva-accion" onsubmit={(e) => nuevaAccion(e, d.id)}>
          <label class="campo crece">
            <span>Nueva acción</span><input required maxlength="200" bind:value={a_titulo} />
          </label>
          {#await personas then l}
            <label class="campo">
              <span>Quién</span>
              <select bind:value={a_responsable}>
                <option value={0}>Sin indicar</option>
                {#each l as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
              </select>
            </label>
          {/await}
          <label class="campo"><span>Antes del</span><input type="date" bind:value={a_fecha} /></label>
          <button class="btn" disabled={form.ocupado}>Añadir</button>
        </form>
      {/if}
    {/if}
  {:else}
    <Cargando promesa={analisis}>
      {#snippet children(lista)}
        <table>
          <thead>
            <tr>
              <th>Análisis</th><th>Máquina</th><th>Método</th><th>Estado</th><th class="num">Acciones abiertas</th><th
              ></th>
            </tr>
          </thead>
          <tbody>
            {#each lista as n (n.id)}
              <tr>
                <td>
                  {n.titulo}
                  <div class="muted pequeno">{fecha(n.creado)}{n.responsable ? ` · ${n.responsable}` : ''}</div>
                </td>
                <td>{n.activo_codigo ?? '—'}</td>
                <td>{n.metodo === '5porques' ? '5 porqués' : 'Causa y efecto'}</td>
                <td>
                  <span class="chapa {n.estado === 'abierto' ? 'aviso' : 'bien'}">
                    {n.estado === 'abierto' ? 'Abierto' : 'Cerrado'}
                  </span>
                </td>
                <td class="num">{n.acciones_abiertas} de {n.acciones}</td>
                <td><button class="btn sutil" type="button" onclick={() => abrir(n.id)}>Abrir</button></td>
              </tr>
            {:else}
              <tr><td colspan="6" class="muted">No hay análisis todavía.</td></tr>
            {/each}
          </tbody>
        </table>
      {/snippet}
    </Cargando>
  {/if}
{:else}
  <label class="fila"><input type="checkbox" bind:checked={soloMias} /> Solo las mías</label>
  <Cargando promesa={acciones}>
    {#snippet children(lista)}
      <table>
        <thead><tr><th>Qué</th><th>Quién</th><th>Antes del</th><th>Estado</th><th>¿Ha funcionado?</th></tr></thead>
        <tbody>
          {#each lista as x (x.id)}{@render filaAccion(x)}{:else}<tr>
              <td colspan="5" class="muted">No hay acciones.</td>
            </tr>{/each}
        </tbody>
      </table>
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      {#if planifica}
        <form class="fila nueva-accion" onsubmit={(e) => nuevaAccion(e, null)}>
          <label class="campo crece">
            <span>Acción suelta (sin análisis)</span><input required maxlength="200" bind:value={a_titulo} />
          </label>
          {#await personas then l}
            <label class="campo">
              <span>Quién</span>
              <select bind:value={a_responsable}>
                <option value={0}>Sin indicar</option>
                {#each l as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
              </select>
            </label>
          {/await}
          <label class="campo"><span>Antes del</span><input type="date" bind:value={a_fecha} /></label>
          <button class="btn" disabled={form.ocupado}>Añadir</button>
        </form>
      {/if}
    {/snippet}
  </Cargando>
{/if}

<style>
  .editor {
    display: grid;
    gap: 12px;
    margin-bottom: 16px;
  }
  .candidatos {
    list-style: none;
    padding: 0;
    display: grid;
    gap: 6px;
  }
  .candidatos li {
    display: flex;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    padding: 8px 10px;
    background: var(--panel-2);
    border-radius: var(--radius);
  }
  .porques {
    display: grid;
    gap: 6px;
    padding-left: 20px;
    margin: 0;
  }
  .ishikawa {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 12px;
  }
  .nueva-accion {
    align-items: end;
    flex-wrap: wrap;
    margin-top: 8px;
  }
  .crece {
    flex: 1 1 240px;
  }
  .pequeno {
    font-size: 12px;
  }
  .rojo {
    color: var(--danger);
  }
</style>
