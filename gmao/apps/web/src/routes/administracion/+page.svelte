<script lang="ts">
  import { AMBITOS_ENTORNO, type AmbitoNoProductivo } from '#lib/features/organizaciones/ambitos.ts';
  import PaginaFormulario from '#lib/ui/PaginaFormulario.svelte';
  import { PaginaAlta } from '#lib/ui/pagina-alta.svelte.ts';
  import { menuContextual } from '#lib/ui/clic-derecho.ts';
  import type { EntradaMenu } from '#lib/ui/menu.svelte.ts';
  import { copiar } from '#lib/ui/portapapeles.ts';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api, type Esquema, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import type { NombreIcono } from '#lib/features/marco/iconos.ts';
  import AccesoEmergencia from '#lib/features/organizaciones/AccesoEmergencia.svelte';
  import Administradores from '#lib/features/organizaciones/Administradores.svelte';
  import Auditoria from '#lib/features/organizaciones/Auditoria.svelte';
  import CabeceraAdministracion from '#lib/features/organizaciones/CabeceraAdministracion.svelte';
  import Configuracion from '#lib/features/organizaciones/Configuracion.svelte';
  import DerechosUso from '#lib/features/organizaciones/DerechosUso.svelte';
  import PuestaEnMarcha from '#lib/features/organizaciones/PuestaEnMarcha.svelte';
  import PersonalizarInterfaz from '#lib/features/organizaciones/PersonalizarInterfaz.svelte';
  import CierreOrganizacion from '#lib/features/organizaciones/CierreOrganizacion.svelte';
  import RetencionBloqueos from '#lib/features/organizaciones/RetencionBloqueos.svelte';
  import TransferenciasPrueba from '#lib/features/organizaciones/TransferenciasPrueba.svelte';
  import SimularPermisos from '#lib/features/organizaciones/SimularPermisos.svelte';
  import SelectorMaestro from '#lib/features/maestros/SelectorMaestro.svelte';
  import { ESTADOS_ORG, ESTADOS_SOPORTE, type EstadoOrganizacion } from '#lib/features/organizaciones/etiquetas.ts';
  import {
    COLUMNAS_ORG,
    filasOrganizaciones,
    iconoNivel,
    PERMISOS,
    resumenOrganizaciones,
    TONO_ESTADO_ORG,
    VERBO_ESTADO,
  } from '#lib/features/organizaciones/vista.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Avatar from '#lib/ui/Avatar.svelte';
  import CampoCodigo from '#lib/ui/CampoCodigo.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaHora } from '#lib/ui/formato.ts';
  import Grupo from '#lib/ui/Grupo.svelte';
  import Interruptor from '#lib/ui/Interruptor.svelte';
  import Kanban from '#lib/ui/Kanban.svelte';
  import { Plegados, Recordado } from '#lib/ui/recordar.svelte.ts';
  import SelectorVista from '#lib/ui/SelectorVista.svelte';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { conFicha } from '#lib/features/usuarios/ficha-breve.svelte.ts';

  /**
   * Administración de las organizaciones que se administran. Sin ninguna elegida, el árbol (o el Kanban por estado) con
   * los accesos del soporte por autorizar encima; con una elegida (?org=), su ficha: datos, módulos y ajustes
   * (heredables), administradores con alcance, simulación de permisos y auditoría, con sus propiedades y el cambio de
   * estado a la derecha. Con ?pestana=auditoria, la auditoría de la organización en la que se está.
   */
  const sesion = leerSesion();
  type Org = Respuesta<'/api/organizaciones'>[number];
  let orgs = $state<Org[]>([]);
  let cargando = $state(true);
  type Apartado =
    | 'marcha'
    | 'datos'
    | 'configuracion'
    | 'interfaz'
    | 'derechos'
    | 'administradores'
    | 'permisos'
    | 'auditoria'
    | 'retencion'
    | 'cierre';
  let pestana = $state<Apartado>('configuracion');

  const elegida = $derived(Number(page.url.searchParams.get('org')) || null);
  const verAuditoria = $derived(page.url.searchParams.get('pestana') === 'auditoria');
  const abrir = (id: number | null) =>
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- la dirección sale de resolve()
    goto(id ? `${resolve('/administracion')}?org=${id}` : resolve('/administracion'));
  const enlaceOrg = (id: number) => `${resolve('/administracion')}?org=${id}`;

  async function cargar() {
    try {
      orgs = await api('GET', '/api/organizaciones');
    } catch (e) {
      avisos.error(mensajeDeError(e));
    } finally {
      cargando = false;
    }
  }
  void cargar();
  const org = $derived(orgs.find((o) => o.id === elegida) ?? null);
  // Una organización en alta se abre por su puesta en marcha: es lo que queda por hacer. Solo al abrirla, no a cada
  // recarga, para no sacar a nadie del apartado en el que está.
  let abiertaPorMarcha: number | null = null;
  $effect(() => {
    if (org && org.id !== abiertaPorMarcha) {
      abiertaPorMarcha = org.id;
      if (org.estado === 'alta') pestana = 'marcha';
      else if (pestana === 'marcha') pestana = 'configuracion';
    }
  });
  // Orden del árbol: por la ruta («Grupo › Empresa › Planta»), así cada una sale debajo de la suya.
  const ordenadas = $derived([...orgs].sort((a, b) => a.ruta.localeCompare(b.ruta, 'es')));
  const padreDe = (o: Org) => orgs.find((x) => x.id === o.padre_id) ?? null;
  /** Las de arriba de la elegida, de la más alta a la más cercana, para las migas. */
  const arriba = $derived.by(() => {
    const l: Org[] = [];
    for (let p = org ? padreDe(org) : null; p && l.length < 20; p = padreDe(p)) l.unshift(p);
    return l;
  });
  const entornos = $derived(org ? orgs.filter((o) => o.origen_id === org.id && o.entorno === 'prueba') : []);

  // ── Lista ──
  type Vista = 'arbol' | 'kanban';
  const VISTAS = [
    { valor: 'arbol', nombre: 'Árbol', icono: 'list-tree' },
    { valor: 'kanban', nombre: 'Kanban', icono: 'kanban' },
  ] as const;
  const vista = new Recordado<Vista>('administracion.vista', 'arbol', ['arbol', 'kanban']);
  const plegados = new Plegados('administracion.organizaciones');
  let buscar = $state('');
  let verArchivadas = $state(false);
  const plegadas = $derived(orgs.filter((o) => plegados.plegado(String(o.id))).map((o) => o.id));
  const filas = $derived(filasOrganizaciones(orgs, { plegadas, buscar, archivadas: verArchivadas }));
  const resumen = $derived(resumenOrganizaciones(orgs));
  const nivelNombre = (codigo: string, n: Awaited<typeof niveles>) =>
    n?.filas.find((f) => f.codigo === codigo)?.nombre ?? codigo;
  const columnas = $derived(
    COLUMNAS_ORG.filter((e) => verArchivadas || e !== 'archivada').map((e) => ({
      nombre: ESTADOS_ORG[e].nombre,
      tono: TONO_ESTADO_ORG[e],
      elementos: filasOrganizaciones(orgs, { buscar, archivadas: true })
        .filter((f) => f.o.estado === e)
        .map((f) => f.o),
    })),
  );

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
    const params = { id: org.id };
    const { nombre, nivel, padre_id, notas, responsable_id } = org;
    void form.run(async () => {
      const { version } = await api('PUT', '/api/organizaciones/{id}', {
        params,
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
      avisos.hecho(
        'Guardado',
        () =>
          api('PUT', '/api/organizaciones/{id}', {
            params,
            body: { nombre, nivel, padre_id, notas, responsable_id, version },
          }),
        cargar,
      );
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
  const ICONO_PASO: Partial<Record<EstadoOrganizacion, NombreIcono>> = {
    activa: 'circle-play',
    prueba: 'flask-conical',
    suspendida: 'circle-pause',
    archivada: 'archive',
    baja: 'log-out',
    eliminada: 'trash-2',
  };
  let ambitoNuevo = $state<AmbitoNoProductivo>('pruebas');
  async function entornoPrueba() {
    if (!org) return;
    try {
      const r = await api('POST', '/api/organizaciones/{id}/entornos-prueba', {
        params: { id: org.id },
        body: { ambito: ambitoNuevo },
      });
      avisos.ok(
        `Entorno de ${AMBITOS_ENTORNO[ambitoNuevo].toLowerCase()} creado con ${r.copiado.activos} máquinas y ${r.copiado.planes} planes`,
      );
      await cargar();
      await sesion.cargar();
      void abrir(r.id);
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }

  // ── Alta ──
  const alta = new PaginaAlta('organizacion');
  let nueva = $state({ codigo: '', nombre: '', nivel: 'PLANTA', padre_id: '' });
  const formAlta = new EstadoForm();
  function empezarAlta(padre: number | null = null) {
    nueva.padre_id = String(padre ?? elegida ?? sesion.yo?.organizacion?.id ?? ordenadas[0]?.id ?? '');
    alta.abrir();
  }
  function crear(e: SubmitEvent) {
    e.preventDefault();
    void formAlta.run(async () => {
      const r = await api('POST', '/api/organizaciones', {
        body: {
          codigo: nueva.codigo,
          nombre: nueva.nombre,
          nivel: nueva.nivel,
          padre_id: nueva.padre_id ? Number(nueva.padre_id) : null,
        },
      });
      alta.cerrar();
      nueva = { codigo: '', nombre: '', nivel: 'PLANTA', padre_id: '' };
      await cargar();
      void abrir(r.id);
    });
  }

  // ── Soporte ──
  let solicitudes = $state(api('GET', '/api/soporte/solicitudes'));
  /** Lo que se deja cambiar al soporte en cada solicitud, de lo que ha pedido. Por defecto, nada: solo mirar. */
  let cambiosSoporte = $state<Record<number, Esquema<'Permiso'>[]>>({});
  async function resolver(id: number, decision: 'autorizar' | 'denegar' | 'revocar', conCambios = false) {
    try {
      const escritura = conCambios ? (cambiosSoporte[id] ?? []) : [];
      await api('POST', '/api/soporte/solicitudes/{id}/resolver', {
        params: { id },
        body: { decision, ...(escritura.length ? { escritura } : {}) },
      });
      solicitudes = api('GET', '/api/soporte/solicitudes');
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }

  const APARTADOS: { valor: Apartado; nombre: string; icono: NombreIcono }[] = [
    { valor: 'marcha', nombre: 'Puesta en marcha', icono: 'list-checks' },
    { valor: 'datos', nombre: 'Datos', icono: 'file-text' },
    { valor: 'configuracion', nombre: 'Módulos y ajustes', icono: 'toggle-right' },
    { valor: 'interfaz', nombre: 'Menú e inicio', icono: 'list' },
    { valor: 'derechos', nombre: 'Derecho de uso', icono: 'key-round' },
    { valor: 'administradores', nombre: 'Administradores', icono: 'shield-check' },
    { valor: 'permisos', nombre: 'Simular permisos', icono: 'user-search' },
    { valor: 'auditoria', nombre: 'Auditoría', icono: 'history' },
    { valor: 'retencion', nombre: 'Retención', icono: 'lock' },
    { valor: 'cierre', nombre: 'Cierre', icono: 'log-out' },
  ];
  /** El clic derecho de una organización (árbol y Kanban): abrirla por un apartado, añadir dentro, entrar en ella… */
  const menuOrg = (o: Org, hijos: boolean): EntradaMenu[] => [
    { titulo: o.nombre },
    { texto: 'Abrir', icono: 'arrow-right', hacer: () => abrir(o.id) },
    {
      texto: 'Abrir por',
      icono: 'list',
      opciones: APARTADOS.map((x) => ({
        texto: x.nombre,
        icono: x.icono,
        hacer: () => abrir(o.id).then(() => (pestana = x.valor)),
      })),
    },
    {
      texto: 'Abrir en una pestaña nueva',
      icono: 'external-link',
      hacer: () => window.open(enlaceOrg(o.id), '_blank', 'noopener'),
    },
    'raya',
    o.id !== sesion.yo?.organizacion?.id &&
      o.estado !== 'archivada' &&
      o.estado !== 'eliminada' && {
        texto: 'Trabajar en esta organización',
        icono: 'log-in',
        hacer: () => sesion.cambiarOrganizacion(o.id).catch((e: unknown) => avisos.error(mensajeDeError(e))),
      },
    { texto: 'Añadir una organización dentro', icono: 'plus', hacer: () => empezarAlta(o.id) },
    hijos && {
      texto: plegadas.includes(o.id) ? 'Desplegar' : 'Plegar',
      icono: plegadas.includes(o.id) ? 'chevron-down' : 'chevron-right',
      hacer: () => plegados.alternar(String(o.id)),
    },
    'raya',
    { texto: 'Copiar el código', icono: 'hash', hacer: () => copiar(o.codigo, 'Código copiado') },
  ];
  const auditada = $derived(sesion.yo?.organizacion?.id ?? ordenadas[0]?.id ?? null);
</script>

{#if alta.abierta}
  <PaginaFormulario
    icono="building-2"
    seccion="Organizaciones"
    titulo="Nueva organización"
    accion="Crear"
    ocupado={formAlta.ocupado}
    error={formAlta.error}
    onsubmit={crear}
    alCancelar={() => alta.cerrar()}
  >
    {#snippet cabeza()}
      <input
        class="nombre-ficha"
        required
        maxlength="120"
        placeholder="Nombre de la organización"
        aria-label="Nombre de la organización"
        bind:value={nueva.nombre}
      />
      <CampoCodigo existentes={orgs} bind:valor={nueva.codigo} />
    {/snippet}
    <label class="campo">
      <span><Icono nombre="list-tree" tamano={16} />Nivel</span>
      <SelectorMaestro lista="niveles_organizacion" required bind:valor={nueva.nivel} />
    </label>
    <label class="campo">
      <span><Icono nombre="map-pin" tamano={16} />Dentro de</span>
      <select bind:value={nueva.padre_id}>
        {#each ordenadas as o (o.id)}<option value={String(o.id)}>{o.ruta}</option>{/each}
      </select>
    </label>
    <p class="muted">
      Empieza «en alta»: solo entra quien la administra. Al crearla se abre su puesta en marcha, con lo que falta para
      empezar a usarla.
    </p>
  </PaginaFormulario>
{:else if verAuditoria}
  <CabeceraAdministracion actual="auditoria" />
  {#if auditada}
    <Auditoria id={auditada} />
  {:else if !cargando}
    <p class="muted">No hay ninguna organización cuya auditoría puedas ver.</p>
  {/if}
{:else if elegida}
  <CabeceraAdministracion actual="organizaciones" />
  {#if cargando}
    <p class="muted" role="status">Cargando…</p>
  {:else if !org}
    <p class="muted">Esa organización no existe o no la administras. <a href={resolve('/administracion')}>Volver</a></p>
  {:else}
    <nav class="migas" aria-label="Dónde estás">
      <a href={resolve('/administracion')} aria-label="Volver a las organizaciones">
        <Icono nombre="arrow-left" tamano={15} />
      </a>
      {#each arriba as a (a.id)}
        <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- la dirección sale de resolve() -->
        <a href={enlaceOrg(a.id)}>{a.nombre}</a>
        <Icono nombre="chevron-right" tamano={14} />
      {/each}
    </nav>
    <div class="doc-titulo">
      <h1>{org.nombre} <span class="codigo">{org.codigo}</span></h1>
    </div>

    <nav class="pestanas apartados" aria-label="Apartado">
      <!-- Recién dada de alta no se cierra: si fue un error, se elimina sin más. -->
      {#each APARTADOS.filter((x) => x.valor !== 'cierre' || org.estado !== 'alta') as a (a.valor)}
        <button type="button" aria-pressed={pestana === a.valor} onclick={() => (pestana = a.valor)}>
          <Icono nombre={a.icono} tamano={15} />{a.nombre}
        </button>
      {/each}
    </nav>

    <div class="documento">
      <div class="contenido">
        {#if pestana === 'marcha'}
          <PuestaEnMarcha id={org.id} recargas={org.version} alIr={(a) => (pestana = a)} alEmpezar={pasarA} />
        {:else if pestana === 'datos'}
          <form class="formulario" onsubmit={guardarDatos}>
            <label class="campo">
              <span><Icono nombre="tag" tamano={16} />Nombre</span><input
                placeholder="Obligatorio"
                required
                bind:value={datos.nombre}
              />
            </label>
            <label class="campo">
              <span><Icono nombre="list-tree" tamano={16} />Nivel</span>
              <SelectorMaestro lista="niveles_organizacion" required bind:valor={datos.nivel} />
            </label>
            <label class="campo">
              <span><Icono nombre="map-pin" tamano={16} />Dentro de</span>
              <select bind:value={datos.padre_id}>
                <option value="">Ninguna (arriba del todo)</option>
                {#each ordenadas.filter((o) => o.id !== org.id) as o (o.id)}<option value={String(o.id)}>
                    {o.ruta}
                  </option>{/each}
              </select>
            </label>
            <label class="campo">
              <span><Icono nombre="user" tamano={16} />Responsable</span>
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
            <label class="campo">
              <span><Icono nombre="file-text" tamano={16} />Notas</span><textarea
                placeholder="Añadir"
                rows="3"
                bind:value={datos.notas}></textarea>
            </label>
            {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
            <div class="fila"><button class="btn primario" disabled={form.ocupado}>Guardar</button></div>
          </form>
          {#if org.entorno === 'produccion'}
            <h2 class="doc-seccion"><Icono nombre="flask-conical" tamano={16} />Entorno de prueba</h2>
            <p class="muted">
              Crea una organización aparte con una copia de sus ubicaciones, máquinas, almacenes, existencias, planes y
              puntos de medida, para probar sin tocar los datos reales. No se copian personas ni órdenes. Los datos van
              siempre de la real a la de prueba, nunca al revés. Todos los entornos que no son de producción tienen las
              mismas barreras; el ámbito dice para qué es.
            </p>
            <label>
              Para qué es
              <select bind:value={ambitoNuevo}>
                {#each Object.entries(AMBITOS_ENTORNO).filter(([k]) => k !== 'produccion') as [k, v] (k)}
                  <option value={k}>{v}</option>
                {/each}
              </select>
            </label>
            <button class="btn" type="button" onclick={entornoPrueba}>
              <Icono nombre="plus" tamano={15} />Crear entorno de prueba con sus datos
            </button>
            {#if entornos.length}
              <TransferenciasPrueba id={org.id} {entornos} yo={sesion.yo?.nombre ?? ''} alCambiar={cargar} />
            {/if}
          {/if}
        {:else if pestana === 'configuracion'}
          <Configuracion id={org.id} />
        {:else if pestana === 'interfaz'}
          <PersonalizarInterfaz id={org.id} />
        {:else if pestana === 'derechos'}
          <DerechosUso id={org.id} />
        {:else if pestana === 'administradores'}
          <Administradores id={org.id} />
          <AccesoEmergencia id={org.id} />
        {:else if pestana === 'permisos'}
          <SimularPermisos id={org.id} />
        {:else if pestana === 'retencion'}
          <RetencionBloqueos id={org.id} />
        {:else if pestana === 'cierre'}
          <CierreOrganizacion id={org.id} recargas={org.version} alCambiar={cargar} />
        {:else}
          <Auditoria id={org.id} />
        {/if}
      </div>

      <aside class="lateral">
        <dl class="propiedades">
          <div>
            <dt>Estado</dt>
            <dd><span class="chapa {TONO_ESTADO_ORG[org.estado]}">{ESTADOS_ORG[org.estado].nombre}</span></dd>
          </div>
          <div>
            <dt>Desde</dt>
            <dd>{fecha(org.estado_desde)}</dd>
          </div>
          <div>
            <dt>Nivel</dt>
            <dd>{#await niveles then n}{nivelNombre(org.nivel, n)}{/await}</dd>
          </div>
          <div>
            <dt>Dentro de</dt>
            <dd>
              {#if padreDe(org)}
                <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- la dirección sale de resolve() -->
                <a href={enlaceOrg(org.padre_id!)}>{padreDe(org)?.nombre}</a>
              {:else}—{/if}
            </dd>
          </div>
          <div>
            <dt>Responsable</dt>
            <dd>
              {#await personas then lista}
                {@const r = lista.find((p) => p.id === org.responsable_id)}
                {#if r}<span class="persona" {...conFicha(r.id, r.nombre)}>
                    <Avatar nombre={r.nombre} />{r.nombre}
                  </span>{:else}<span class="muted"> Sin responsable </span>{/if}
              {/await}
            </dd>
          </div>
          <div>
            <dt>Personas</dt>
            <dd>{org.personas}</dd>
          </div>
          <div>
            <dt>Máquinas</dt>
            <dd>{org.activos}</dd>
          </div>
          {#if org.entorno === 'prueba'}
            <div>
              <dt>Copia de</dt>
              <dd>
                {#if org.origen_id}
                  <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- la dirección sale de resolve() -->
                  <a href={enlaceOrg(org.origen_id)}>{orgs.find((o) => o.id === org.origen_id)?.nombre ?? 'la real'}</a>
                {/if}
                {#if org.copiado}<span class="muted"> · {fecha(org.copiado)}</span>{/if}
              </dd>
            </div>
          {/if}
        </dl>

        {#if entornos.length}
          <h3 class="titulo-lateral">Entornos de prueba</h3>
          <ul class="entornos">
            {#each entornos as en (en.id)}
              <li>
                <Icono nombre="flask-conical" tamano={15} />
                <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- la dirección sale de resolve() -->
                <a href={enlaceOrg(en.id)}>{en.nombre}</a>
                {#if en.copiado}<span class="muted">copiado el {fecha(en.copiado)}</span>{/if}
              </li>
            {/each}
          </ul>
        {/if}

        {#if org.pasos.length}
          <h3 class="titulo-lateral">Cambiar de estado</h3>
          <p class="muted ayuda">{ESTADOS_ORG[org.estado].ayuda}</p>
          {#if org.pasos_con_motivo.length}
            <input
              class="motivo"
              placeholder="Motivo (queda en la auditoría)"
              aria-label="Motivo del cambio de estado"
              bind:value={motivo}
              maxlength="300"
            />
          {/if}
          <div class="pasos">
            {#each org.pasos as p (p)}
              <button
                class="btn"
                class:peligro={p === 'eliminada'}
                type="button"
                disabled={org.pasos_con_motivo.includes(p) && !motivo.trim()}
                title={org.pasos_con_motivo.includes(p) && !motivo.trim() ? 'Escribe antes el motivo' : undefined}
                onclick={() => pasarA(p)}
              >
                <Icono nombre={ICONO_PASO[p] ?? 'arrow-right'} tamano={15} />{VERBO_ESTADO[p]}
              </button>
            {/each}
          </div>
          <p class="muted ayuda">
            {#if org.pasos_con_motivo.length}Suspender, dar de baja, archivar, eliminar o reactivar piden un motivo y
              quedan en la auditoría.{/if}
            {#if (org.estado === 'alta' || org.estado === 'prueba') && !org.responsable_id}
              Lo que falta para empezar a usarla está en Puesta en marcha.
            {/if}
            {#if org.pasos.includes('eliminada')}Eliminar borra los datos personales de su gente y no se puede deshacer.{/if}
          </p>
        {/if}
      </aside>
    </div>
  {/if}
{:else}
  <CabeceraAdministracion actual="organizaciones">
    {#snippet herramientas()}
      <SelectorVista opciones={VISTAS} valor={vista.valor} cambiar={(v) => vista.poner(v)} />
      <input type="search" placeholder="Buscar organización" aria-label="Buscar organización" bind:value={buscar} />
      <Interruptor bind:marcado={verArchivadas} texto="Ver archivadas" borde />
      <button class="btn primario" type="button" onclick={() => empezarAlta()}>
        <Icono nombre="plus" tamano={15} />Nueva organización
      </button>
    {/snippet}
  </CabeceraAdministracion>

  {#if cargando}
    <p class="muted" role="status">Cargando…</p>
  {:else}
    <p class="resumen">
      <span><b>{resumen.total}</b> organizaciones</span>
      <span><b>{resumen.enUso}</b> activas o en prueba</span>
      {#if resumen.alta}<span><b>{resumen.alta}</b> en alta</span>{/if}
      {#if resumen.suspendidas}<span class="rojo"><b>{resumen.suspendidas}</b> suspendidas</span>{/if}
      <span><b>{resumen.personas}</b> personas en total</span>
    </p>

    <Cargando promesa={solicitudes}>
      {#snippet children(lista)}
        {@const pendientes = lista.filter((s) => s.puede_resolver && s.estado === 'solicitado')}
        {@const resto = lista.filter((s) => !(s.puede_resolver && s.estado === 'solicitado'))}
        {#if pendientes.length}
          <Grupo
            nombre="Accesos del soporte por autorizar"
            n={pendientes.length}
            plegado={plegados.plegado('soporte')}
            alternar={() => plegados.alternar('soporte')}
          >
            {#snippet cabeza()}<Icono nombre="life-buoy" tamano={16} /><span class="nombre-grupo">
                Accesos del soporte por autorizar
              </span>{/snippet}
            <div class="tabla-ancha pendientes">
              <table>
                <tbody>
                  {#each pendientes as s (s.id)}
                    <tr>
                      <td>
                        <b>{s.organizacion}</b>
                        <div class="muted pequeno">
                          Pedido el {fechaHora(s.solicitado)} por
                          <span {...conFicha(s.usuario_id, s.usuario)}>{s.usuario}</span>
                        </div>
                      </td>
                      <td>
                        «{s.motivo}»
                        {#if s.escritura_pedida.length}
                          <div class="pequeno">Pide poder cambiar (marca lo que autorizas):</div>
                          {#each s.escritura_pedida as p (p)}
                            <label class="casilla pequeno">
                              <input
                                type="checkbox"
                                checked={(cambiosSoporte[s.id] ?? []).includes(p)}
                                onchange={(e) =>
                                  (cambiosSoporte[s.id] = e.currentTarget.checked
                                    ? [...(cambiosSoporte[s.id] ?? []), p]
                                    : (cambiosSoporte[s.id] ?? []).filter((x) => x !== p))}
                              />
                              {PERMISOS[p]?.nombre ?? p}
                            </label>
                          {/each}
                        {/if}
                      </td>
                      <td class="num">{s.horas} horas</td>
                      <td class="acciones">
                        <button class="btn primario" type="button" onclick={() => resolver(s.id, 'autorizar')}>
                          <Icono nombre="check" tamano={15} />{s.escritura_pedida.length
                            ? 'Autorizar solo mirar'
                            : 'Autorizar'}
                        </button>
                        {#if s.escritura_pedida.length}
                          <button
                            class="btn"
                            type="button"
                            disabled={!(cambiosSoporte[s.id] ?? []).length}
                            onclick={() => resolver(s.id, 'autorizar', true)}
                          >
                            Autorizar con los cambios marcados
                          </button>
                        {/if}
                        <button class="btn" type="button" onclick={() => resolver(s.id, 'denegar')}>Denegar</button>
                      </td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
          </Grupo>
        {/if}
        {#if vista.valor === 'arbol'}
          <Grupo
            nombre="Organizaciones"
            n={filas.length}
            plegado={plegados.plegado('organizaciones')}
            alternar={() => plegados.alternar('organizaciones')}
          >
            {#snippet cabeza()}<Icono nombre="network" tamano={16} /><span class="nombre-grupo">
                Organizaciones
              </span>{/snippet}
            <div class="tabla-ancha">
              <table class="fija arbol">
                <colgroup>
                  <col /><col style:width="150px" /><col style:width="290px" /><col style:width="100px" /><col
                    style:width="100px"
                  />
                </colgroup>
                <thead>
                  <tr>
                    <th>Organización</th><th>Nivel</th><th>Estado</th><th class="num">Máquinas</th><th class="num">
                      Personas
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {#each filas as f (f.o.id)}
                    {@const o = f.o}
                    <tr
                      class:apagada={o.estado === 'archivada' || o.estado === 'eliminada'}
                      use:menuContextual={() => menuOrg(o, !!f.hijos)}
                    >
                      <td style:padding-left="{14 + f.nivel * 26}px">
                        <div class="nombre">
                          {#if f.hijos}
                            <button
                              class="flecha"
                              type="button"
                              aria-label={plegadas.includes(o.id) ? 'Desplegar' : 'Plegar'}
                              aria-expanded={!plegadas.includes(o.id)}
                              onclick={() => plegados.alternar(String(o.id))}
                            >
                              <Icono nombre={plegadas.includes(o.id) ? 'chevron-right' : 'chevron-down'} tamano={15} />
                            </button>
                          {:else}<span class="hueco"></span>{/if}
                          <Icono nombre={iconoNivel(o.nivel, o.entorno === 'prueba')} tamano={15} />
                          <button
                            type="button"
                            class="elegir"
                            class:negrita={f.nivel === 0}
                            onclick={() => abrir(o.id)}
                          >
                            {o.nombre}
                          </button>
                          <span class="codigo">{o.codigo}</span>
                          {#if o.id === sesion.yo?.organizacion?.id}<span class="chapa gris sin-punto">
                              En la que estás
                            </span>{/if}
                        </div>
                      </td>
                      <td>{#await niveles then n}{nivelNombre(o.nivel, n)}{/await}</td>
                      <td>
                        <span class="chapa {TONO_ESTADO_ORG[o.estado]}">{ESTADOS_ORG[o.estado].nombre}</span>
                        {#if (o.estado === 'alta' || o.estado === 'prueba') && !o.responsable_id}
                          <span class="muted pequeno">falta responsable</span>
                        {:else if o.estado === 'suspendida'}
                          <span class="muted pequeno">desde el {fecha(o.estado_desde)}</span>
                        {/if}
                      </td>
                      <td class="num">{o.activos || '—'}</td>
                      <td class="num">{o.personas || '—'}</td>
                    </tr>
                  {:else}
                    <tr><td colspan="5" class="muted">Ninguna organización con ese nombre.</td></tr>
                  {/each}
                </tbody>
              </table>
            </div>
          </Grupo>
        {:else}
          <Kanban {columnas} clave={(o) => o.id} menu={(o) => menuOrg(o, false)}>
            {#snippet tarjeta(o)}
              <button type="button" class="tarjeta-org" onclick={() => abrir(o.id)}>
                <span class="tit">
                  <Icono nombre={iconoNivel(o.nivel, o.entorno === 'prueba')} tamano={15} />{o.nombre}
                </span>
                <span class="muted pequeno">{o.ruta}</span>
                <span class="muted pequeno">{o.personas} personas · {o.activos} máquinas</span>
              </button>
            {/snippet}
          </Kanban>
        {/if}
        {#if resto.length}
          <Grupo
            nombre="Accesos del soporte"
            n={resto.length}
            plegado={!plegados.plegado('soporte-historial')}
            alternar={() => plegados.alternar('soporte-historial')}
          >
            {#snippet cabeza()}<Icono nombre="life-buoy" tamano={16} /><span class="nombre-grupo">
                Accesos del soporte
              </span>{/snippet}
            <p class="muted">
              El soporte técnico no ve ninguna organización hasta que alguien que la administra autoriza su acceso.
              Mientras dura, solo puede consultar, y cada consulta queda en la auditoría.
            </p>
            <div class="tabla-ancha">
              <table>
                <thead>
                  <tr><th>Pedida</th><th>Organización</th><th>Quién</th><th>Motivo</th><th>Estado</th><th></th></tr>
                </thead>
                <tbody>
                  {#each resto as s (s.id)}
                    <tr>
                      <td>{fechaHora(s.solicitado)}</td>
                      <td>{s.organizacion}</td>
                      <td><span {...conFicha(s.usuario_id, s.usuario)}>{s.usuario}</span></td>
                      <td>{s.motivo}</td>
                      <td>
                        <span
                          class="chapa"
                          class:bien={s.vigente}
                          class:gris={!s.vigente && s.estado !== 'solicitado'}
                          class:aviso={s.estado === 'solicitado'}
                        >
                          {ESTADOS_SOPORTE[s.estado]}
                        </span>
                        {#if s.vigente && s.hasta}<span class="muted pequeno">hasta {fechaHora(s.hasta)}</span>{/if}
                      </td>
                      <td class="acciones">
                        {#if s.vigente}
                          <button class="btn" type="button" onclick={() => resolver(s.id, 'revocar')}>Revocar</button>
                        {/if}
                      </td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
          </Grupo>
        {/if}
      {/snippet}
    </Cargando>
  {/if}
{/if}

<style>
  .codigo {
    font-size: 13px;
    font-weight: 450;
    letter-spacing: 0.04em;
    color: var(--muted);
    margin-left: 4px;
  }
  .doc-titulo h1 .codigo {
    font-size: 15px;
  }
  .apartados {
    margin: 14px 0 20px;
  }
  .resumen {
    display: flex;
    flex-wrap: wrap;
    gap: 22px;
    margin: 0 0 14px;
  }
  .resumen b {
    font-weight: 650;
  }
  .rojo {
    color: var(--danger);
  }
  .pequeno {
    font-size: 13px;
  }
  .nombre-grupo {
    font-weight: 650;
  }
  .pendientes table {
    background: var(--warn-soft);
  }
  .acciones {
    text-align: right;
    white-space: nowrap;
  }
  .acciones .btn + .btn {
    margin-left: 6px;
  }
  .fija {
    table-layout: fixed;
    width: 100%;
  }
  .nombre {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    white-space: nowrap;
  }
  .nombre > :global(svg),
  .nombre > .flecha,
  .nombre > .chapa {
    flex: none;
  }
  .elegir {
    font: inherit;
    border: 0;
    background: transparent;
    padding: 0;
    color: inherit;
    cursor: pointer;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .elegir:hover {
    color: var(--accent);
  }
  .negrita {
    font-weight: 600;
  }
  .flecha {
    border: 0;
    background: transparent;
    color: var(--muted);
    padding: 3px;
    border-radius: 5px;
    cursor: pointer;
    display: inline-flex;
  }
  .flecha:hover {
    color: var(--text);
    background: var(--panel-2);
  }
  .hueco {
    width: 21px;
    flex: none;
  }
  .arbol td {
    white-space: nowrap;
  }
  tr.apagada td {
    color: var(--muted);
  }
  .persona {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  .titulo-lateral {
    font-size: 12px;
    font-weight: 650;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
    margin: 22px 0 8px;
  }
  .entornos {
    list-style: none;
    padding: 0;
    margin: 0;
  }
  .entornos li {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 0;
  }
  .entornos .muted {
    margin-left: auto;
    font-size: 13px;
  }
  .motivo {
    width: 100%;
    margin: 0 0 8px;
  }
  .pasos {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .ayuda {
    font-size: 13px;
    margin: 8px 0;
  }
  .peligro {
    color: var(--danger);
  }
  .tarjeta-org {
    display: grid;
    gap: 4px;
    width: 100%;
    text-align: left;
    font: inherit;
    color: inherit;
    background: transparent;
    border: 0;
    padding: 0;
    cursor: pointer;
  }
  .tarjeta-org .tit {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-weight: 600;
  }
</style>
