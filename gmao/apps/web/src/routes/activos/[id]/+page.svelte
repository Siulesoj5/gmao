<script lang="ts">
  import ProveedoresDe from '#lib/features/proveedores/ProveedoresDe.svelte';
  import CoberturasDe from '#lib/features/coberturas/CoberturasDe.svelte';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import { CRITICIDADES, ESTADOS_ACTIVO, TITULARIDADES } from '#lib/features/activos/etiquetas.ts';
  import IconoMaquina from '#lib/features/activos/IconoMaquina.svelte';
  import { averiasPorMes, iconoClase, ultimoNivel } from '#lib/features/activos/vistas.ts';
  import BarrasHorizontales from '#lib/features/indicadores/BarrasHorizontales.svelte';
  import ColumnasMes from '#lib/features/indicadores/ColumnasMes.svelte';
  import Indicador from '#lib/features/indicadores/Indicador.svelte';
  import { comparar, periodos } from '#lib/features/inicio/resumen.ts';
  import RegistrarUso from '#lib/features/activos/RegistrarUso.svelte';
  import SeguridadMaquina from '#lib/features/activos/SeguridadMaquina.svelte';
  import HabilitacionesMaquina from '#lib/features/activos/HabilitacionesMaquina.svelte';
  import Adjuntos from '#lib/features/adjuntos/Adjuntos.svelte';
  import { ESTADOS, fechaCorta, tonoEstado, TIPOS } from '#lib/features/ordenes/etiquetas.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import ComponentesMaquina from '#lib/features/componentes/ComponentesMaquina.svelte';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import AltaActivo from '#lib/features/activos/AltaActivo.svelte';
  import CriticidadMaquina from '#lib/features/activos/CriticidadMaquina.svelte';
  import ContadoresMaquina from '#lib/features/activos/ContadoresMaquina.svelte';
  import HorasMaquina from '#lib/features/activos/HorasMaquina.svelte';
  import DocumentosMaquina from '#lib/features/documentos/DocumentosMaquina.svelte';
  import PuestoMaquina from '#lib/features/activos/PuestoMaquina.svelte';
  import EnlacesMaquina from '#lib/features/activos/EnlacesMaquina.svelte';
  import FichaCompleta from '#lib/features/activos/FichaCompleta.svelte';
  import CondicionesMaquina from '#lib/features/activos/CondicionesMaquina.svelte';
  import ProgramasMaquina from '#lib/features/activos/ProgramasMaquina.svelte';
  import SalidasMaquina from '#lib/features/activos/SalidasMaquina.svelte';
  import NumerosMaquina from '#lib/features/activos/NumerosMaquina.svelte';
  import PiezasMaquina from '#lib/features/activos/PiezasMaquina.svelte';
  import TecnicaMaquina from '#lib/features/activos/TecnicaMaquina.svelte';
  import VidaMaquina from '#lib/features/activos/VidaMaquina.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { euros, fecha, numero } from '#lib/ui/formato.ts';
  import { NIVELES } from '#lib/features/preventivo/etiquetas.ts';

  const sesion = leerSesion();
  const id = $derived(Number(page.params.id));
  let version = $state(0);
  const activo = $derived.by(() => {
    void version;
    return api('GET', '/api/activos/{id}', { params: { id } });
  });
  // El historial de la máquina, de la más reciente a la más antigua (el servidor ordena por prioridad).
  const ordenes = $derived(
    api('GET', '/api/ordenes', { query: { activo_id: id } }).then((l) =>
      l.toSorted((a, b) => b.creada.localeCompare(a.creada)),
    ),
  );
  let todas = $state(false);
  let editando = $state(false);
  const puntos = $derived(
    sesion.puede('preventivo.ver') && sesion.tieneModulo('preventivo')
      ? api('GET', '/api/puntos', { query: { activo_id: id } })
      : null,
  );
  // Indicadores de esta máquina: el último año frente al anterior, y qué le falla más en los últimos tres años.
  const anio = periodos(365);
  const indicadores = $derived(
    sesion.puede('indicadores.ver') && sesion.tieneModulo('indicadores')
      ? Promise.all([
          api('GET', '/api/indicadores/resumen', { query: { ...anio.actual, activo_id: id } }),
          api('GET', '/api/indicadores/resumen', { query: { ...anio.anterior, activo_id: id } }),
          api('GET', '/api/indicadores/pareto', {
            query: { ...periodos(3 * 365).actual, activo_id: id, dimension: 'elemento', medida: 'numero' },
          }),
        ])
      : null,
  );
  /** Pone los repuestos y los planes de su modelo que la máquina todavía no tiene. */
  async function traerDelModelo() {
    try {
      const n = await api('POST', '/api/activos/{id}/modelo', { params: { id } });
      avisos.ok(
        n.repuestos || n.planes
          ? `Repuestos añadidos: ${n.repuestos}. Planes añadidos: ${n.planes}.`
          : 'Ya tenía todo lo de su modelo',
      );
      version++;
    } catch (e) {
      avisos.error(e instanceof Error ? e.message : 'No se ha podido');
    }
  }
  /** La dirección que va en la etiqueta QR pegada a la máquina. */
  const enlaceQr = (codigo: string) => `${location.origin}${resolve('/m/[codigo]', { codigo })}`;
</script>

<p><a href={resolve('/activos')}>← Máquinas</a></p>
<Cargando promesa={activo}>
  {#snippet children(a)}
    {#if editando}
      <AltaActivo
        activo={a}
        alGuardar={() => {
          editando = false;
          version++;
        }}
        alCancelar={() => (editando = false)}
      />
    {:else}
      <div class="titulo {a.estado}">
        {#if a.foto_id}
          <img class="foto" src="/api/adjuntos/{a.foto_id}" alt="{a.codigo} {a.nombre}" />
        {:else}<span class="dibujo"><IconoMaquina icono={iconoClase(a.clase)} /></span>{/if}
        <div>
          <h1>{a.codigo} · {a.nombre}</h1>
          <span class="chapa" class:alerta={a.estado === 'parada'} class:bien={a.estado === 'servicio'}>
            {ESTADOS_ACTIVO[a.estado]}
          </span>
        </div>
      </div>
      <dl class="rejilla">
        <div>
          <dt>Clase</dt>
          <dd>{a.clase ?? 'Sin clase'}</dd>
        </div>
        <div>
          <dt>Criticidad</dt>
          <dd>{CRITICIDADES[a.criticidad]}</dd>
        </div>
        <div>
          <dt>Horas de uso</dt>
          <dd>{numero(a.horas_uso)} h</dd>
        </div>
        <div>
          <dt>Fabricante y modelo</dt>
          <dd>
            {[a.fabricante, a.modelo, a.anio].filter(Boolean).join(' · ') || '—'}
            {#if a.modelo_id}
              <a href={resolve('/modelos/[id]', { id: String(a.modelo_id) })}>Ver el modelo</a>
            {/if}
          </dd>
        </div>
        <div>
          <dt>Ubicación</dt>
          <dd>{a.ubicacion || '—'}</dd>
        </div>
        <PuestoMaquina activo={a.id} />
        {#if a.padre_id}
          <div>
            <dt>Forma parte de</dt>
            <dd><a href={resolve('/activos/[id]', { id: String(a.padre_id) })}>{a.padre_codigo}</a></dd>
          </div>
        {/if}
        {#if a.hijos.length}
          <div>
            <dt>Sus partes</dt>
            <dd>
              {#each a.hijos as h, i (h.id)}{i ? ', ' : ''}<a href={resolve('/activos/[id]', { id: String(h.id) })}>
                  {h.codigo}
                </a>{/each}
            </dd>
          </div>
        {/if}
        {#each [['Quién la mantiene', a.responsable], ['Quién responde de su uso', a.operativo]] as [n, v] (n)}
          {#if v}<div>
              <dt>{n}</dt>
              <dd>{v}</dd>
            </div>{/if}
        {/each}
        {#if a.centro_coste}
          <div>
            <dt>Centro de coste</dt>
            <dd>{a.centro_coste}</dd>
          </div>
        {/if}
        {#if a.numero_serie}
          <div>
            <dt>N.º de serie</dt>
            <dd>
              {a.numero_serie}
              {#if a.serie_motivo}<small class="muted">Otra tiene el mismo: {a.serie_motivo}</small>{/if}
            </dd>
          </div>
        {/if}
        {#if a.titularidad}
          <div>
            <dt>De quién es</dt>
            <dd>
              {TITULARIDADES[a.titularidad]}{a.titularidad_hasta ? `, hasta el ${fecha(a.titularidad_hasta)}` : ''}
              {#if a.titularidad_notas}<small class="muted">{a.titularidad_notas}</small>{/if}
            </dd>
          </div>
        {/if}
        {#if a.fecha_compra || a.vendedor || a.coste_compra !== null}
          <div>
            <dt>Compra</dt>
            <dd>
              {[a.fecha_compra && fecha(a.fecha_compra), a.vendedor, a.coste_compra !== null && euros(a.coste_compra)]
                .filter(Boolean)
                .join(' · ')}
            </dd>
          </div>
        {/if}
        <div>
          <dt>Puesta en servicio</dt>
          <dd>{fecha(a.fecha_puesta_servicio)}</dd>
        </div>
        {#if a.garantia_hasta}
          <div>
            <dt>Garantía hasta</dt>
            <dd>{fecha(a.garantia_hasta)}</dd>
          </div>
        {/if}
        <div>
          <dt>Servicio técnico</dt>
          <dd>{a.proveedor ?? '—'}</dd>
        </div>
        {#if a.ciclo_ideal_s !== null}
          <div>
            <dt>Ciclo ideal por pieza</dt>
            <dd>{numero(a.ciclo_ideal_s, 1)} s</dd>
          </div>
        {/if}
        {#if a.valor_reposicion !== null}
          <div>
            <dt>Valor de reposición</dt>
            <dd>{euros(a.valor_reposicion)}</dd>
          </div>
        {/if}
      </dl>
      {#if a.notas}<p class="muted">{a.notas}</p>{/if}
      <p class="fila">
        {#if sesion.puede('activos.editar')}
          <button class="btn" type="button" onclick={() => (editando = true)}>Cambiar la ficha</button>
          <a class="btn" href="{resolve('/activos')}?nueva=1&como={a.id}">Otra como esta</a>
          {#if a.modelo_id}
            <button class="btn" type="button" onclick={traerDelModelo}>Traer repuestos y planes del modelo</button>
          {/if}
        {/if}
        {#if sesion.puede('ordenes.ver_todas')}
          <a class="btn" href="{resolve('/averias')}?activo_id={a.id}">Historial de averías</a>
        {/if}
      </p>
      <FichaCompleta activo={a} puedeEditar={sesion.puede('activos.editar')} />
      <p class="muted qr">
        Etiqueta QR: <a href={resolve('/m/[codigo]', { codigo: a.codigo })}>{enlaceQr(a.codigo)}</a>
        · <a href={resolve('/activos/[id]/etiqueta', { id: String(a.id) })}>imprimir la etiqueta</a>
      </p>
    {/if}
  {/snippet}
</Cargando>

{#if !editando}
  {#if indicadores}
    <h2>Cómo va <span class="muted sub">· últimos 12 meses</span></h2>
    <Cargando promesa={indicadores}>
      {#snippet children([ahora, antes, elementos])}
        <div class="rejilla kpis">
          <Indicador
            nombre="Disponibilidad"
            valor={ahora.disponibilidad}
            unidad="%"
            ayuda="Funcionamiento / (funcionamiento + parada)"
            medidor
            cambio={comparar(ahora.disponibilidad, antes.disponibilidad, true, 'puntos', 'que el año anterior')}
          />
          <Indicador
            nombre="Averías"
            valor={ahora.fallos}
            unidad=""
            ayuda="Correctivas terminadas"
            cambio={comparar(ahora.fallos, antes.fallos, false, '', 'que el año anterior')}
          />
          <Indicador
            nombre="MTBF"
            valor={ahora.mtbf}
            unidad="h"
            ayuda="Tiempo medio entre fallos"
            cambio={comparar(ahora.mtbf, antes.mtbf, true, 'h', 'que el año anterior')}
          />
          <Indicador
            nombre="MTTR"
            valor={ahora.mttr}
            unidad="h"
            ayuda="Tiempo medio de reparación"
            cambio={comparar(ahora.mttr, antes.mttr, false, 'h', 'que el año anterior')}
          />
        </div>
        <div class="graficas">
          {#await ordenes then lista}
            <ColumnasMes meses={averiasPorMes(lista)} titulo="Averías de cada mes" />
          {/await}
          <BarrasHorizontales
            barras={elementos.barras.slice(0, 6)}
            unidad={['avería', 'averías']}
            titulo="Qué falla más (3 años)"
            nombre={ultimoNivel}
            apilada
          />
        </div>
        {#await activo then a}
          {#if a.clase_id}
            <p>
              <a href="{resolve('/indicadores/iguales')}?grupo=clase-{a.clase_id}">Compararla con las de su clase</a>
            </p>
          {/if}
        {/await}
      {/snippet}
    </Cargando>
  {/if}

  <Cargando promesa={activo}>
    {#snippet children(a)}
      <SalidasMaquina activo={a.id} baja={a.estado === 'baja'} puedeEditar={sesion.puede('activos.editar')} />
      <TecnicaMaquina activo={a} puedeEditar={sesion.puede('activos.editar')} alGuardar={() => version++} />
      <CondicionesMaquina activo={a.id} puedeEditar={sesion.puede('activos.editar')} />
      <ProgramasMaquina activo={a.id} puedeEditar={sesion.puede('activos.editar')} />
      <CriticidadMaquina activo={a} puedeEditar={sesion.puede('activos.editar')} alGuardar={() => version++} />
      <SeguridadMaquina activo={a} puedeEditar={sesion.puede('activos.editar')} alGuardar={() => version++} />
      <HabilitacionesMaquina activo={a} puedeEditar={sesion.puede('activos.editar')} alGuardar={() => version++} />
      {#if sesion.puede('uso.registrar')}
        <div class="uso">
          <RegistrarUso
            activoId={a.id}
            horasActuales={a.horas_uso}
            desfase={a.contador_desfase}
            alRegistrar={() => version++}
          />
        </div>
      {/if}
      <HorasMaquina activo={a} puedeEditar={sesion.puede('activos.editar')} alGuardar={() => version++} />
      <ContadoresMaquina activo={a.id} puedeEditar={sesion.puede('activos.editar')} />
      {#if sesion.puede('almacen.ver') && sesion.tieneModulo('almacen')}
        <PiezasMaquina activo={a} puedeEditar={sesion.puede('activos.editar')} alGuardar={() => version++} />
      {/if}
      <EnlacesMaquina activo={a} puedeEditar={sesion.puede('activos.editar')} />
      <NumerosMaquina activo={a.id} puedeEditar={sesion.puede('activos.editar')} />
      <ComponentesMaquina activo={a} />
      <CoberturasDe activo={a.id} />
      <ProveedoresDe activo={a.id} />
      {#if sesion.puede('documentos.ver')}
        <DocumentosMaquina activoId={a.id} puedeEditar={sesion.puede('documentos.editar')} />
      {/if}
    {/snippet}
  </Cargando>

  {#if puntos}
    <p><a href="{resolve('/diagnosticos')}?activo_id={id}">Informes de vibraciones, termografías y aceites</a></p>
    <Cargando promesa={puntos}>
      {#snippet children(lista)}
        {#if lista.length}
          <h2>Puntos de medida <span class="muted sub">· mantenimiento basado en la condición</span></h2>
          <table>
            <thead><tr><th>Punto</th><th>Última medida</th><th>Estado</th><th>Alarma prevista</th></tr></thead>
            <tbody>
              {#each lista as p (p.id)}
                <tr>
                  <td><a href={resolve('/preventivo/puntos/[id]', { id: String(p.id) })}>{p.nombre}</a></td>
                  <td>
                    {p.ultimo_valor === null ? '—' : `${numero(p.ultimo_valor)} ${p.unidad} · ${fecha(p.ultima_fecha)}`}
                  </td>
                  <td><span class="chapa {NIVELES[p.nivel].tono}">{NIVELES[p.nivel].nombre}</span></td>
                  <td>{fecha(p.fecha_alarma_prevista)}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        {/if}
      {/snippet}
    </Cargando>
  {/if}

  <Cargando promesa={activo}>
    {#snippet children(a)}
      <Adjuntos
        entidad="activo"
        {id}
        yo={sesion.yo!.id}
        puedeSubir={sesion.puede('activos.editar')}
        puedeBorrarTodo={sesion.puede('activos.editar')}
        principal={a.foto_id}
        alElegirPrincipal={async (foto) => {
          await api('PUT', '/api/activos/{id}/foto', { params: { id }, body: { adjunto_id: foto } });
          version++;
        }}
      />
    {/snippet}
  </Cargando>

  <Cargando promesa={activo}>
    {#snippet children(a)}
      <VidaMaquina activo={a} puedeEditar={sesion.puede('activos.editar')} alGuardar={() => version++} />
    {/snippet}
  </Cargando>

  <h2>Órdenes de esta máquina</h2>
  <Cargando promesa={ordenes}>
    {#snippet children(lista)}
      {#if lista.length === 0}
        <p class="muted">Ninguna.</p>
      {:else}
        <table>
          <thead><tr><th>N.º</th><th>Qué pasa</th><th>Tipo</th><th>Estado</th><th>Creada</th></tr></thead>
          <tbody>
            {#each todas ? lista : lista.slice(0, 15) as o (o.id)}
              <tr>
                <td><a href={resolve('/ordenes/[id]', { id: String(o.id) })}>{o.id}</a></td>
                <td>{o.titulo}</td>
                <td>{TIPOS[o.tipo]}</td>
                <td><span class="chapa {tonoEstado(o.estado)}">{ESTADOS[o.estado]}</span></td>
                <td>{fechaCorta(o.creada)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
        {#if lista.length > 15 && !todas}
          <p><button class="btn" type="button" onclick={() => (todas = true)}>Ver las {lista.length}</button></p>
        {/if}
      {/if}
    {/snippet}
  </Cargando>
{/if}

<style>
  .titulo {
    display: flex;
    gap: 16px;
    align-items: center;
    margin-bottom: 20px;
  }
  .titulo h1 {
    margin: 0 0 4px;
  }
  .foto {
    width: 120px;
    height: 90px;
    border-radius: 8px;
    object-fit: cover;
  }
  .dibujo {
    color: var(--link);
  }
  .parada .dibujo {
    color: var(--danger);
  }
  .baja .dibujo {
    color: var(--muted);
  }
  dl {
    margin: 0;
  }
  dt {
    font-size: 13px;
    color: var(--muted);
  }
  dd {
    margin: 2px 0 0;
  }
  .sub {
    font-weight: 400;
    font-size: 15px;
  }
  .kpis {
    margin-bottom: 32px;
  }
  .graficas {
    display: grid;
    gap: 32px 48px;
    grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
  }
  @media (max-width: 900px) {
    .graficas {
      grid-template-columns: 1fr;
    }
  }
  .uso {
    margin-top: 36px;
    max-width: 560px;
  }
  .qr {
    margin: 12px 0 16px;
    overflow-wrap: anywhere;
  }
</style>
