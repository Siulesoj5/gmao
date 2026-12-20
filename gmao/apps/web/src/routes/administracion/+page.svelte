<script lang="ts">
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import Administradores from '#lib/features/organizaciones/Administradores.svelte';
  import Auditoria from '#lib/features/organizaciones/Auditoria.svelte';
  import SimularPermisos from '#lib/features/organizaciones/SimularPermisos.svelte';
  import Configuracion from '#lib/features/organizaciones/Configuracion.svelte';
  import { ESTADOS_ORG, ESTADOS_SOPORTE, type EstadoOrganizacion } from '#lib/features/organizaciones/etiquetas.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Administración de las organizaciones que se administran: el árbol, sus estados, módulos y ajustes (heredables),
   * administradores con alcance, entornos de prueba, accesos del soporte y auditoría.
   */
  const sesion = leerSesion();
  type Org = Respuesta<'/api/organizaciones'>[number];
  let orgs = $state<Org[]>([]);
  let cargando = $state(true);
  let elegida = $state<number | null>(null);
  let pestana = $state<'datos' | 'configuracion' | 'administradores' | 'permisos' | 'auditoria'>('datos');
  let vista = $state<'organizaciones' | 'soporte'>('organizaciones');

  async function cargar() {
    try {
      orgs = await api('GET', '/api/organizaciones');
      elegida ??= sesion.yo?.organizacion?.id ?? orgs[0]?.id ?? null;
    } catch (e) {
      avisos.error(mensajeDeError(e));
    } finally {
      cargando = false;
    }
  }
  void cargar();
  const org = $derived(orgs.find((o) => o.id === elegida) ?? null);
  // Orden del árbol: por la ruta («Grupo › Empresa › Planta»), así cada una sale debajo de la suya.
  const ordenadas = $derived([...orgs].sort((a, b) => a.ruta.localeCompare(b.ruta, 'es')));
  const nivel = (o: Org) => o.ruta.split(' › ').length - 1;

  // ── Datos y estado ──
  let datos = $state({ nombre: '', nivel: '', padre_id: '', notas: '', responsable_id: '' });
  $effect(() => {
    if (org)
      datos = {
        nombre: org.nombre,
        nivel: org.nivel,
        padre_id: org.padre_id ? String(org.padre_id) : '',
        notas: org.notas,
        responsable_id: org.responsable_id ? String(org.responsable_id) : '',
      };
  });
  const personas = api('GET', '/api/usuarios').catch(() => []);
  const niveles = api('GET', '/api/maestros/{lista}', { params: { lista: 'niveles_organizacion' } }).catch(() => null);
  const form = new EstadoForm();
  function guardarDatos(e: SubmitEvent) {
    e.preventDefault();
    if (!org) return;
    void form.run(async () => {
      await api('PUT', '/api/organizaciones/{id}', {
        params: { id: org.id },
        body: {
          nombre: datos.nombre,
          nivel: datos.nivel,
          padre_id: datos.padre_id ? Number(datos.padre_id) : null,
          notas: datos.notas,
          responsable_id: datos.responsable_id ? Number(datos.responsable_id) : null,
          // La versión leída: si otra persona la ha cambiado entretanto, el servidor avisa en lugar de pisarla.
          version: org.version,
        },
      });
      avisos.ok('Guardado');
      await cargar();
    });
  }
  let motivo = $state('');
  async function pasarA(estado: EstadoOrganizacion) {
    if (!org) return;
    try {
      await api('POST', '/api/organizaciones/{id}/estado', { params: { id: org.id }, body: { estado, motivo } });
      avisos.ok(`${org.nombre}: ${ESTADOS_ORG[estado].nombre.toLowerCase()}`);
      motivo = '';
      await cargar();
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }
  async function entornoPrueba() {
    if (!org) return;
    try {
      const r = await api('POST', '/api/organizaciones/{id}/entornos-prueba', { params: { id: org.id }, body: {} });
      avisos.ok(`Entorno de prueba creado con ${r.copiado.activos} máquinas y ${r.copiado.planes} planes`);
      elegida = r.id;
      await cargar();
      await sesion.cargar();
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }

  // ── Alta ──
  let alta = $state(false);
  let nueva = $state({ codigo: '', nombre: '', nivel: 'PLANTA' });
  const formAlta = new EstadoForm();
  function crear(e: SubmitEvent) {
    e.preventDefault();
    void formAlta.run(async () => {
      const r = await api('POST', '/api/organizaciones', {
        body: { ...nueva, padre_id: elegida },
      });
      alta = false;
      nueva = { codigo: '', nombre: '', nivel: 'PLANTA' };
      elegida = r.id;
      await cargar();
    });
  }

  // ── Soporte ──
  let solicitudes = $state(api('GET', '/api/soporte/solicitudes'));
  async function resolver(id: number, decision: 'autorizar' | 'denegar' | 'revocar') {
    try {
      await api('POST', '/api/soporte/solicitudes/{id}/resolver', { params: { id }, body: { decision } });
      solicitudes = api('GET', '/api/soporte/solicitudes');
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }
</script>

<div class="fila cabeza">
  <h1>Organizaciones</h1>
  <div class="pestanas" role="group" aria-label="Vista">
    <button type="button" aria-pressed={vista === 'organizaciones'} onclick={() => (vista = 'organizaciones')}>
      Árbol
    </button>
    <button type="button" aria-pressed={vista === 'soporte'} onclick={() => (vista = 'soporte')}>
      Accesos de soporte
    </button>
  </div>
</div>

{#if vista === 'soporte'}
  <p class="muted">
    El soporte técnico no ve ninguna organización hasta que alguien que la administra autoriza su acceso. Mientras dura,
    solo puede consultar, y cada consulta queda en la auditoría.
  </p>
  <Cargando promesa={solicitudes}>
    {#snippet children(lista)}
      <table>
        <thead>
          <tr>
            <th>Pedida</th><th>Organización</th><th>Quién</th><th>Motivo</th><th>Horas</th><th>Estado</th><th></th>
          </tr>
        </thead>
        <tbody>
          {#each lista as s (s.id)}
            <tr>
              <td>{fechaHora(s.solicitado)}</td>
              <td>{s.organizacion}</td>
              <td>{s.usuario}</td>
              <td>{s.motivo}</td>
              <td class="num">{s.horas}</td>
              <td>
                <span class="chapa" class:bien={s.vigente} class:alerta={s.estado === 'solicitado'}>
                  {ESTADOS_SOPORTE[s.estado]}
                </span>
                {#if s.vigente && s.hasta}<span class="muted">hasta {fechaHora(s.hasta)}</span>{/if}
              </td>
              <td class="fila">
                {#if s.puede_resolver && s.estado === 'solicitado'}
                  <button class="btn primario" type="button" onclick={() => resolver(s.id, 'autorizar')}>
                    Autorizar
                  </button>
                  <button class="btn" type="button" onclick={() => resolver(s.id, 'denegar')}>Denegar</button>
                {:else if s.vigente}
                  <button class="btn" type="button" onclick={() => resolver(s.id, 'revocar')}>Revocar</button>
                {/if}
              </td>
            </tr>
          {:else}
            <tr><td colspan="7" class="muted">No hay solicitudes de acceso.</td></tr>
          {/each}
        </tbody>
      </table>
    {/snippet}
  </Cargando>
{:else if cargando}
  <p class="muted" role="status">Cargando…</p>
{:else}
  <div class="dos">
    <section>
      <ul class="arbol">
        {#each ordenadas as o (o.id)}
          <li style="padding-left: {nivel(o) * 16}px">
            <button
              type="button"
              class="enlace"
              aria-current={o.id === elegida ? 'true' : undefined}
              onclick={() => (elegida = o.id)}
            >
              {o.nombre}
            </button>
            <span
              class="chapa"
              class:alerta={o.estado !== 'activa' && o.estado !== 'prueba'}
              class:bien={o.estado === 'activa'}
            >
              {ESTADOS_ORG[o.estado].nombre}
            </span>
            {#if o.entorno === 'prueba'}<span class="muted">· prueba</span>{/if}
          </li>
        {/each}
      </ul>
      <button class="btn" type="button" onclick={() => (alta = !alta)}>Nueva organización debajo de la elegida</button>
      {#if alta}
        <form class="formulario" onsubmit={crear}>
          <label class="campo"><span>Código</span><input required maxlength="20" bind:value={nueva.codigo} /></label>
          <label class="campo"><span>Nombre</span><input required maxlength="120" bind:value={nueva.nombre} /></label>
          <label class="campo">
            <span>Nivel</span>
            <select bind:value={nueva.nivel}>
              {#await niveles then n}
                {#each n?.filas.filter((f) => f.activo) ?? [] as f (f.codigo)}<option value={f.codigo}>
                    {f.nombre}
                  </option>{/each}
              {/await}
            </select>
          </label>
          {#if formAlta.error}<p class="error" role="alert">{formAlta.error}</p>{/if}
          <div><button class="btn primario" disabled={formAlta.ocupado}>Crear (empieza en alta)</button></div>
        </form>
      {/if}
    </section>

    {#if org}
      <section>
        <h2>{org.nombre} <span class="muted">· {org.codigo}</span></h2>
        <p class="muted">
          {org.ruta} · {org.personas} personas · {org.activos} máquinas
          {#if org.entorno === 'prueba'}· entorno de prueba{#if org.copiado}, copiado el {fechaHora(
                org.copiado,
              )}{/if}{/if}
        </p>
        <div class="pestanas" role="group" aria-label="Apartado">
          <button type="button" aria-pressed={pestana === 'datos'} onclick={() => (pestana = 'datos')}>
            Datos y estado
          </button>
          <button type="button" aria-pressed={pestana === 'configuracion'} onclick={() => (pestana = 'configuracion')}>
            Módulos y ajustes
          </button>
          <button
            type="button"
            aria-pressed={pestana === 'administradores'}
            onclick={() => (pestana = 'administradores')}
          >
            Administradores
          </button>
          <button type="button" aria-pressed={pestana === 'permisos'} onclick={() => (pestana = 'permisos')}>
            Simular permisos
          </button>
          <button type="button" aria-pressed={pestana === 'auditoria'} onclick={() => (pestana = 'auditoria')}>
            Auditoría
          </button>
        </div>

        {#if pestana === 'datos'}
          <p>
            <span class="chapa">{ESTADOS_ORG[org.estado].nombre}</span> desde {fechaHora(org.estado_desde)}.
            <span class="muted">{ESTADOS_ORG[org.estado].ayuda}</span>
          </p>
          {#if org.pasos.length}
            <div class="fila">
              <input
                placeholder="Motivo (queda en la auditoría)"
                aria-label="Motivo del cambio de estado"
                bind:value={motivo}
                maxlength="300"
              />
              {#each org.pasos as p (p)}
                <button
                  class="btn"
                  class:peligro={p === 'eliminada'}
                  type="button"
                  disabled={org.pasos_con_motivo.includes(p) && !motivo.trim()}
                  title={org.pasos_con_motivo.includes(p) && !motivo.trim() ? 'Escribe antes el motivo' : undefined}
                  onclick={() => pasarA(p)}
                >
                  Pasar a «{ESTADOS_ORG[p].nombre.toLowerCase()}»
                </button>
              {/each}
            </div>
            {#if org.pasos_con_motivo.length}
              <p class="muted">Suspender, dar de baja, archivar, eliminar o reactivar piden un motivo.</p>
            {/if}
            {#if (org.estado === 'alta' || org.estado === 'prueba') && !org.responsable_id}
              <p class="muted">Para empezar a usarla hace falta una persona responsable (abajo).</p>
            {/if}
            {#if org.pasos.includes('eliminada')}
              <p class="muted">Eliminar borra los datos personales de su gente y no se puede deshacer.</p>
            {/if}
          {/if}
          <form class="formulario" onsubmit={guardarDatos}>
            <label class="campo"><span>Nombre</span><input required bind:value={datos.nombre} /></label>
            <label class="campo">
              <span>Nivel</span>
              <select bind:value={datos.nivel}>
                {#await niveles then n}
                  {#each n?.filas ?? [] as f (f.codigo)}<option value={f.codigo}>{f.nombre}</option>{/each}
                {/await}
              </select>
            </label>
            <label class="campo">
              <span>Cuelga de</span>
              <select bind:value={datos.padre_id}>
                <option value="">Ninguna (arriba del todo)</option>
                {#each ordenadas.filter((o) => o.id !== org.id) as o (o.id)}<option value={String(o.id)}>
                    {o.ruta}
                  </option>{/each}
              </select>
            </label>
            <label class="campo">
              <span>Responsable</span>
              <select bind:value={datos.responsable_id}>
                <option value="">Sin responsable</option>
                {#await personas then lista}
                  {#if datos.responsable_id && !lista.some((p) => String(p.id) === datos.responsable_id)}
                    <option value={datos.responsable_id}>Persona {datos.responsable_id}</option>
                  {/if}
                  {#each lista.filter((p) => p.activo) as p (p.id)}<option value={String(p.id)}>
                      {p.nombre}
                    </option>{/each}
                {/await}
              </select>
            </label>
            <label class="campo"><span>Notas</span><textarea rows="2" bind:value={datos.notas}></textarea></label>
            {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
            <div><button class="btn primario" disabled={form.ocupado}>Guardar</button></div>
          </form>
          {#if org.entorno === 'produccion'}
            <h3>Entorno de prueba</h3>
            <p class="muted">
              Crea una organización aparte con una copia de sus ubicaciones, máquinas, almacenes, existencias, planes y
              puntos de medida, para probar sin tocar los datos reales. No se copian personas ni órdenes. Los datos van
              siempre de la real a la de prueba, nunca al revés.
            </p>
            <button class="btn" type="button" onclick={entornoPrueba}>Crear entorno de prueba con sus datos</button>
          {/if}
        {:else if pestana === 'configuracion'}
          <Configuracion id={org.id} />
        {:else if pestana === 'administradores'}
          <Administradores id={org.id} />
        {:else if pestana === 'permisos'}
          <SimularPermisos id={org.id} />
        {:else}
          <Auditoria id={org.id} />
        {/if}
      </section>
    {/if}
  </div>
{/if}

<style>
  .dos {
    display: grid;
    grid-template-columns: minmax(220px, 300px) 1fr;
    gap: 32px;
    align-items: start;
  }
  @media (max-width: 900px) {
    .dos {
      grid-template-columns: 1fr;
    }
  }
  .arbol {
    list-style: none;
    padding: 0;
    margin: 0 0 12px;
    display: grid;
    gap: 6px;
  }
  .enlace {
    border: 0;
    background: none;
    padding: 0;
    font: inherit;
    color: var(--accent);
    cursor: pointer;
    text-align: left;
  }
  .enlace[aria-current='true'] {
    font-weight: 700;
    color: var(--text);
  }
  .peligro {
    color: var(--danger);
  }
</style>
