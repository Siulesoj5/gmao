<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import FormPuesto from '#lib/features/activos/FormPuesto.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { ESTADOS, fechaCorta, tonoEstado, TIPOS } from '#lib/features/ordenes/etiquetas.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Un puesto: la máquina que hay, las que ha habido, lo que pasó en él y los planes que se quedan. */
  type Ficha = Respuesta<'/api/posiciones/{id}'>;
  type Plan = Ficha['planes'][number];
  const sesion = leerSesion();
  const edita = sesion.puede('activos.editar');
  const gestiona = sesion.puede('preventivo.gestionar') && sesion.tieneModulo('preventivo');
  const params = $derived({ id: Number(page.params.id) });
  let vez = $state(0);
  const datos = $derived((void vez, api('GET', '/api/posiciones/{id}', { params })));
  const maquinas = edita ? api('GET', '/api/activos').catch(() => []) : Promise.resolve([]);
  let editando = $state(false);
  let cambiando = $state(false);
  let activo_id = $state(0);
  let motivo = $state('');
  let cuando = $state('');
  let cumple = $state(false);
  let revisando = $state(0);
  let decision = $state<'sigue' | 'empieza' | 'no_vale' | ''>('');
  let comentario = $state('');
  const form = new EstadoForm();

  function abrir() {
    [cambiando, activo_id, motivo, cuando, cumple, form.error] = [true, 0, '', '', false, ''];
  }
  function cambiar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/posiciones/{id}/cambio', {
        params,
        body: {
          ...{ activo_id: activo_id || null, motivo: motivo.trim(), cumple },
          cuando: cuando ? new Date(cuando).toISOString() : null,
        },
      });
      avisos.ok(activo_id ? 'Máquina puesta' : 'El puesto queda vacío');
      cambiando = false;
      vez++;
    });
  }
  function revisar(e: SubmitEvent, plan: number) {
    e.preventDefault();
    if (!decision) return;
    const body = { decision, comentario: comentario.trim() };
    void form.run(async () => {
      await api('POST', '/api/posiciones/{id}/planes/{plan}', { params: { ...params, plan }, body });
      avisos.ok('Plan revisado');
      [revisando, decision, comentario] = [0, '', ''];
      vez++;
    });
  }
  const llevaba = (p: Plan) =>
    p.frecuencia_tipo === 'horas' || p.cada_horas !== null
      ? `En ${p.anterior} llevaba ${numero(Math.max(0, p.horas_llevaba ?? 0))} h desde la última vez.`
      : `La última vez fue el ${fecha(p.ultima_fecha)}, en ${p.anterior}.`;
</script>

<nav class="migas" aria-label="Dónde estás">
  <a href={resolve('/activos/puestos')}><Icono nombre="activos" tamano={15} />Puestos de máquina</a>
</nav>
<Cargando promesa={datos}>
  {#snippet children(d)}
    {@const p = d.puesto}
    <div class="cabecera">
      <h1>{p.codigo} · {p.nombre}</h1>
      {#if edita && !editando && !cambiando}
        <div class="herramientas">
          <button class="btn" type="button" onclick={() => (editando = true)}>Cambiar los datos</button>
          {#if p.activo}
            <button class="btn primario" type="button" onclick={abrir}>
              {p.ocupado ? 'Cambiar la máquina' : 'Poner una máquina'}
            </button>
          {/if}
        </div>
      {/if}
    </div>
    {#if editando}
      <FormPuesto
        puesto={p}
        alGuardar={() => {
          editando = false;
          vez++;
        }}
        alCancelar={() => (editando = false)}
      />
    {:else}
      <dl class="rejilla">
        <div>
          <dt>Máquina</dt>
          <dd>
            {#if p.activo_id}
              <a href={resolve('/activos/[id]', { id: String(p.activo_id) })}>{p.activo_codigo} · {p.activo_nombre}</a>
              <div class="muted">desde el {fechaCorta(p.desde)}</div>
            {:else if p.ocupado}Otra que no puedes ver
            {:else if p.activo}<span class="chapa aviso">Vacío</span>
            {:else}<span class="chapa gris">Sin usar</span>{/if}
          </dd>
        </div>
        <div>
          <dt>Dónde</dt>
          <dd>{p.ubicacion ?? '—'}</dd>
        </div>
        {#if p.funcion}
          <div>
            <dt>Para qué sirve</dt>
            <dd>{p.funcion}</dd>
          </div>
        {/if}
        {#if p.requisitos}
          <div>
            <dt>Qué tiene que cumplir la máquina</dt>
            <dd class="texto">{p.requisitos}</dd>
          </div>
        {/if}
      </dl>
    {/if}

    {#if cambiando}
      <form class="formulario" onsubmit={cambiar}>
        <h2>{p.ocupado ? 'Cambiar la máquina' : 'Poner una máquina'}</h2>
        <label class="campo">
          <span><Icono nombre="activos" tamano={16} />Entra</span>
          <select bind:value={activo_id} required>
            {#if p.ocupado}<option value={0}>Ninguna: el puesto se queda vacío</option>
            {:else}<option value={0} disabled>Elige…</option>{/if}
            {#await maquinas then l}
              {#each l.filter((m) => m.id !== p.activo_id && m.estado !== 'baja') as m (m.id)}
                <option value={m.id}>{m.codigo} · {m.nombre}</option>
              {/each}
            {/await}
          </select>
        </label>
        <label class="campo">
          <span><Icono nombre="pencil" tamano={16} />Por qué</span>
          <input required maxlength="300" placeholder="Por ejemplo: la otra va a reparar" bind:value={motivo} />
        </label>
        <label class="campo">
          <span><Icono nombre="clock" tamano={16} />Cuándo</span>
          <input type="datetime-local" bind:value={cuando} />
          <small class="muted">Vacío: ahora.</small>
        </label>
        {#if p.requisitos && activo_id}
          <label class="fila">
            <input type="checkbox" required bind:checked={cumple} />
            <span class="junto">He comprobado que cumple lo que pide el puesto</span>
          </label>
        {/if}
        {#if d.planes.length}
          <p class="muted">
            {d.planes.length === 1 ? 'Su plan se queda' : `Sus ${d.planes.length} planes se quedan`} en el puesto. Con otra
            máquina no {d.planes.length === 1 ? 'crea' : 'crean'} órdenes hasta que se diga si
            {d.planes.length === 1 ? 'vale' : 'valen'} para ella.
          </p>
        {/if}
        {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
        <div class="fila">
          <button class="btn primario" disabled={form.ocupado}>Guardar el cambio</button>
          <button class="btn sutil" type="button" onclick={() => (cambiando = false)}>Cancelar</button>
        </div>
      </form>
    {/if}

    {#if d.planes.length}
      <h2>Planes que se quedan en el puesto</h2>
      <ul class="planes">
        {#each d.planes as q (q.id)}
          <li>
            <a href={resolve('/preventivo/planes/[id]', { id: String(q.id) })}>{q.titulo}</a>
            {#if !q.activo}<span class="chapa gris">Parado</span>{/if}
            {#if q.por_revisar}
              <span class="chapa alerta">{p.ocupado ? 'Por revisar' : 'Espera a otra máquina'}</span>
              <div class="muted">{llevaba(q)}</div>
              {#if gestiona && p.activo_id}
                {#if revisando === q.id}
                  <form class="formulario" onsubmit={(e) => revisar(e, q.id)}>
                    <label class="campo">
                      <span><Icono nombre="list-checks" tamano={16} />¿Vale para {p.activo_codigo}?</span>
                      <select required bind:value={decision}>
                        <option value="" disabled>Elige…</option>
                        <option value="sigue">Sí, y sigue contando donde iba</option>
                        <option value="empieza">Sí, pero empieza a contar hoy</option>
                        <option value="no_vale">No: se para</option>
                      </select>
                    </label>
                    <label class="campo">
                      <span><Icono nombre="message-square" tamano={16} />Por qué</span>
                      <input
                        maxlength="300"
                        required={decision !== 'sigue'}
                        placeholder="Por ejemplo: viene revisada de fábrica"
                        bind:value={comentario}
                      />
                    </label>
                    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
                    <div class="fila">
                      <button class="btn primario" disabled={form.ocupado}>Guardar</button>
                      <button class="btn sutil" type="button" onclick={() => (revisando = 0)}>Cancelar</button>
                    </div>
                  </form>
                {:else}
                  <button
                    class="btn"
                    type="button"
                    onclick={() => ([revisando, decision, comentario, form.error] = [q.id, '', '', ''])}
                  >
                    Revisar
                  </button>
                {/if}
              {/if}
            {/if}
          </li>
        {/each}
      </ul>
    {/if}

    <h2>Máquinas que ha tenido</h2>
    {#if d.ocupaciones.length}
      <div class="tabla-ancha">
        <table>
          <thead><tr><th>Máquina</th><th>Desde</th><th>Hasta</th><th>Por qué</th></tr></thead>
          <tbody>
            {#each d.ocupaciones as x (x.id)}
              <tr>
                <td>
                  <a href={resolve('/activos/[id]', { id: String(x.activo_id) })}>
                    {x.activo_codigo} · {x.activo_nombre}
                  </a>
                </td>
                <td>{fechaCorta(x.desde)}</td>
                <td>{x.hasta ? fechaCorta(x.hasta) : 'Sigue'}</td>
                <td>
                  {x.motivo}{#if x.motivo_salida}<div class="muted">Salió: {x.motivo_salida}</div>{/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else}<p class="muted">Ninguna todavía.</p>{/if}

    {#if d.ordenes.length}
      <h2>Lo que ha pasado en el puesto</h2>
      <div class="tabla-ancha">
        <table>
          <thead><tr><th>Orden</th><th>Máquina</th><th>Tipo</th><th>Estado</th><th>Creada</th></tr></thead>
          <tbody>
            {#each d.ordenes as o (o.id)}
              <tr>
                <td><a href={resolve('/ordenes/[id]', { id: String(o.id) })}>{o.id} · {o.titulo}</a></td>
                <td>{o.activo_codigo}</td>
                <td>{TIPOS[o.tipo]}</td>
                <td><span class="chapa {tonoEstado(o.estado)}">{ESTADOS[o.estado]}</span></td>
                <td>{fechaCorta(o.creada)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  {/snippet}
</Cargando>

<style>
  dl {
    margin: 0 0 16px;
  }
  dt {
    font-size: 13px;
    color: var(--muted);
  }
  dd {
    margin: 2px 0 0;
  }
  .junto {
    flex: 1;
  }
  .texto {
    white-space: pre-line;
  }
  .planes {
    list-style: none;
    padding: 0;
    display: grid;
    gap: 14px;
  }
  .planes .btn {
    margin-top: 6px;
  }
</style>
