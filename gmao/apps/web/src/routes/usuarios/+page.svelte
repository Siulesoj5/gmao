<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { diaCorto, hoyTexto } from '#lib/features/ordenes/lista.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import {
    conexionCorta,
    estadoHabilitacion,
    llevaEspecialidad,
    ROLES,
    ROLES_PLURAL,
    type Rol,
  } from '#lib/features/usuarios/personas.ts';
  import Avatar from '#lib/ui/Avatar.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import CabeceraColumna from '#lib/ui/CabeceraColumna.svelte';
  import FiltrosColumnas from '#lib/ui/FiltrosColumnas.svelte';
  import { ListaColumnas } from '#lib/ui/columnas.svelte.ts';
  import { numero } from '#lib/ui/formato.ts';
  import Grupo from '#lib/ui/Grupo.svelte';
  import Interruptor from '#lib/ui/Interruptor.svelte';
  import { Plegados, Recordado } from '#lib/ui/recordar.svelte.ts';
  import SelectorVista from '#lib/ui/SelectorVista.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { menuContextual } from '#lib/ui/clic-derecho.ts';
  import { accionesPersona } from '#lib/features/usuarios/acciones-persona.ts';
  import { menuPersona } from '#lib/features/usuarios/menu-persona.ts';

  /**
   * Personas que entran en la aplicación: rol (fija qué puede hacer cada una, ver docs/ingenieria/roles.md),
   * especialidad (de la tabla maestra) y sus datos: teléfono, puesto, coste por hora y notas.
   * Dos vistas: la lista agrupada por rol, con sus habilitaciones y su carga, y la matriz de habilitaciones (persona
   * por tipo, con la caducidad). Al pulsar una persona se abre su ficha.
   */
  const sesion = leerSesion();
  const accPersona = accionesPersona((id) => sesion.verComo(id));
  const quien = $derived({ yo: sesion.yo?.id, administrador: sesion.yo?.rol === 'administrador' });
  const especialidades = api('GET', '/api/maestros/{lista}', { params: { lista: 'especialidades' } }).then((m) =>
    m.filas.filter((f) => f.activo),
  );
  type Habilitacion = Respuesta<'/api/usuarios/{id}/accesos'>['habilitaciones'][number];
  let version = $state(0);
  const personas = $derived.by(() => {
    void version;
    return api('GET', '/api/usuarios');
  });
  // Las habilitaciones de cada persona, para la lista y la matriz.
  const accesos = $derived(
    personas.then((l) =>
      Promise.all(
        l.map((x) =>
          api('GET', '/api/usuarios/{id}/accesos', { params: { id: x.id } })
            .then((a) => [x.id, a.habilitaciones] as const)
            .catch(() => [x.id, []] as const),
        ),
      ).then((pares) => Object.fromEntries(pares) as Record<number, Habilitacion[]>),
    ),
  );
  // Carga: horas de las órdenes asignadas sin terminar frente a sus horas por semana.
  const carga: Promise<Record<number, number>> = api('GET', '/api/asignables')
    .then((l) => Object.fromEntries(l.map((x) => [x.id, x.horas_semana ? x.horas_pendientes / x.horas_semana : 0])))
    .catch(() => ({}));
  const tipos = api('GET', '/api/maestros/{lista}', { params: { lista: 'habilitaciones' } })
    .then((m) => m.filas.filter((f) => f.activo))
    .catch(() => []);
  // Para ordenar y filtrar por lo que no viene en la lista de personas.
  let habsDe = $state.raw<Record<number, Habilitacion[]>>({});
  let cargaDe = $state.raw<Record<number, number>>({});
  $effect(() => {
    void accesos.then(
      (h) => (habsDe = h),
      () => undefined,
    );
  });
  void carga.then((c) => (cargaDe = c));
  const VISTAS = [
    { valor: 'lista', nombre: 'Lista', icono: 'list' },
    { valor: 'matriz', nombre: 'Habilitaciones', icono: 'award' },
  ] as const;
  const vista = new Recordado<'lista' | 'matriz'>('personal.vista', 'lista', ['lista', 'matriz']);
  const plegados = new Plegados('personal');
  let buscar = $state('');
  let filtroEsp = $state('');
  let soloActivas = $state(true);
  const hoy = hoyTexto();
  let nombresEsp = $state<Record<string, string>>({});
  void especialidades.then((l) => (nombresEsp = Object.fromEntries(l.map((x) => [x.codigo, x.nombre]))));
  const TONOS_ESP = ['', 'aviso', 'bien', 'violeta', 'gris'];
  const tonoEsp = (c: string) => {
    const i = Object.keys(nombresEsp).indexOf(c);
    return i < 0 ? 'gris' : TONOS_ESP[i % TONOS_ESP.length];
  };

  type Persona = Awaited<typeof personas>[number];
  const columnas = new ListaColumnas<Persona>('personal', {
    persona: { nombre: 'Persona', valor: (p) => p.nombre },
    especialidad: {
      nombre: 'Especialidad',
      valor: (p) =>
        llevaEspecialidad(p.rol) && p.especialidad ? (nombresEsp[p.especialidad] ?? p.especialidad) : null,
      etiquetas: (p) =>
        llevaEspecialidad(p.rol) && p.especialidad
          ? (nombresEsp[p.especialidad] ?? p.especialidad)
          : 'Sin especialidad',
    },
    habilitaciones: {
      nombre: 'Habilitaciones',
      valor: (p) => habsDe[p.id]?.length ?? 0,
      etiquetas: (p) => (habsDe[p.id]?.length ? habsDe[p.id]!.map((h) => h.nombre) : 'Sin habilitaciones'),
      sentidos: ['Quien tiene menos primero', 'Quien tiene más primero'],
    },
    carga: {
      nombre: 'Carga',
      tipo: 'numero',
      unidad: '%',
      valor: (p) => (cargaDe[p.id] === undefined ? null : Math.round(cargaDe[p.id]! * 100)),
    },
    conexion: { nombre: 'Última conexión', tipo: 'fecha', valor: (p) => p.ultima_conexion },
    activa: { nombre: 'Activa', valor: (p) => (p.activo ? 'Activa' : 'De baja') },
  });

  let alta = $state(false);
  let nombre = $state('');
  let email = $state('');
  let password = $state('');
  let rol = $state<Rol>('operador');
  let especialidad = $state('general');
  let puesto = $state('');
  let telefono = $state('');
  let coste_hora = $state<number | null>(null);
  const form = new EstadoForm();

  function crear(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/usuarios', {
        body: {
          nombre: nombre.trim(),
          email: email.trim(),
          password,
          rol,
          ...(llevaEspecialidad(rol) ? { especialidad } : {}),
          puesto,
          telefono,
          coste_hora,
        },
      });
      avisos.ok(`Alta hecha. ${nombre} cambiará la contraseña al entrar.`);
      nombre = email = password = puesto = telefono = '';
      coste_hora = null;
      alta = false;
      version++;
    });
  }

  async function cambiar(id: number, cambios: { rol?: Rol; especialidad?: string; activo?: boolean }) {
    try {
      await api('PATCH', '/api/usuarios/{id}', { params: { id }, body: cambios });
      avisos.ok('Guardado');
    } catch (e) {
      avisos.error(e instanceof Error ? e.message : 'No se ha podido guardar');
    }
    version++;
  }
</script>

<div class="cabecera">
  <h1>Personal y recursos</h1>
  <SelectorVista opciones={VISTAS} valor={vista.valor} cambiar={(v) => vista.poner(v)} />
  <div class="herramientas">
    <input type="search" placeholder="Nombre o puesto" aria-label="Buscar persona" bind:value={buscar} />
    <select bind:value={filtroEsp} aria-label="Especialidad">
      <option value="">Todas las especialidades</option>
      {#each Object.entries(nombresEsp) as [c, n] (c)}<option value={c}>{n}</option>{/each}
    </select>
    <Interruptor bind:marcado={soloActivas} texto="Solo activas" borde />
    <button class="btn primario" type="button" onclick={() => (alta = !alta)}>
      <Icono nombre="plus" tamano={15} />Nueva persona
    </button>
  </div>
</div>

{#if alta}
  <form class="panel alta" onsubmit={crear}>
    <div class="rejilla">
      <label class="campo"><span>Nombre</span><input required bind:value={nombre} /></label>
      <label class="campo"><span>Email</span><input type="email" required bind:value={email} /></label>
      <label class="campo">
        <span>Contraseña inicial</span><input required minlength="10" bind:value={password} />
      </label>
      <label class="campo">
        <span>Rol</span>
        <select bind:value={rol}>
          {#each Object.entries(ROLES) as [v, n] (v)}<option value={v}>{n}</option>{/each}
        </select>
      </label>
      {#if llevaEspecialidad(rol)}
        <label class="campo">
          <span>Especialidad</span>
          <select bind:value={especialidad}>
            {#await especialidades then lista}
              {#each lista as x (x.codigo)}<option value={x.codigo}>{x.nombre}</option>{/each}
            {/await}
          </select>
        </label>
      {/if}
      <label class="campo"><span>Puesto</span><input maxlength="80" bind:value={puesto} /></label>
      <label class="campo"><span>Teléfono</span><input type="tel" maxlength="40" bind:value={telefono} /></label>
      <label class="campo">
        <span>Coste por hora (€)</span><input type="number" min="0" step="0.01" bind:value={coste_hora} />
      </label>
    </div>
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <div><button class="btn primario" disabled={form.ocupado}>Dar de alta</button></div>
  </form>
{/if}

<Cargando promesa={Promise.all([personas, accesos, carga, tipos])}>
  {#snippet children([todas, habs, cargas, tiposHab])}
    {@const q = buscar.trim().toLowerCase()}
    {@const coinciden = todas.filter(
      (p) =>
        (!soloActivas || p.activo) &&
        (!filtroEsp || p.especialidad === filtroEsp) &&
        (!q || `${p.nombre} ${p.puesto} ${p.email}`.toLowerCase().includes(q)),
    )}
    {@const lista = columnas.filtrar(coinciden)}
    {@const todasHabs = lista.flatMap((p) => habs[p.id] ?? [])}
    {@const caducadas = todasHabs.filter((h) => estadoHabilitacion(h.caduca, hoy) === 'caducada').length}
    {@const pronto = todasHabs.filter((h) => estadoHabilitacion(h.caduca, hoy) === 'pronto').length}
    <p class="resumen">
      <span><b>{todas.filter((p) => p.activo).length}</b> personas activas</span>
      <span><b>{todas.filter((p) => p.activo && p.rol === 'tecnico').length}</b> técnicos</span>
      <span class:alerta={caducadas > 0}><b>{caducadas}</b> habilitaciones caducadas</span>
      <span><b>{pronto}</b> caducan en 30 días</span>
    </p>

    <FiltrosColumnas lista={columnas} filas={coinciden} />

    {#if vista.valor === 'lista'}
      {#each Object.keys(ROLES) as Rol[] as r (r)}
        {@const delRol = lista.filter((p) => p.rol === r)}
        {#if delRol.length}
          <Grupo
            nombre={ROLES_PLURAL[r]}
            n={delRol.length}
            plegado={plegados.plegado(r)}
            alternar={() => plegados.alternar(r)}
          >
            <div class="tabla-ancha">
              <table class="fija">
                <colgroup>
                  <col style:width="26%" /><col style:width="190px" /><col /><col style:width="170px" /><col
                    style:width="155px"
                  /><col style:width="95px" />
                </colgroup>
                <thead>
                  <tr>
                    <th aria-sort={columnas.sentido('persona')}>
                      <CabeceraColumna lista={columnas} columna="persona" />
                    </th><th aria-sort={columnas.sentido('especialidad')}>
                      <CabeceraColumna lista={columnas} columna="especialidad" />
                    </th><th aria-sort={columnas.sentido('habilitaciones')}>
                      <CabeceraColumna lista={columnas} columna="habilitaciones" />
                    </th><th aria-sort={columnas.sentido('carga')}>
                      <CabeceraColumna lista={columnas} columna="carga" />
                    </th><th aria-sort={columnas.sentido('conexion')}>
                      <CabeceraColumna lista={columnas} columna="conexion" />
                    </th><th aria-sort={columnas.sentido('activa')}>
                      <CabeceraColumna lista={columnas} columna="activa" />
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {#each columnas.ordenar(delRol) as p (p.id)}
                    {@const c = cargas[p.id]}
                    <tr
                      class="abrible"
                      class:baja={!p.activo}
                      use:menuContextual={() => menuPersona(p, quien, accPersona)}
                    >
                      <td>
                        <span class="quien">
                          <Avatar nombre={p.nombre} />
                          <span>
                            <a class="nombre" href={resolve('/usuarios/[id]', { id: String(p.id) })}>{p.nombre}</a>
                            <span class="sub">{p.puesto || ROLES[p.rol]}</span>
                          </span>
                        </span>
                      </td>
                      <td>
                        {#if llevaEspecialidad(p.rol) && p.especialidad}
                          <span class="chapa {tonoEsp(p.especialidad)}">
                            {nombresEsp[p.especialidad] ?? p.especialidad}
                          </span>
                        {:else}<span class="muted">—</span>{/if}
                      </td>
                      <td class="habs">
                        {#each habs[p.id] ?? [] as h (h.tipo)}
                          {@const e = estadoHabilitacion(h.caduca, hoy)}
                          <span class="etiqueta hab {e}">
                            <Icono nombre="award" tamano={13} />{h.nombre}{e === 'caducada'
                              ? ' · caducada'
                              : e === 'pronto'
                                ? ` · caduca ${diaCorto(h.caduca)}`
                                : ''}
                          </span>
                        {:else}<span class="muted">—</span>{/each}
                      </td>
                      <td>
                        {#if c === undefined}<span class="muted">—</span>
                        {:else}
                          <span class="carga">
                            <span class="barra">
                              <span
                                class:lleno={c >= 0.8 && c <= 1}
                                class:exceso={c > 1}
                                style:width="{Math.min(c, 1) * 100}%"
                              ></span>
                            </span>
                            {numero(c * 100, 0)} %
                          </span>
                        {/if}
                      </td>
                      <td class="muted">{conexionCorta(p.ultima_conexion)}</td>
                      <td class="encima">
                        <Interruptor
                          marcado={Boolean(p.activo)}
                          etiqueta="Activa"
                          disabled={p.id === sesion.yo?.id}
                          cambiar={(v) => void cambiar(p.id, { activo: v })}
                        />
                      </td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
          </Grupo>
        {/if}
      {:else}
        <p class="muted vacio">Ninguna persona con estos filtros.</p>
      {/each}
      <p class="muted nota">La carga son las horas de sus órdenes sin terminar frente a sus horas por semana.</p>
    {:else}
      <div class="tabla-ancha">
        <table class="matriz">
          <thead>
            <tr>
              <th>Persona</th>
              {#each tiposHab as t (t.codigo)}<th class="celda">{t.nombre}</th>{/each}
            </tr>
          </thead>
          <tbody>
            {#each columnas.ordenar(lista) as p (p.id)}
              <tr use:menuContextual={() => menuPersona(p, quien, accPersona)}>
                <td>
                  <span class="quien">
                    <Avatar nombre={p.nombre} />
                    <a class="nombre" href={resolve('/usuarios/[id]', { id: String(p.id) })}>{p.nombre}</a>
                  </span>
                </td>
                {#each tiposHab as t (t.codigo)}
                  {@const h = (habs[p.id] ?? []).find((x) => x.tipo === t.codigo)}
                  <td class="celda">
                    {#if h}
                      {@const e = estadoHabilitacion(h.caduca, hoy)}
                      <span class="estado {e}">
                        <Icono
                          nombre={e === 'caducada' ? 'octagon-x' : e === 'pronto' ? 'clock' : 'badge-check'}
                          tamano={17}
                        />
                        <span>{h.caduca ? diaCorto(h.caduca) : 'sin caducidad'}</span>
                      </span>
                    {:else}<span class="nada">·</span>{/if}
                  </td>
                {/each}
              </tr>
            {/each}
          </tbody>
          <tfoot>
            <tr>
              <td class="muted">Personas habilitadas</td>
              {#each tiposHab as t (t.codigo)}
                <td class="celda">
                  {lista.filter((p) =>
                    (habs[p.id] ?? []).some(
                      (x) => x.tipo === t.codigo && estadoHabilitacion(x.caduca, hoy) !== 'caducada',
                    ),
                  ).length}
                </td>
              {/each}
            </tr>
          </tfoot>
        </table>
      </div>
      <p class="muted nota">
        Al asignar una orden de una máquina que pide una habilitación, se avisa si a la persona le falta o la tiene
        caducada. Las habilitaciones se cambian en la ficha de cada persona.
      </p>
    {/if}
  {/snippet}
</Cargando>

<style>
  .alta {
    display: grid;
    gap: 12px;
    margin-bottom: 16px;
  }
  .fija {
    table-layout: fixed;
  }
  .quien {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    white-space: normal;
  }
  .nombre {
    color: var(--text);
    font-weight: 550;
  }
  .abrible {
    position: relative;
  }
  .abrible:hover {
    background: var(--hover);
  }
  .abrible .nombre::after {
    content: '';
    position: absolute;
    inset: 0;
  }
  .encima {
    position: relative;
    z-index: 1;
  }
  .baja td {
    opacity: 0.55;
  }
  .habs {
    white-space: normal;
  }
  .hab {
    margin: 2px 4px 2px 0;
  }
  .hab.pronto {
    background: var(--warn-soft);
    color: var(--warn);
  }
  .hab.caducada {
    background: var(--danger-soft);
    color: var(--danger);
  }
  .carga {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    color: var(--muted);
  }
  .barra {
    display: inline-block;
    width: 90px;
    height: 4px;
    border-radius: 2px;
    background: var(--panel-2);
    overflow: hidden;
  }
  .barra > span {
    display: block;
    height: 100%;
    background: var(--ok);
  }
  .barra > .lleno {
    background: var(--warn);
  }
  .barra > .exceso {
    background: var(--danger);
  }
  .matriz .celda {
    text-align: center;
    white-space: normal;
    min-width: 110px;
    max-width: 160px;
  }
  .matriz .quien {
    white-space: nowrap;
  }
  .fija .chapa {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .estado {
    display: inline-grid;
    justify-items: center;
    gap: 2px;
    font-size: 12.5px;
  }
  .estado.vigente {
    color: var(--ok);
  }
  .estado.pronto {
    color: var(--warn);
    font-weight: 600;
  }
  .estado.caducada {
    color: var(--danger);
    font-weight: 600;
  }
  .nada {
    color: var(--linea);
  }
  tfoot td {
    border-top: 1px solid var(--border);
  }
  .nota {
    font-size: 13px;
  }
  .vacio {
    text-align: center;
    padding: 32px 0;
  }
</style>
