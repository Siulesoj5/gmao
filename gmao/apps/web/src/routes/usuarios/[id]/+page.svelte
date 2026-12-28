<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { ESTADOS, tonoEstado } from '#lib/features/ordenes/etiquetas.ts';
  import { acabada, diaCorto, hoyTexto } from '#lib/features/ordenes/lista.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import FichaPersona from '#lib/features/usuarios/FichaPersona.svelte';
  import {
    conexionCorta,
    estadoHabilitacion,
    llevaEspecialidad,
    ROLES,
    ROLES_PLURAL,
    type Rol,
    comoEstaba,
  } from '#lib/features/usuarios/personas.ts';
  import Avatar from '#lib/ui/Avatar.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { euros, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Ficha de una persona, que se lee como un documento: sus cifras, sus órdenes (las pendientes y las últimas
   * terminadas) y sus habilitaciones a la izquierda; sus datos, las máquinas a su cargo y sus permisos propios a la
   * derecha. «Editar» abre sus datos, su contraseña temporal, sus habilitaciones y sus permisos.
   */
  const sesion = leerSesion();
  const id = Number(page.params.id);
  const hoy = hoyTexto();
  let version = $state(0);
  let editando = $state(false);
  const datos = $derived.by(() => {
    void version;
    return Promise.all([
      api('GET', '/api/usuarios').then((l) => l.find((p) => p.id === id) ?? null),
      api('GET', '/api/usuarios/{id}/accesos', { params: { id } }).catch(() => null),
      api('GET', '/api/asignables')
        .then((l) => l.find((x) => x.id === id) ?? null)
        .catch(() => null),
      api('GET', '/api/ordenes', { query: { asignado_id: id } }).catch(() => []),
    ]);
  });
  let nombresEsp = $state<Record<string, string>>({});
  const especialidades = api('GET', '/api/maestros/{lista}', { params: { lista: 'especialidades' } })
    .then((m) => m.filas.filter((f) => f.activo))
    .catch(() => []);
  void especialidades.then((l) => (nombresEsp = Object.fromEntries(l.map((x) => [x.codigo, x.nombre]))));

  /** Los roles propios que se pueden dar aquí (ADR 0030); sin permiso para verlos, ninguno. */
  const rolesPropios = api('GET', '/api/roles')
    .then((r) => r.roles.filter((x) => x.activo))
    .catch(() => []);

  async function cambiar(cambios: { rol?: Rol; especialidad?: string; rol_propio_id?: number | null }) {
    const [antes] = await datos;
    try {
      await api('PATCH', '/api/usuarios/{id}', { params: { id }, body: cambios });
      if (antes) {
        // Deshacer un rol propio vuelve al que tenía: su rol propio o su rol del programa.
        const deshacer =
          cambios.rol_propio_id === undefined
            ? comoEstaba(antes, cambios)
            : antes.rol_propio_id
              ? { rol_propio_id: antes.rol_propio_id }
              : { rol: antes.rol, rol_propio_id: null };
        avisos.hecho(
          'Guardado',
          () => api('PATCH', '/api/usuarios/{id}', { params: { id }, body: deshacer }),
          () => version++,
        );
      }
      version++;
    } catch (e) {
      avisos.error(e instanceof Error ? e.message : 'No se ha podido guardar');
    }
  }
  const esteMes = hoy.slice(0, 7);
</script>

<Cargando promesa={datos}>
  {#snippet children([p, acc, carga, ordenes])}
    {#if !p}
      <p class="muted">Esa persona no existe o no la puedes ver.</p>
    {:else}
      {@const pendientes = ordenes.filter((o) => !acabada(o.estado))}
      {@const cerradas = ordenes
        .filter((o) => acabada(o.estado) && o.fin)
        .toSorted((a, b) => (b.fin ?? '').localeCompare(a.fin ?? ''))}
      {@const delMes = cerradas.filter((o) => (o.fin ?? '').startsWith(esteMes))}
      <nav class="migas" aria-label="Dónde estás">
        <a href={resolve('/usuarios')}><Icono nombre="users" tamano={15} />Personal y recursos</a>
        <Icono nombre="chevron-right" tamano={14} />
        <span>{ROLES_PLURAL[p.rol]}</span>
      </nav>

      <div class="documento">
        <article>
          <div class="doc-titulo">
            <span class="persona">
              <Avatar nombre={p.nombre} tamano={64} />
              <span>
                <h1>{p.nombre}</h1>
                <span class="muted">
                  {[p.puesto, llevaEspecialidad(p.rol) ? nombresEsp[p.especialidad] : ''].filter(Boolean).join(' · ') ||
                    ROLES[p.rol]}
                  {#if !p.activo}<span class="chapa gris">De baja</span>{/if}
                </span>
              </span>
            </span>
            <span class="fila">
              {#if p.id !== sesion.yo?.id && p.activo}
                <button class="btn" type="button" onclick={() => sesion.verComo(p.id)}>
                  <Icono nombre="eye" tamano={15} />Ver como
                </button>
              {/if}
              <button class="btn" type="button" onclick={() => (editando = !editando)}>
                <Icono nombre="pencil" tamano={15} />{editando ? 'Cerrar' : 'Editar'}
              </button>
            </span>
          </div>

          {#if editando}
            <div class="formulario roles">
              <label class="campo">
                <span><Icono nombre="shield" tamano={16} />Rol en esta organización</span>
                <select value={p.rol} onchange={(e) => cambiar({ rol: e.currentTarget.value as Rol })}>
                  {#each Object.entries(ROLES) as [v, n] (v)}<option value={v}>{n}</option>{/each}
                </select>
              </label>
              {#await rolesPropios then propios}
                {#if propios.length || p.rol_propio_id}
                  <label class="campo">
                    <span><Icono nombre="shield-check" tamano={16} />Rol propio</span>
                    <select
                      value={p.rol_propio_id ?? ''}
                      onchange={(e) =>
                        cambiar({ rol_propio_id: e.currentTarget.value ? Number(e.currentTarget.value) : null })}
                    >
                      <option value="">Ninguno: el rol tal cual</option>
                      {#each propios as r (r.id)}
                        <option value={r.id}>{r.nombre} (parte de {ROLES[r.plantilla]})</option>
                      {/each}
                    </select>
                  </label>
                {/if}
              {/await}
              {#if llevaEspecialidad(p.rol)}
                <label class="campo">
                  <span><Icono nombre="wrench" tamano={16} />Especialidad</span>
                  <select
                    value={p.especialidad}
                    disabled={!p.principal}
                    onchange={(e) => cambiar({ especialidad: e.currentTarget.value })}
                  >
                    {#await especialidades then lista}
                      {#if !lista.some((x) => x.codigo === p.especialidad)}
                        <option value={p.especialidad}>{p.especialidad}</option>
                      {/if}
                      {#each lista as x (x.codigo)}<option value={x.codigo}>{x.nombre}</option>{/each}
                    {/await}
                  </select>
                </label>
              {/if}
            </div>
            <FichaPersona
              persona={p}
              alGuardar={() => {
                editando = false;
                version++;
              }}
              alCerrar={() => (editando = false)}
            />
          {:else}
            <div class="cifras">
              <div><span class="grande">{delMes.length}</span> órdenes terminadas este mes</div>
              <div>
                <span class="grande">
                  {numero(
                    delMes.reduce((s, o) => s + (o.horas_trabajo ?? 0), 0),
                    1,
                  )} h
                </span>
                trabajadas este mes
              </div>
              <div>
                <span class="grande">
                  {carga && carga.horas_semana
                    ? `${numero((carga.horas_pendientes / carga.horas_semana) * 100, 0)} %`
                    : '—'}
                </span>
                de carga
              </div>
              <div><span class="grande">{pendientes.length}</span> órdenes pendientes</div>
            </div>

            <h2 class="doc-seccion">
              <Icono nombre="ordenes" tamano={17} />Órdenes <span class="n">pendientes y últimas terminadas</span>
            </h2>
            <table class="lineas">
              <tbody>
                {#each [...pendientes, ...cerradas.slice(0, 5)] as o (o.id)}
                  <tr>
                    <td class="muted num-orden">{o.id}</td>
                    <td class="titulo">
                      <a href={resolve('/ordenes/[id]', { id: String(o.id) })}>{o.activo_codigo} · {o.titulo}</a>
                    </td>
                    <td><span class="chapa {tonoEstado(o.estado)}">{ESTADOS[o.estado]}</span></td>
                    <td class="muted fecha">
                      {diaCorto(acabada(o.estado) ? o.fin : (o.fecha_programada ?? o.creada))}
                    </td>
                  </tr>
                {:else}
                  <tr><td class="muted">No tiene órdenes.</td></tr>
                {/each}
              </tbody>
            </table>

            <h2 class="doc-seccion">
              <Icono nombre="award" tamano={17} />Habilitaciones
              <span class="n">{acc?.habilitaciones.length ?? 0}</span>
            </h2>
            <table class="lineas">
              <tbody>
                {#each acc?.habilitaciones ?? [] as h (h.tipo)}
                  {@const e = estadoHabilitacion(h.caduca, hoy)}
                  <tr>
                    <td>{h.nombre}</td>
                    <td class="muted derecha">
                      {h.caduca
                        ? `${e === 'caducada' ? 'caducó el' : 'caduca el'} ${diaCorto(h.caduca)}`
                        : 'sin caducidad'}
                    </td>
                    <td class="derecha estado {e}">
                      {e === 'caducada' ? 'caducada' : e === 'pronto' ? 'caduca pronto' : 'vigente'}
                    </td>
                  </tr>
                {:else}
                  <tr><td class="muted">Ninguna. Se añaden con «Editar».</td></tr>
                {/each}
              </tbody>
            </table>
          {/if}
        </article>

        <aside>
          <dl class="propiedades">
            <div>
              <dt><Icono nombre="shield" tamano={15} />Rol</dt>
              <dd>{ROLES[p.rol]}</dd>
            </div>
            {#if llevaEspecialidad(p.rol)}
              <div>
                <dt><Icono nombre="wrench" tamano={15} />Especialidad</dt>
                <dd><span class="chapa">{nombresEsp[p.especialidad] ?? p.especialidad}</span></dd>
              </div>
            {/if}
            <div>
              <dt><Icono nombre="briefcase" tamano={15} />Puesto</dt>
              <dd>{p.puesto || '—'}</dd>
            </div>
            <div>
              <dt><Icono nombre="phone" tamano={15} />Teléfono</dt>
              <dd>{p.telefono || '—'}</dd>
            </div>
            <div>
              <dt><Icono nombre="mail" tamano={15} />Correo</dt>
              <dd class="correo">{p.email}</dd>
            </div>
            <div>
              <dt><Icono nombre="euro" tamano={15} />Coste por hora</dt>
              <dd>{p.coste_hora === null ? '—' : euros(p.coste_hora)}</dd>
            </div>
            <div>
              <dt><Icono nombre="clock" tamano={15} />Horas a la semana</dt>
              <dd>{numero(p.horas_semana)} h</dd>
            </div>
            <div>
              <dt><Icono nombre="log-in" tamano={15} />Última conexión</dt>
              <dd>{conexionCorta(p.ultima_conexion)}</dd>
            </div>
          </dl>

          {#if acc}
            <h2 class="doc-seccion">
              <Icono nombre="activos" tamano={17} />Máquinas a las que está limitada
              <span class="n">{acc.activos.length}</span>
            </h2>
            {#if acc.activos.length}
              <ul class="propiedades lista">
                {#each acc.activos as a (a.id)}
                  <li><a href={resolve('/activos/[id]', { id: String(a.id) })}>{a.codigo} · {a.nombre}</a></li>
                {/each}
              </ul>
            {:else}
              <p class="muted">Ninguna: ve todas las de su organización.</p>
            {/if}

            <h2 class="doc-seccion">
              <Icono nombre="lock" tamano={17} />Permisos
              <span class="n">
                los de su rol{acc.permisos.length
                  ? `, con ${acc.permisos.length} cambio${acc.permisos.length > 1 ? 's' : ''}`
                  : ''}
              </span>
            </h2>
            {#if acc.permisos.length}
              <ul class="propiedades lista">
                {#each acc.permisos as x (x.permiso)}
                  <li>
                    {x.permiso}
                    <span class="sub">{x.concedido ? 'añadido a su rol' : 'quitado de su rol'}</span>
                  </li>
                {/each}
              </ul>
            {/if}
          {/if}
        </aside>
      </div>
    {/if}
  {/snippet}
</Cargando>

<style>
  .persona {
    display: flex;
    align-items: center;
    gap: 16px;
  }
  .persona .muted {
    display: inline-flex;
    gap: 8px;
    align-items: center;
    margin-top: 2px;
  }
  .cifras {
    margin-top: 18px;
  }
  .roles {
    margin: 16px 0 0;
  }
  .lineas {
    border: 0;
    background: transparent;
  }
  .lineas td {
    padding-left: 2px;
  }
  .num-orden {
    width: 60px;
  }
  .titulo {
    white-space: normal;
  }
  .titulo a {
    color: var(--text);
  }
  .fecha,
  .derecha {
    text-align: right;
    white-space: nowrap;
  }
  .estado {
    font-size: 13px;
    width: 120px;
  }
  .estado.vigente {
    color: var(--ok);
  }
  .estado.pronto {
    color: var(--warn);
  }
  .estado.caducada {
    color: var(--danger);
  }
  .correo {
    overflow-wrap: anywhere;
  }
  .lista {
    list-style: none;
    padding: 4px 18px;
  }
  .lista li {
    padding: 10px 0;
    border-bottom: 1px solid var(--border);
  }
  .lista li:last-child {
    border-bottom: 0;
  }
  .lista a {
    color: var(--text);
  }
</style>
