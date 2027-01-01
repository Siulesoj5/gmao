<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import FormCobertura from '#lib/features/coberturas/FormCobertura.svelte';
  import { CADA_CUOTA, CLASES, queCubre, SITUACIONES } from '#lib/features/coberturas/vista.ts';
  import { ESTADOS, tonoEstado } from '#lib/features/ordenes/etiquetas.ts';
  import Incumplimientos from '#lib/features/proveedores/Incumplimientos.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros, fecha, fechaHora, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Un contrato o una garantía: qué cubre, hasta cuándo, qué se ha hecho con él y qué se le ha cambiado. */
  type Ficha = Respuesta<'/api/coberturas/{id}'>;
  const params = $derived({ id: Number(page.params.id) });
  let ficha = $state.raw<Ficha | null>(null);
  let editando = $state(false);
  let pasando = $state<'suspendida' | 'terminada' | null>(null);
  let motivo = $state('');
  const form = new EstadoForm();
  const leer = async () => {
    ficha = await api('GET', '/api/coberturas/{id}', { params });
  };
  const carga = $derived((void params, leer()));
  const QUE = {
    ...{ creada: 'Creado', cambiada: 'Cambiado', borrador: 'En borrador', vigente: 'Puesto en vigor' },
    ...{ suspendida: 'Suspendido', terminada: 'Terminado' },
  } as const;
  const pasar = (estado: 'vigente' | 'suspendida' | 'terminada') =>
    form.run(async () => {
      await api('POST', '/api/coberturas/{id}/estado', { params, body: { estado, motivo: motivo.trim() } });
      avisos.ok('Hecho');
      [pasando, motivo] = [null, ''];
      await leer();
    });
</script>

{#if editando && ficha}
  <FormCobertura
    cobertura={ficha}
    alGuardar={() => {
      editando = false;
      void leer();
    }}
    alCancelar={() => (editando = false)}
  />
{:else}
  <p><a href={resolve('/contratos')}>← Contratos y garantías</a></p>
  <Cargando promesa={carga}>
    {#if ficha}
      {@const c = ficha}
      {@const s = SITUACIONES[c.situacion]}
      <h1>{c.titulo}</h1>
      <p>
        <span class="chapa {s.tono}">{s.nombre}</span>
        {CLASES[c.clase]}{c.referencia ? ` ${c.referencia}` : ''} de
        <a href={resolve('/proveedores/[id]', { id: String(c.proveedor_id) })}>{c.proveedor}</a>
      </p>
      <dl class="rejilla datos">
        <div>
          <dt>Desde</dt>
          <dd>{fecha(c.desde)}</dd>
        </div>
        <div>
          <dt>Hasta</dt>
          <dd>
            {c.vence ? fecha(c.vence) : 'Sin fecha de fin'}
            {#if c.renueva_meses && c.estado !== 'terminada'}
              <div class="muted">
                Se renueva solo cada {c.renueva_meses === 1 ? 'mes' : `${c.renueva_meses} meses`}{c.preaviso_dias
                  ? `. Para no seguir hay que avisar ${c.preaviso_dias} días antes`
                  : ''}
              </div>
            {/if}
          </dd>
        </div>
        <div>
          <dt>Cubre</dt>
          <dd>{queCubre(c)}</dd>
        </div>
        <div>
          <dt>Intervenciones</dt>
          <dd>{c.usadas}{c.max_intervenciones ? ` de ${c.max_intervenciones}` : ', sin límite'}</dd>
        </div>
        {#if c.max_horas_uso}
          <div>
            <dt>Horas de uso</dt>
            <dd>Hasta {numero(c.max_horas_uso)} h</dd>
          </div>
        {/if}
        {#if c.horas_llegada || c.horas_solucion}
          <div>
            <dt>Plazos</dt>
            <dd>
              {[
                c.horas_llegada && `llega en ${numero(c.horas_llegada)} h`,
                c.horas_solucion && `lo resuelve en ${numero(c.horas_solucion)} h`,
              ]
                .filter(Boolean)
                .join(' y ')}
            </dd>
          </div>
        {/if}
        {#if c.cuota && c.cuota_cada}
          <div>
            <dt>Cuota</dt>
            <dd>
              {euros(c.cuota)}
              {CADA_CUOTA[c.cuota_cada]}
              {#if c.cuota_anual && c.cuota_cada !== 'anio'}<div class="muted">{euros(c.cuota_anual)} al año</div>{/if}
            </dd>
          </div>
        {/if}
      </dl>
      {#if c.incluye}<p class="texto"><strong>Incluye:</strong> {c.incluye}</p>{/if}
      {#if c.excluye}<p class="texto"><strong>No incluye:</strong> {c.excluye}</p>{/if}

      {#if pasando}
        <form
          class="motivo"
          onsubmit={(e) => {
            e.preventDefault();
            if (pasando) void pasar(pasando);
          }}
        >
          <label>
            {pasando === 'terminada' ? 'Por qué se termina' : 'Por qué se suspende'}
            <input required maxlength="300" bind:value={motivo} />
          </label>
          {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado}>
              {pasando === 'terminada' ? 'Terminar' : 'Suspender'}
            </button>
            <button class="btn sutil" type="button" onclick={() => (pasando = null)}>Cancelar</button>
          </div>
        </form>
      {:else if c.puede_cambiar && c.estado !== 'terminada'}
        {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
        <p class="fila">
          {#if c.estado !== 'vigente'}
            <button class="btn primario" type="button" disabled={form.ocupado} onclick={() => pasar('vigente')}>
              Poner en vigor
            </button>
          {/if}
          <button class="btn" type="button" onclick={() => (editando = true)}>Cambiar</button>
          {#if c.estado === 'vigente'}
            <button class="btn" type="button" onclick={() => (pasando = 'suspendida')}>Suspender</button>
          {/if}
          <button class="btn sutil" type="button" onclick={() => (pasando = 'terminada')}>Terminar</button>
        </p>
      {/if}

      <h2>Máquinas</h2>
      <ul class="lista">
        {#each c.activos as a (a.id)}
          <li>
            <a href={resolve('/activos/[id]', { id: String(a.id) })}>{a.codigo}</a> · {a.nombre}
            {#if c.max_horas_uso}
              <span class="muted">lleva {numero(a.horas_uso)} h</span>
              {#if a.horas_uso > c.max_horas_uso}<span class="chapa alerta">Ya no la cubre</span>{/if}
            {/if}
          </li>
        {/each}
      </ul>

      <h2>Órdenes que lo han usado</h2>
      {#if c.ordenes.length}
        <div class="tabla-ancha">
          <table>
            <thead><tr><th>Orden</th><th>Máquina</th><th>Fecha</th><th>Estado</th><th>Cubre</th></tr></thead>
            <tbody>
              {#each c.ordenes as o (o.id)}
                <tr>
                  <td><a href={resolve('/ordenes/[id]', { id: String(o.id) })}>{o.id} · {o.titulo}</a></td>
                  <td>{o.activo_codigo}</td>
                  <td>{fecha(o.creada.slice(0, 10))}</td>
                  <td>
                    <span class="chapa {tonoEstado(o.estado as keyof typeof ESTADOS)}">
                      {ESTADOS[o.estado as keyof typeof ESTADOS]}
                    </span>
                  </td>
                  <td>{o.alcance === 'parcial' ? `Una parte. No entra: ${o.motivo}` : 'Todo'}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}<p class="muted">Todavía ninguna.</p>{/if}

      {#if c.clase === 'contrato'}<Incumplimientos proveedor={c.proveedor_id} contrato={c.id} />{/if}

      <h2>Cambios</h2>
      <ul class="lista">
        {#each c.cambios as z, i (i)}
          <li>
            <strong>{QUE[z.que]}</strong>
            {z.usuario ? `por ${z.usuario}` : ''} · {fechaHora(z.creado)}
            {#if z.detalle || z.motivo}
              <div class="muted">{z.detalle}{z.detalle && z.motivo ? '. ' : ''}{z.motivo ? `«${z.motivo}»` : ''}</div>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </Cargando>
{/if}

<style>
  .texto {
    max-width: 75ch;
    white-space: pre-line;
  }
  .motivo {
    display: grid;
    gap: 12px;
    max-width: 520px;
    margin: 20px 0;
  }
  .motivo label {
    display: grid;
    gap: 4px;
  }
  .lista {
    list-style: none;
    padding: 0;
  }
  .lista li {
    padding: 8px 0;
    border-bottom: 1px solid var(--border);
  }
</style>
