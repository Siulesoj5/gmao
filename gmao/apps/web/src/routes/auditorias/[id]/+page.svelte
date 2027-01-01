<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import Adjuntos from '#lib/features/adjuntos/Adjuntos.svelte';
  import { ESTADOS_AUDITORIA, type FichaAuditoria, PASOS, RIESGOS, TIPOS } from '#lib/features/calidad/auditorias.ts';
  import FormAuditoria from '#lib/features/calidad/FormAuditoria.svelte';
  import PuntoAuditoria from '#lib/features/calidad/PuntoAuditoria.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Una auditoría: cómo se preparó, qué se vio, qué sale de ello y qué falta para cerrarla. */
  type Paso = 'en_curso' | 'informe' | 'seguimiento' | 'cerrada' | 'cancelada';
  const sesion = leerSesion();
  const params = $derived({ id: Number(page.params.id) });
  let ficha = $state.raw<FichaAuditoria | null>(null);
  let editando = $state(false);
  let pasando = $state<Paso | null>(null);
  let texto = $state('');
  let extra = $state<string | null>(null);
  let requisito = $state('');
  const form = new EstadoForm();
  const leer = async () => {
    ficha = await api('GET', '/api/auditorias-calidad/{id}', { params });
  };
  const carga = $derived((void params, leer()));
  const pasar = (estado: Paso) =>
    form.run(async () => {
      await api('POST', '/api/auditorias-calidad/{id}/estado', { params, body: { estado, texto: texto.trim() } });
      avisos.ok('Hecho');
      [pasando, texto] = [null, ''];
      await leer();
    });
  const abrir = (paso: Paso, con = '') => {
    [pasando, texto] = [paso, con];
  };
  const anadir = (e: SubmitEvent) => {
    e.preventDefault();
    void form.run(async () => {
      const body = { pregunta: extra!.trim(), requisito: requisito.trim() };
      await api('POST', '/api/auditorias-calidad/{id}/puntos', { params, body });
      [extra, requisito] = [null, ''];
      await leer();
    });
  };
  const PREGUNTA: Record<Paso, string> = {
    en_curso: 'Qué hay que revisar en el informe',
    informe: 'Conclusiones: cómo está lo que se ha mirado',
    seguimiento: 'Comentario, si hace falta',
    cerrada: 'Comentario, si hace falta',
    cancelada: 'Por qué no se hace',
  };
</script>

<p><a href={resolve('/auditorias')}>← Auditorías</a></p>
<Cargando promesa={carga}>
  {#if ficha && editando}
    <FormAuditoria
      inicial={ficha}
      alGuardar={() => {
        editando = false;
        void leer();
      }}
      alCancelar={() => (editando = false)}
    />
  {:else if ficha}
    {@const x = ficha}
    <h1>{x.titulo}</h1>
    <p>
      <span class="chapa {ESTADOS_AUDITORIA[x.estado].tono}">{ESTADOS_AUDITORIA[x.estado].nombre}</span>
      N.º {x.referencia} · {fecha(x.fecha)}{x.hasta ? ` a ${fecha(x.hasta)}` : ''}{x.repite_meses
        ? ` · cada ${x.repite_meses} meses`
        : ''}
      {#if x.anterior_id}· <a href={resolve('/auditorias/[id]', { id: String(x.anterior_id) })}>ver la anterior</a>{/if}
    </p>

    {#if x.estado !== 'cerrada' && x.estado !== 'cancelada'}
      <section class="falta">
        {#if x.estado === 'planificada'}
          {#if x.conflictos.length}
            <strong>Antes de empezar, ojo:</strong>
            <ul>
              {#each x.conflictos as f (f)}<li>{f}</li>{/each}
            </ul>
            <p>Lo mejor es que la haga otra persona. Si no se puede, al empezar se pide que digas por qué.</p>
          {:else}<strong>Está preparada para empezar.</strong>{/if}
        {:else if x.falta.length}
          <strong>{x.estado === 'en_curso' ? 'Para mandar el informe falta:' : 'Para cerrarla falta:'}</strong>
          <ul>
            {#each x.falta as f (f)}<li>{f}</li>{/each}
          </ul>
        {:else if x.estado === 'informe'}
          <strong>El informe espera el visto bueno de alguien que planifique y no haya auditado.</strong>
        {:else}<strong>
            {x.estado === 'en_curso' ? 'Ya se puede mandar el informe.' : 'Ya se puede cerrar.'}
          </strong>{/if}

        {#if pasando}
          {@const paso = pasando}
          <form
            onsubmit={(e) => {
              e.preventDefault();
              void pasar(paso);
            }}
          >
            <label>
              {x.estado === 'planificada' && paso === 'en_curso' ? 'Por qué la hacen estas personas' : PREGUNTA[paso]}
              <textarea
                required={paso !== 'seguimiento' && paso !== 'cerrada'}
                maxlength={paso === 'informe' ? 4000 : 1000}
                bind:value={texto}></textarea>
            </label>
            <div class="fila">
              <button class="btn primario" disabled={form.ocupado}>Guardar</button>
              <button class="btn sutil" type="button" onclick={() => (pasando = null)}>Volver</button>
            </div>
          </form>
        {:else}
          <div class="fila">
            {#if x.puede_auditar && x.estado === 'planificada'}
              <button
                class="btn primario"
                type="button"
                disabled={form.ocupado}
                onclick={() => (x.conflictos.length ? abrir('en_curso') : void pasar('en_curso'))}
              >
                Empezar
              </button>
            {/if}
            {#if x.puede_planificar && x.estado === 'planificada'}
              <button class="btn" type="button" onclick={() => (editando = true)}>Cambiar</button>
            {/if}
            {#if x.puede_auditar && x.estado === 'en_curso' && !x.falta.length}
              <button class="btn primario" type="button" onclick={() => abrir('informe', x.conclusiones)}>
                Mandar el informe
              </button>
            {/if}
            {#if x.puede_aprobar && x.estado === 'informe'}
              <button class="btn primario" type="button" onclick={() => abrir('seguimiento')}>Aprobar</button>
            {/if}
            {#if x.puede_planificar && x.estado === 'informe'}
              <button class="btn" type="button" onclick={() => abrir('en_curso')}>Devolver</button>
            {/if}
            {#if x.puede_planificar && x.estado === 'seguimiento' && !x.falta.length}
              <button class="btn primario" type="button" onclick={() => abrir('cerrada')}>Cerrar</button>
            {/if}
            {#if x.puede_planificar && (x.estado === 'planificada' || x.estado === 'en_curso')}
              <button class="btn sutil" type="button" onclick={() => abrir('cancelada')}>No se va a hacer</button>
            {/if}
          </div>
        {/if}
        {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      </section>
    {/if}

    {#if x.conclusiones}
      <h2>Conclusiones</h2>
      <p class="texto">{x.conclusiones}</p>
      {#if x.aprobada}<p class="muted">Informe aprobado por {x.aprobada_por} el {fechaHora(x.aprobada)}.</p>{/if}
    {/if}

    <h2>Cómo se hace</h2>
    <dl>
      {@render dato('Qué se revisa', x.alcance)}
      {@render dato('Con qué se compara', x.criterios)}
      {@render dato('Para qué', x.objetivo)}
      {@render dato(
        'Quién la hace',
        `${TIPOS[x.tipo]}${x.proveedor || x.entidad ? `: ${x.proveedor ?? x.entidad}` : ''}`,
      )}
      {#if x.tipo !== 'interna'}{@render dato('Su informe', x.informe_externo)}{/if}
      {@render dato(x.tipo === 'externa' ? 'Quién la atiende' : 'Quién la dirige', x.auditor)}
      {#if x.equipo.length}{@render dato('Quién ayuda', x.equipo.map((e) => e.nombre).join(', '))}{/if}
      {@render dato('Quién lleva lo que se revisa', x.responsable)}
      {#if x.habilitacion_nombre}{@render dato('Formación que hace falta', x.habilitacion_nombre)}{/if}
      {#if x.conflicto_motivo}{@render dato('Por qué la hacen estas personas', x.conflicto_motivo)}{/if}
      {@render dato('Riesgo', RIESGOS[x.riesgo])}
      {@render dato('Agenda', x.agenda)}
      {#if x.lista}
        {@render dato('Lista de preguntas', `${x.lista}${x.lista_version ? `, versión ${x.lista_version}` : ''}`)}
      {/if}
    </dl>

    {#if x.estado !== 'planificada'}
      <h2>Qué se ha mirado</h2>
      <ul class="puntos">
        {#each x.puntos as p (p.id)}<PuntoAuditoria ficha={x} punto={p} alCambiar={leer} />{/each}
      </ul>
      {#if !x.puntos.length}<p class="muted">Todavía nada.</p>{/if}
      {#if x.puede_auditar && x.estado === 'en_curso'}
        {#if extra === null}
          <button class="btn" type="button" onclick={() => (extra = '')}>Apuntar algo más</button>
        {:else}
          <form onsubmit={anadir}>
            <label>Qué se ha mirado <input required maxlength="500" bind:value={extra} /></label>
            <label>Qué se pide <input maxlength="300" bind:value={requisito} /></label>
            <div class="fila">
              <button class="btn primario" disabled={form.ocupado}>Añadir</button>
              <button class="btn sutil" type="button" onclick={() => (extra = null)}>Cancelar</button>
            </div>
          </form>
        {/if}
      {/if}
    {/if}

    <Adjuntos
      entidad="auditoria"
      id={x.id}
      yo={sesion.yo!.id}
      puedeSubir={x.puede_auditar && x.estado !== 'cerrada' && x.estado !== 'cancelada'}
      puedeFirmar={sesion.puede('ordenes.planificar')}
      puedeBorrarTodo={x.puede_auditar && x.estado !== 'cerrada' && x.estado !== 'cancelada'}
    />

    <h2>Pasos</h2>
    <ul>
      {#each x.cambios as z, i (i)}
        <li>
          <strong>{PASOS[z.que]}</strong>
          {z.usuario ? `por ${z.usuario}` : ''} · {fechaHora(z.creado)}
          {#if z.detalle}<div class="muted">{z.detalle}</div>{/if}
        </li>
      {/each}
    </ul>
  {/if}
</Cargando>

{#snippet dato(nombre: string, valor: string | null)}
  <dt>{nombre}</dt>
  <dd class:muted={!valor}>{valor || 'Sin apuntar'}</dd>
{/snippet}

<style>
  .falta {
    padding: 14px 16px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--hoja);
  }
  .falta ul {
    margin: 8px 0 12px;
  }
  ul {
    padding-left: 20px;
  }
  .puntos {
    list-style: none;
    padding: 0;
  }
  .texto,
  dd {
    white-space: pre-line;
  }
  dl {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
    max-width: 760px;
    gap: 8px 16px;
    margin: 0;
  }
  dt {
    color: var(--muted);
  }
  dd {
    margin: 0;
  }
  form {
    display: grid;
    gap: 12px;
    max-width: 560px;
    margin: 12px 0;
  }
  label {
    display: grid;
    gap: 4px;
  }
</style>
