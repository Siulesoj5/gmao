<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { diaCorto, hoyTexto } from '#lib/features/ordenes/lista.ts';
  import FormPlan from '#lib/features/preventivo/FormPlan.svelte';
  import ContadorPlan from '#lib/features/preventivo/ContadorPlan.svelte';
  import Cubre from '#lib/features/preventivo/Cubre.svelte';
  import Versiones from '#lib/features/preventivo/Versiones.svelte';
  import {
    aTiempo,
    cuerpoDe,
    frecuenciaTexto,
    EMISIONES,
    ORIGENES,
    relativo,
  } from '#lib/features/preventivo/planes.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros, fecha, fechaHora, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Un plan: cuándo toca y por qué, si se está cumpliendo y todo lo que se le ha cambiado. */
  type Plan = Respuesta<'/api/planes/{id}'>;
  type Accion = 'aplazar' | 'saltar' | 'parar';
  const sesion = leerSesion();
  const gestiona = sesion.puede('preventivo.gestionar');
  const params = $derived({ id: Number(page.params.id) });
  const pedida = page.url.searchParams.get('hacer') as Accion | null;
  let plan = $state.raw<Plan | null>(null);
  let editando = $state(false);
  let haciendo = $state<Accion | null>(
    gestiona && ['aplazar', 'saltar', 'parar'].includes(pedida ?? '') ? pedida : null,
  );
  let hasta = $state('');
  let motivo = $state('');
  const form = new EstadoForm();
  const hoy = hoyTexto();
  const leer = async () => {
    plan = await api('GET', '/api/planes/{id}', { params });
  };
  const carga = $derived((void params, leer()));

  const TEXTOS = {
    aplazar: { titulo: 'Aplazarlo', por: 'Por qué se aplaza', boton: 'Aplazar' },
    saltar: { titulo: 'Saltar esta vez', por: 'Por qué no se hace', boton: 'Saltar esta vez' },
    parar: { titulo: 'Parar el plan', por: 'Por qué se para', boton: 'Parar' },
  } as const;
  const QUE = {
    ...{ creado: 'Creado', cambiado: 'Cambiado', parado: 'Parado', en_uso: 'Puesto en uso' },
    ...{ aplazado: 'Aplazado', saltado: 'Saltado' },
  } as const;

  function abrir(que: Accion) {
    [haciendo, hasta, motivo, form.error] = [que, '', '', ''];
  }
  const poner = (p: Plan, activo: boolean) =>
    api('PUT', '/api/planes/{id}', { params, body: { ...cuerpoDe(p), activo, motivo: motivo.trim() } });
  function hacer(e: SubmitEvent, p: Plan) {
    e.preventDefault();
    void form.run(async () => {
      if (haciendo === 'aplazar')
        await api('POST', '/api/planes/{id}/aplazar', { params, body: { fecha: hasta, motivo: motivo.trim() } });
      else if (haciendo === 'saltar')
        await api('POST', '/api/planes/{id}/saltar', { params, body: { motivo: motivo.trim() } });
      else await poner(p, false);
      avisos.ok('Hecho');
      haciendo = null;
      await leer();
    });
  }
  const enUso = (p: Plan) =>
    form.run(async () => {
      motivo = '';
      const r = await poner(p, true);
      avisos.ok(r.por_aprobar ? 'Falta que lo apruebe otra persona' : 'Plan en uso');
      await leer();
    });
  const ordenAhora = () =>
    form.run(async () => {
      const { id } = await api('POST', '/api/planes/{id}/orden', { params });
      await goto(resolve('/ordenes/[id]', { id: String(id) }));
    });
  const guardarPlantilla = () =>
    form.run(async () => {
      await api('POST', '/api/planes/{id}/plantilla', { params });
      avisos.ok('Guardado en el modelo');
      await leer();
    });
  const ESTADOS: Record<string, string> = { cancelada: 'Cancelada', cerrada: 'Hecha', terminada: 'Hecha' };
</script>

{#if editando && plan}
  <FormPlan
    {plan}
    alGuardar={() => {
      editando = false;
      void leer();
    }}
    alCancelar={() => (editando = false)}
  />
{:else}
  <p><a href={resolve('/preventivo')}>← Planes de mantenimiento</a></p>
  <Cargando promesa={carga}>
    {#if plan}
      {@const p = plan}
      {@const t = aTiempo(p.ordenes)}
      <h1>{p.titulo}</h1>
      <p>
        {#if p.version === 0}<span class="chapa aviso">Sin aprobar</span>
        {:else if !p.activo}<span class="chapa gris">Parado</span>
        {:else if p.vencido}<span class="chapa alerta">Toca ya</span>
        {:else}<span class="chapa bien">Al día</span>{/if}
        {#if p.por_revisar}
          <a class="chapa alerta" href={resolve('/activos/puestos/[id]', { id: String(p.posicion_id) })}>
            La máquina es otra: falta revisarlo
          </a>
        {/if}
        {#if p.aplazado_a}<span class="chapa aviso">Aplazado</span>{/if}
        <a href={resolve('/activos/[id]', { id: String(p.activo_id) })}>{p.activo_codigo}</a> · {p.activo_nombre}
        {#if p.orden_abierta}
          · <a href={resolve('/ordenes/[id]', { id: String(p.orden_abierta) })}>Orden {p.orden_abierta} abierta</a>
        {/if}
      </p>
      <dl class="rejilla datos">
        <div>
          <dt>Cada cuánto</dt>
          <dd>{frecuenciaTexto(p)}</dd>
        </div>
        <div>
          <dt>Próxima vez</dt>
          <dd>
            {#if p.proxima_fecha}{diaCorto(p.proxima_fecha)} ({relativo(p.proxima_fecha, hoy)}){/if}
            {#if p.proximas_horas !== null}
              {p.proxima_fecha ? 'o' : ''} a las {numero(p.proximas_horas)} h{p.estimada && !p.vencido
                ? `, hacia el ${diaCorto(p.estimada)}`
                : ''}
              <div class="muted">La máquina lleva {numero(p.horas_uso)} h</div>
            {/if}
          </dd>
        </div>
        <div>
          <dt>Última vez</dt>
          <dd>{p.frecuencia_tipo === 'horas' ? `a las ${numero(p.ultimas_horas)} h` : fecha(p.ultima_fecha)}</dd>
        </div>
        <div>
          <dt>Hecho a tiempo</dt>
          <dd>{t.total ? `${t.bien} de ${t.total}` : 'Aún no se sabe'}</dd>
        </div>
        {#if p.frecuencia_tipo !== 'horas'}
          <div>
            <dt>La siguiente cuenta</dt>
            <dd>{p.fija ? 'desde el día que tocaba' : 'desde que se hace'}</dd>
          </div>
        {/if}
        {#if p.antelacion_dias || p.margen_dias}
          <div>
            <dt>Antelación y margen</dt>
            <dd>{p.antelacion_dias} días antes y {p.margen_dias} después</dd>
          </div>
        {/if}
        {#if p.gama}
          <div>
            <dt>Gama</dt>
            <dd><a href={resolve('/procedimientos/[id]', { id: String(p.gama_id) })}>{p.gama}</a></dd>
          </div>
        {/if}
        {#if p.proveedor}
          <div>
            <dt>Lo hace</dt>
            <dd>{p.proveedor}{p.coste_servicio === null ? '' : `, por ${euros(p.coste_servicio)}`}</dd>
          </div>
        {/if}
        {#if p.modelo_id && p.plantilla_id}
          <div>
            <dt>Sale de la plantilla de</dt>
            <dd><a href={resolve('/modelos/[id]', { id: String(p.modelo_id) })}>{p.modelo}</a></dd>
          </div>
        {/if}
        {#if p.posicion_id}
          <div>
            <dt>Se queda en el puesto</dt>
            <dd><a href={resolve('/activos/puestos/[id]', { id: String(p.posicion_id) })}>{p.posicion}</a></dd>
          </div>
        {/if}
        {#if p.emision}
          <div>
            <dt>Su orden</dt>
            <dd>{EMISIONES[p.emision]}</dd>
          </div>
        {/if}
        {#if p.origen}
          <div>
            <dt>De dónde sale</dt>
            <dd>{ORIGENES[p.origen]}</dd>
          </div>
        {/if}
        {#if p.evita}
          <div>
            <dt>Qué evita</dt>
            <dd>{p.evita}</dd>
          </div>
        {/if}
      </dl>
      {#if p.instrucciones}<p class="instrucciones">{p.instrucciones}</p>{/if}

      {#if haciendo}
        {@const x = TEXTOS[haciendo]}
        <form class="hacer" onsubmit={(e) => hacer(e, p)}>
          <h2>{x.titulo}</h2>
          {#if haciendo === 'aplazar'}
            <label>Hasta cuándo<CampoFecha required bind:value={hasta} /></label>
          {:else if haciendo === 'saltar'}
            <p class="muted">Se da por pasada sin hacerla, y vuelve a tocar un periodo después.</p>
          {:else}
            <p class="muted">No se crearán más órdenes hasta que se ponga en uso otra vez.</p>
          {/if}
          <label>{x.por}<input required maxlength="300" bind:value={motivo} /></label>
          {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado}>{x.boton}</button>
            <button class="btn sutil" type="button" onclick={() => (haciendo = null)}>Cancelar</button>
          </div>
        </form>
      {:else if gestiona}
        {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
        <p class="fila">
          <button class="btn" type="button" onclick={() => (editando = true)}>Cambiar</button>
          {#if p.activo}
            {#if !p.orden_abierta}
              <button class="btn" type="button" disabled={form.ocupado} onclick={ordenAhora}>
                Crear la orden ahora
              </button>
              {#if !p.tipo_inspeccion}
                <button class="btn" type="button" onclick={() => abrir('aplazar')}>Aplazar</button>
              {/if}
              <button class="btn" type="button" onclick={() => abrir('saltar')}>Saltar esta vez</button>
            {/if}
            <button class="btn sutil" type="button" onclick={() => abrir('parar')}>Parar</button>
          {:else if !p.por_aprobar}
            <button class="btn primario" type="button" disabled={form.ocupado} onclick={() => enUso(p)}>
              Poner en uso
            </button>
          {/if}
          {#if p.modelo_id && !p.plantilla_id && sesion.puede('activos.editar')}
            <button class="btn sutil" type="button" disabled={form.ocupado} onclick={guardarPlantilla}>
              Guardar como plantilla de {p.modelo}
            </button>
          {/if}
        </p>
      {/if}

      <ContadorPlan plan={p.id} activo={p.activo_id} {gestiona} alCambiar={() => void leer()} />

      <Versiones plan={p} {gestiona} alCambiar={() => void leer()} />

      <Cubre plan={p} {gestiona} alCambiar={() => void leer()} />

      <h2>Veces que se ha hecho</h2>
      {#if p.ordenes.length}
        <div class="tabla-ancha">
          <table>
            <thead><tr><th>Orden</th><th>Tocaba</th><th>Se hizo</th><th>Resultado</th></tr></thead>
            <tbody>
              {#each p.ordenes as o (o.id)}
                {@const tarde = Boolean(o.limite && (o.hecha ?? hoy) > o.limite)}
                <tr>
                  <td>
                    <a href={resolve('/ordenes/[id]', { id: String(o.id) })}>Orden {o.id}</a>
                    {#if o.version && o.version !== p.version}
                      <span class="muted">con la versión {o.version}</span>
                    {/if}
                  </td>
                  <td>{fecha(o.toca)}</td>
                  <td>{o.estado === 'cancelada' ? '' : fecha(o.hecha)}</td>
                  <td>
                    {#if o.estado === 'cancelada'}<span class="chapa gris">Cancelada</span>
                    {:else}
                      <span class="chapa {tarde ? 'alerta' : ESTADOS[o.estado] ? 'bien' : 'aviso'}">
                        {ESTADOS[o.estado] ?? 'Sin terminar'}{tarde ? ', tarde' : ''}
                      </span>
                    {/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}<p class="muted">Todavía ninguna.</p>{/if}

      {#if p.cambios.length}
        <h2>Cambios</h2>
        <ul class="cambios">
          {#each p.cambios as c, i (i)}
            <li>
              <strong>{QUE[c.que]}</strong>
              {c.usuario ? `por ${c.usuario}` : ''} · {fechaHora(c.creado)}
              {#if c.detalle || c.motivo}
                <div class="muted">{c.detalle}{c.detalle && c.motivo ? '. ' : ''}{c.motivo ? `«${c.motivo}»` : ''}</div>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
    {/if}
  </Cargando>
{/if}

<style>
  .instrucciones {
    max-width: 75ch;
    white-space: pre-line;
  }
  .hacer {
    display: grid;
    gap: 12px;
    max-width: 520px;
    margin: 20px 0;
  }
  .hacer h2,
  .hacer p {
    margin: 0;
  }
  .hacer label {
    display: grid;
    gap: 4px;
  }
  .cambios {
    list-style: none;
    padding: 0;
  }
  .cambios li {
    padding: 8px 0;
    border-bottom: 1px solid var(--border);
  }
</style>
