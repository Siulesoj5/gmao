<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, type Esquema, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import SelectorRepuesto from '#lib/features/almacen/SelectorRepuesto.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { MOTIVOS } from './motivos.ts';

  /**
   * Las piezas que lleva una máquina y las que llevó, con las horas que tiene o que duró cada una. Al cerrar una orden
   * que sustituye una pieza el cambio se apunta solo; aquí se pone lo que ya llevaba y lo que se cambia sin orden.
   */
  let { activo }: { activo: Esquema<'Activo'> } = $props();
  type Pieza = Respuesta<'/api/componentes'>[number];
  const sesion = leerSesion();
  const cambia = sesion.puede('activos.editar') || sesion.puede('ordenes.ejecutar');
  const conAlmacen = sesion.puede('almacen.ver') && sesion.tieneModulo('almacen');
  const hoy = fechaLocal();

  let version = $state(0);
  const piezas = $derived.by(() => {
    void version;
    return api('GET', '/api/componentes', { query: { activo_id: activo.id } });
  });

  /** La que se está cambiando, 'nueva' o ninguna. */
  let editando = $state.raw<Pieza | 'nueva' | null>(null);
  let quitando = $state.raw<Pieza | null>(null);
  let verQuitadas = $state(false);

  let nombre = $state('');
  let elemento_id = $state(0);
  let repuesto_id = $state(0);
  let numero_serie = $state('');
  let montado = $state('');
  let horas_montaje = $state<number | null>(null);
  let horas_previas = $state<number | null>(null);
  let notas = $state('');
  let desmontado = $state('');
  let motivo = $state<'fallo' | 'preventivo' | 'otro' | ''>('');
  let horas_desmontaje = $state<number | null>(null);
  const form = new EstadoForm();

  let repuestos = $state.raw<Esquema<'Repuesto'>[]>([]);
  let subunidades = $state.raw<Respuesta<'/api/taxonomia'>['clases'][number]['subunidades']>([]);
  let leido = false;
  function leerListas() {
    if (leido) return;
    leido = true;
    void api('GET', '/api/taxonomia')
      .then((t) => (subunidades = t.clases.find((c) => c.id === activo.clase_id)?.subunidades ?? []))
      .catch(() => undefined);
    if (conAlmacen)
      void api('GET', '/api/almacen/repuestos')
        .then((l) => (repuestos = l))
        .catch(() => undefined);
  }

  function abrir(p: Pieza | 'nueva') {
    leerListas();
    form.error = '';
    quitando = null;
    const x = p === 'nueva' ? null : p;
    nombre = x?.nombre ?? '';
    elemento_id = x?.elemento_id ?? 0;
    repuesto_id = x?.repuesto_id ?? 0;
    numero_serie = x?.numero_serie ?? '';
    montado = x?.montado ?? hoy;
    horas_montaje = x?.horas_montaje ?? null;
    horas_previas = x?.horas_previas || null;
    notas = x?.notas ?? '';
    editando = p;
  }

  function abrirQuitar(p: Pieza) {
    form.error = '';
    editando = null;
    desmontado = hoy;
    motivo = '';
    horas_desmontaje = null;
    quitando = p;
  }

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    const p = editando;
    if (!p) return;
    void form.run(async () => {
      const body = {
        nombre: nombre.trim(),
        elemento_id: elemento_id || null,
        repuesto_id: repuesto_id || null,
        numero_serie: numero_serie.trim(),
        montado,
        horas_montaje,
        horas_previas: horas_previas ?? 0,
        notas,
      };
      if (p === 'nueva') await api('POST', '/api/componentes', { body: { activo_id: activo.id, ...body } });
      else await api('PUT', '/api/componentes/{id}', { params: { id: p.id }, body });
      avisos.ok('Pieza guardada');
      editando = null;
      version++;
    });
  }

  function quitar(e: SubmitEvent) {
    e.preventDefault();
    const p = quitando;
    if (!p || !motivo) return;
    const m = motivo;
    void form.run(async () => {
      await api('POST', '/api/componentes/{id}/desmontar', {
        params: { id: p.id },
        body: { desmontado, motivo: m, horas_desmontaje },
      });
      avisos.ok('Pieza quitada');
      quitando = null;
      version++;
    });
  }

  function borrar(p: Pieza) {
    void form.run(async () => {
      await api('DELETE', '/api/componentes/{id}', { params: { id: p.id } });
      avisos.ok('Pieza borrada');
      editando = null;
      version++;
    });
  }
</script>

<Cargando promesa={piezas}>
  {#snippet children(lista)}
    {@const puestas = lista.filter((p) => !p.desmontado)}
    {@const quitadas = lista.filter((p) => p.desmontado)}
    {#if lista.length || cambia}
      <h2>Piezas montadas <span class="muted sub">· qué lleva y cuántas horas tiene cada una</span></h2>
      {#if puestas.length}
        <div class="tabla-ancha">
          <table>
            <thead>
              <tr><th>Pieza</th><th>Elemento</th><th>Montada</th><th class="num">Horas</th><th></th></tr>
            </thead>
            <tbody>
              {#each puestas as p (p.id)}
                <tr>
                  <td>
                    {p.nombre}
                    {#if p.repuesto_id && conAlmacen}
                      <a class="muted" href={resolve('/almacen/[id]', { id: String(p.repuesto_id) })}>
                        {p.repuesto_codigo}
                      </a>
                    {/if}
                    {#if p.numero_serie}<span class="muted">n.º {p.numero_serie}</span>{/if}
                  </td>
                  <td>{p.elemento ?? '—'}</td>
                  <td>{fecha(p.montado)}</td>
                  <td class="num">{numero(p.horas)} h</td>
                  <td class="num">
                    {#if cambia}
                      <button class="btn sutil" type="button" onclick={() => abrir(p)}>Cambiar</button>
                      <button class="btn sutil" type="button" onclick={() => abrirQuitar(p)}>Quitar</button>
                    {/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}
        <p class="muted">Ninguna apuntada todavía.</p>
      {/if}

      {#if editando}
        {@const p = editando === 'nueva' ? null : editando}
        <form class="formulario" onsubmit={guardar}>
          <h3>{p ? 'Cambiar la pieza' : 'Apuntar una pieza montada'}</h3>
          <div class="rejilla">
            {#if conAlmacen}
              <label class="campo">
                <span><Icono nombre="package" tamano={16} />Repuesto</span>
                <SelectorRepuesto bind:valor={repuesto_id} bind:lista={repuestos} vacio="Ninguno" />
              </label>
            {/if}
            <label class="campo">
              <span><Icono nombre="tag" tamano={16} />Nombre de la pieza</span>
              <input
                required
                maxlength="160"
                placeholder="Obligatorio"
                bind:value={nombre}
                onfocus={() => (nombre ||= repuestos.find((r) => r.id === repuesto_id)?.descripcion ?? '')}
              />
            </label>
            <label class="campo">
              <span><Icono nombre="list-tree" tamano={16} />Elemento de la máquina</span>
              <select bind:value={elemento_id}>
                <option value={0}>Sin indicar</option>
                {#each subunidades as s (s.id)}
                  <optgroup label={s.nombre}>
                    {#each s.elementos.filter((x) => x.activo || x.id === elemento_id) as x (x.id)}
                      <option value={x.id}>{x.nombre}</option>
                    {/each}
                  </optgroup>
                {/each}
              </select>
            </label>
            <label class="campo">
              <span><Icono nombre="calendar" tamano={16} />Montada el</span>
              <CampoFecha required max={hoy} bind:value={montado} />
            </label>
            <label class="campo">
              <span><Icono nombre="timer" tamano={16} />Horas de la máquina ese día</span>
              <input
                type="number"
                min="0"
                step="any"
                placeholder="Se calculan"
                max={activo.horas_uso}
                bind:value={horas_montaje}
              /><small class="muted">Vacío: se calculan con el uso apuntado.</small>
            </label>
            <label class="campo">
              <span><Icono nombre="history" tamano={16} />Horas que ya traía</span>
              <input type="number" min="0" step="any" placeholder="0 si era nueva" bind:value={horas_previas} />
            </label>
            <label class="campo">
              <span><Icono nombre="hash" tamano={16} />N.º de serie</span>
              <input maxlength="80" placeholder="Añadir" bind:value={numero_serie} />
            </label>
            <label class="campo">
              <span><Icono nombre="file-text" tamano={16} />Notas</span>
              <input maxlength="1000" placeholder="Añadir" bind:value={notas} />
            </label>
          </div>
          {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado}>Guardar</button>
            <button class="btn sutil" type="button" onclick={() => (editando = null)}>Cancelar</button>
            {#if p && !p.orden_montaje_id && sesion.puede('activos.editar')}
              <button class="btn sutil" type="button" disabled={form.ocupado} onclick={() => borrar(p)}>
                Borrar: se apuntó por error
              </button>
            {/if}
          </div>
        </form>
      {:else if quitando}
        <form class="formulario" onsubmit={quitar}>
          <h3>Quitar {quitando.nombre}</h3>
          <div class="rejilla">
            <label class="campo">
              <span><Icono nombre="calendar" tamano={16} />Quitada el</span>
              <CampoFecha required min={quitando.montado} max={hoy} bind:value={desmontado} />
            </label>
            <label class="campo">
              <span><Icono nombre="circle-alert" tamano={16} />Por qué</span>
              <select required bind:value={motivo}>
                <option value="">Elige…</option>
                {#each Object.entries(MOTIVOS) as [v, n] (v)}<option value={v}>{n}</option>{/each}
              </select><small class="muted">Solo si falló se sabe cuánto dura de verdad.</small>
            </label>
            <label class="campo">
              <span><Icono nombre="timer" tamano={16} />Horas de la máquina ese día</span>
              <input
                type="number"
                min={quitando.horas_montaje}
                max={activo.horas_uso}
                step="any"
                placeholder="Se calculan"
                bind:value={horas_desmontaje}
              />
            </label>
          </div>
          {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado}>Quitar</button>
            <button class="btn sutil" type="button" onclick={() => (quitando = null)}>Cancelar</button>
          </div>
        </form>
      {:else}
        <p class="fila">
          {#if cambia}
            <button class="btn" type="button" onclick={() => abrir('nueva')}>
              <Icono nombre="plus" tamano={15} />Apuntar una pieza
            </button>
          {/if}
          {#if quitadas.length}
            <button class="btn sutil" type="button" onclick={() => (verQuitadas = !verQuitadas)}>
              {verQuitadas ? 'Esconder las que se quitaron' : `Ver las que se quitaron (${quitadas.length})`}
            </button>
          {/if}
        </p>
      {/if}

      {#if verQuitadas && quitadas.length}
        <div class="tabla-ancha quitadas">
          <table>
            <thead>
              <tr><th>Pieza</th><th>Montada</th><th>Quitada</th><th>Por qué</th><th class="num">Duró</th></tr>
            </thead>
            <tbody>
              {#each quitadas as p (p.id)}
                <tr>
                  <td>{p.nombre}</td>
                  <td>{fecha(p.montado)}</td>
                  <td>
                    {fecha(p.desmontado)}
                    {#if p.orden_desmontaje_id}
                      · <a href={resolve('/ordenes/[id]', { id: String(p.orden_desmontaje_id) })}>
                        orden {p.orden_desmontaje_id}
                      </a>
                    {/if}
                  </td>
                  <td>{p.motivo ? MOTIVOS[p.motivo] : '—'}</td>
                  <td class="num">{numero(p.horas)} h</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    {/if}
  {/snippet}
</Cargando>

<style>
  .quitadas {
    margin-bottom: 32px;
  }
  .sub {
    font-weight: 400;
    font-size: 15px;
  }
</style>
