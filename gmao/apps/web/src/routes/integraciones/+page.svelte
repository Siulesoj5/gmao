<script lang="ts">
  import Icono from '#lib/features/marco/Icono.svelte';
  import { resolve } from '$app/paths';
  import { api, mensajeDeError } from '#lib/api/client.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Integraciones: cada conector del catálogo se activa en una organización con su propia cuenta técnica, que solo
   * puede lo que su rol permite. Lo que manda se apunta como evento con su clave: si llega dos veces, la segunda no
   * repite el efecto. Pausar o revocar una integración no toca a ninguna otra.
   */
  type Estado = 'activa' | 'pausada' | 'revocada';
  type EstadoEvento = 'pendiente' | 'hecho' | 'sin_efecto' | 'error';
  const ESTADOS: Record<Estado, string> = { activa: 'Activa', pausada: 'Pausada', revocada: 'Revocada' };
  const ESTADOS_EVENTO: Record<EstadoEvento, string> = {
    pendiente: 'Pendiente',
    hecho: 'Hecho',
    sin_efecto: 'Sin efecto',
    error: 'Error',
  };
  const CANALES = { api: 'API', eventos: 'Eventos', ficheros: 'Ficheros' };

  let version = $state(0);
  const integraciones = $derived.by(() => {
    void version;
    return api('GET', '/api/integraciones');
  });
  const catalogo = api('GET', '/api/integraciones/catalogo');
  const cuentas = api('GET', '/api/cuentas-tecnicas')
    .then((l) => l.filter((k) => k.estado_cuenta === 'activa'))
    .catch(() => []);

  let conector = $state('sensores');
  let nombre = $state('');
  let cuenta_id = $state<number | null>(null);
  let configuracion = $state<Record<string, boolean>>({});
  let sobran = $state<string[]>([]);
  const form = new EstadoForm();

  function activar(e: SubmitEvent) {
    e.preventDefault();
    if (cuenta_id === null) return;
    void form.run(async () => {
      const r = await api('POST', '/api/integraciones', {
        body: { conector, nombre: nombre.trim(), cuenta_id: cuenta_id!, configuracion },
      });
      sobran = r.permisos_de_mas;
      avisos.ok('Integración activada');
      nombre = '';
      version++;
    });
  }

  /** Pausar y revocar piden el motivo, que queda en la auditoría; reanudar no. */
  let pendiente = $state<{ id: number; nombre: string; estado: 'pausada' | 'revocada' } | null>(null);
  let motivo = $state('');
  let ocupado = $state(false);

  async function cambiar(id: number, estado: Estado, motivo?: string) {
    ocupado = true;
    try {
      await api('POST', '/api/integraciones/{id}/estado', { params: { id }, body: { estado, motivo } });
      avisos.ok(estado === 'activa' ? 'Integración reanudada' : `Integración ${ESTADOS[estado].toLowerCase()}`);
      pendiente = null;
      version++;
    } catch (e) {
      avisos.error(mensajeDeError(e));
    } finally {
      ocupado = false;
    }
  }
  function preguntar(id: number, nombre: string, estado: 'pausada' | 'revocada') {
    pendiente = { id, nombre, estado };
    motivo = '';
  }

  let abierta = $state<number | null>(null);
  let filtro = $state<EstadoEvento | ''>('');
  const eventos = $derived.by(() => {
    void version;
    if (abierta === null) return null;
    return api('GET', '/api/integraciones/{id}/eventos', {
      params: { id: abierta },
      query: filtro ? { estado: filtro } : {},
    });
  });
</script>

<h1>Integraciones</h1>
<p class="muted">
  Conectores con otros programas. Cada uno entra con su
  <a href={resolve('/cuentas-tecnicas')}>cuenta técnica</a>, que solo puede lo que permite su rol. Un evento que llega
  dos veces con la misma clave no se repite.
</p>

<Cargando promesa={catalogo}>
  {#snippet children(lista)}
    {@const elegido = lista.find((x) => x.clave === conector)}
    <form class="formulario" onsubmit={activar}>
      <div class="rejilla">
        <label class="campo">
          <span><Icono nombre="tag" tamano={16} />Conector</span>
          <select bind:value={conector}>
            {#each lista as x (x.clave)}<option value={x.clave}>{x.nombre} (v{x.version})</option>{/each}
          </select>
        </label>
        <label class="campo">
          <span><Icono nombre="briefcase" tamano={16} />Nombre</span>
          <input placeholder="Obligatorio" required maxlength="100" bind:value={nombre} />
        </label>
        <label class="campo">
          <span><Icono nombre="user" tamano={16} />Cuenta técnica</span>
          <select required bind:value={cuenta_id}>
            <option value={null}>—</option>
            {#await cuentas then l}
              {#each l as k (k.id)}<option value={k.id}>{k.nombre}</option>{/each}
            {/await}
          </select>
        </label>
        {#each elegido?.configuracion ?? [] as c (c.campo)}
          {#if c.tipo === 'si_no'}
            <label class="casilla">
              <input type="checkbox" bind:checked={configuracion[c.campo]} />
              {c.nombre}
            </label>
          {/if}
        {/each}
      </div>
      {#if elegido}
        <p class="muted">
          {elegido.descripcion} Canal: {CANALES[elegido.canal]}. La cuenta necesita {elegido.permisos.join(', ')}.
        </p>
        <details>
          <summary>Qué eventos admite</summary>
          <ul>
            {#each elegido.eventos as ev (ev.tipo)}
              <li>
                <code>{ev.tipo}</code>: {ev.nombre}. Datos:
                {ev.datos.map((d) => `${d.campo}${d.obligatorio ? '' : ' (opcional)'}`).join(', ')}.
              </li>
            {/each}
          </ul>
        </details>
      {/if}
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      <div><button class="btn primario" disabled={form.ocupado}>Activar</button></div>
    </form>
  {/snippet}
</Cargando>

{#if sobran.length}
  <p class="aviso" role="status">
    La cuenta técnica tiene más permisos de los que necesita el conector: {sobran.join(', ')}. Conviene darle un rol más
    corto.
  </p>
{/if}

{#if pendiente}
  {@const p = pendiente}
  <form
    class="panel"
    onsubmit={(e) => {
      e.preventDefault();
      void cambiar(p.id, p.estado, motivo.trim());
    }}
  >
    <p>
      {p.estado === 'pausada'
        ? `Pausar «${p.nombre}»: mientras esté pausada se rechazan sus eventos, y el programa puede reenviarlos luego.`
        : `Revocar «${p.nombre}»: su credencial deja de valer, la cuenta técnica queda suspendida y no tiene vuelta.`}
    </p>
    <label class="campo">
      <span>Motivo</span>
      <input placeholder="Obligatorio (queda en la auditoría)" required maxlength="300" bind:value={motivo} />
    </label>
    <div class="fila">
      <button class="btn" class:peligro={p.estado === 'revocada'} disabled={ocupado || !motivo.trim()}>
        {p.estado === 'pausada' ? 'Pausar' : 'Revocar'}
      </button>
      <button class="btn sutil" type="button" onclick={() => (pendiente = null)}>Cancelar</button>
    </div>
  </form>
{/if}

<Cargando promesa={integraciones}>
  {#snippet children(lista)}
    {#if lista.length}
      <div class="tabla-ancha">
        <table>
          <thead>
            <tr><th>Integración</th><th>Cuenta</th><th>Estado</th><th>Eventos</th><th>Último</th><th></th></tr>
          </thead>
          <tbody>
            {#each lista as i (i.id)}
              <tr class:baja={i.estado === 'revocada'}>
                <td>
                  <strong>{i.nombre}</strong>
                  <span class="sub">{i.nombre_conector} v{i.version}</span>
                </td>
                <td><a href={resolve('/usuarios/[id]', { id: String(i.cuenta_id) })}>{i.cuenta}</a></td>
                <td>{ESTADOS[i.estado]} <span class="sub">desde {fechaHora(i.estado_desde)}</span></td>
                <td>
                  {i.eventos}
                  {#if i.errores}<span class="error">· {i.errores} con error</span>{/if}
                </td>
                <td class="muted">{fechaHora(i.ultimo_evento)}</td>
                <td class="acciones">
                  <button class="btn sutil" type="button" onclick={() => (abierta = abierta === i.id ? null : i.id)}>
                    {abierta === i.id ? 'Ocultar eventos' : 'Ver eventos'}
                  </button>
                  {#if i.estado === 'activa'}
                    <button class="btn sutil" type="button" onclick={() => preguntar(i.id, i.nombre, 'pausada')}>
                      Pausar
                    </button>
                  {:else if i.estado === 'pausada'}
                    <button class="btn sutil" type="button" disabled={ocupado} onclick={() => cambiar(i.id, 'activa')}>
                      Reanudar
                    </button>
                  {/if}
                  {#if i.estado !== 'revocada'}
                    <button class="btn sutil" type="button" onclick={() => preguntar(i.id, i.nombre, 'revocada')}>
                      Revocar
                    </button>
                  {/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else}
      <p class="muted">No hay integraciones en esta organización.</p>
    {/if}
  {/snippet}
</Cargando>

{#if eventos}
  <h2>Eventos</h2>
  <label class="campo corto">
    <span>Estado</span>
    <select bind:value={filtro}>
      <option value="">Todos</option>
      {#each Object.entries(ESTADOS_EVENTO) as [v, n] (v)}<option value={v}>{n}</option>{/each}
    </select>
  </label>
  <Cargando promesa={eventos}>
    {#snippet children(lista)}
      {#if lista.length}
        <div class="tabla-ancha">
          <table>
            <thead>
              <tr><th>Recibido</th><th>Clave</th><th>Tipo</th><th>Estado</th><th>Intentos</th><th>Detalle</th></tr>
            </thead>
            <tbody>
              {#each lista as ev (ev.id)}
                <tr>
                  <td class="muted">{fechaHora(ev.recibido)}</td>
                  <td><code>{ev.clave}</code></td>
                  <td>{ev.tipo}</td>
                  <td class:error={ev.estado === 'error'}>{ESTADOS_EVENTO[ev.estado]}</td>
                  <td>{ev.intentos}</td>
                  <td class="sub">{ev.error || ev.resultado || ''}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}
        <p class="muted">No hay eventos.</p>
      {/if}
    {/snippet}
  </Cargando>
{/if}

<style>
  .sub {
    display: block;
    color: var(--muted);
    font-size: 0.9em;
  }
  .baja {
    opacity: 0.85;
  }
  .panel {
    display: grid;
    gap: 12px;
    margin: 12px 0 20px;
  }
  .acciones {
    white-space: nowrap;
  }
  .casilla {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  .corto {
    max-width: 220px;
  }
</style>
