<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros, fecha } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Lo que se guarda del presupuesto para imprevistos, lo que se va soltando y lo que viene del año anterior. */
  let { anio, gestiona, alCambiar }: { anio: number; gestiona: boolean; alCambiar: () => void } = $props();
  const sesion = leerSesion();
  const puedePedir = sesion.puede('costes.gestionar') || sesion.puede('ordenes.planificar');
  let version = $state(0);
  const datos = $derived((void version, api('GET', '/api/costes/imprevistos', { query: { anio } })));
  const form = new EstadoForm();
  let abierto = $state<'guardar' | 'soltar' | 'pasar' | null>(null);
  let rechazando = $state(0);
  let importe = $state<number | null>(null);
  let dos_personas = $state(false);
  let activo_id = $state(0);
  let motivo = $state('');
  const maquinas = $derived(abierto === 'soltar' ? api('GET', '/api/activos').catch(() => []) : Promise.resolve([]));
  const ESTADOS = {
    pedida: { nombre: 'Por decidir', tono: 'aviso' },
    vale: { nombre: 'Soltado', tono: 'bien' },
    rechazada: { nombre: 'No aceptado', tono: 'alerta' },
  } as const;

  function abrir(que: typeof abierto, n: number | null, dos = false, por = '') {
    [abierto, importe, dos_personas, motivo, activo_id] = [que, n, dos, por, 0];
    form.error = '';
  }
  const hecho = (texto: string) => {
    avisos.ok(texto);
    abierto = null;
    rechazando = 0;
    version++;
    alCambiar();
  };
  function enviar(e: SubmitEvent) {
    e.preventDefault();
    const n = importe ?? 0;
    void form.run(async () => {
      if (abierto === 'guardar') {
        await api('PUT', '/api/costes/imprevistos', { body: { anio, importe: n, dos_personas, motivo } });
        hecho('Guardado');
      } else if (abierto === 'pasar') {
        await api('POST', '/api/costes/arrastre', { body: { de_anio: anio - 1, importe: n, motivo } });
        hecho(`Pasado a ${anio}`);
      } else {
        const r = await api('POST', '/api/costes/imprevistos/liberaciones', {
          body: { anio, importe: n, activo_id: activo_id || null, motivo },
        });
        hecho(r.vale ? 'Ya se puede gastar' : 'Pedido');
      }
    });
  }
  const decidir = (id: number, vale: boolean) =>
    void form.run(async () => {
      await api('POST', '/api/costes/imprevistos/liberaciones/{id}/decision', {
        params: { id },
        body: { vale, respuesta: vale ? '' : motivo },
      });
      hecho(vale ? 'Ya se puede gastar' : 'No aceptado');
    });
</script>

<Cargando promesa={datos} callado>
  {#snippet children(d)}
    {#if d.guardado?.importe || d.liberaciones.length || d.pasado || d.por_pasar?.como_mucho || gestiona}
      <section>
        <h2 class="doc-seccion"><Icono nombre="lock" tamano={17} />Para imprevistos</h2>
        {#if d.guardado?.importe}
          <p>
            Quedan <b>{euros(d.guardado.libre)}</b> de los {euros(d.guardado.importe)} guardados. No se cuentan como libres
            hasta que se sueltan.
            <span class="muted">
              {d.guardado.motivo}. {d.guardado.usuario ?? ''}, {fecha(d.guardado.cambiado)}.
              {d.guardado.dos_personas ? 'Los suelta otra persona, no quien los pide.' : ''}
            </span>
          </p>
        {:else}
          <p class="muted">No hay nada guardado para imprevistos en {anio}.</p>
        {/if}
        {#if d.pasado}
          <p>
            De {anio - 1} vinieron <b>{euros(d.pasado.importe)}</b>.
            <span class="muted">{d.pasado.motivo}. {d.pasado.usuario ?? ''}, {fecha(d.pasado.creado)}.</span>
          </p>
        {:else if d.por_pasar?.como_mucho}
          <p>
            De {anio - 1} sobraron {euros(d.por_pasar.sobro)}{d.por_pasar.encargado
              ? ` y quedaron ${euros(d.por_pasar.encargado)} encargados sin terminar`
              : ''}. Se pueden pasar a {anio} hasta <b>{euros(d.por_pasar.como_mucho)}</b>.
          </p>
        {/if}

        <div class="fila">
          {#if gestiona}
            <button
              class="btn"
              type="button"
              onclick={() =>
                abrir('guardar', d.guardado?.importe ?? null, d.guardado?.dos_personas, d.guardado?.motivo ?? '')}
            >
              {d.guardado?.importe ? 'Cambiar lo guardado' : 'Guardar una parte'}
            </button>
          {/if}
          {#if d.guardado?.libre && puedePedir}
            <button class="btn" type="button" onclick={() => abrir('soltar', null)}>
              {gestiona && !d.guardado.dos_personas ? 'Soltar dinero' : 'Pedir dinero'}
            </button>
          {/if}
          {#if d.por_pasar?.como_mucho}
            <button class="btn" type="button" onclick={() => abrir('pasar', d.por_pasar?.como_mucho ?? null)}>
              Pasar a {anio}
            </button>
          {/if}
        </div>

        {#if abierto}
          <form onsubmit={enviar}>
            <label>
              <span>
                {abierto === 'guardar' ? 'Cuánto se guarda' : abierto === 'pasar' ? 'Cuánto pasa' : 'Cuánto hace falta'} (€)
              </span>
              <input
                type="number"
                min={abierto === 'guardar' ? 0 : 0.01}
                step="0.01"
                max={abierto === 'pasar'
                  ? d.por_pasar?.como_mucho
                  : abierto === 'soltar'
                    ? d.guardado?.libre
                    : undefined}
                required
                bind:value={importe}
              />
            </label>
            {#if abierto === 'soltar'}
              <label>
                <span>Para qué máquina</span>
                <select bind:value={activo_id}>
                  <option value={0}>Para todo el taller</option>
                  {#await maquinas then lista}
                    {#each lista as m (m.id)}<option value={m.id}>{m.codigo} · {m.nombre}</option>{/each}
                  {/await}
                </select>
              </label>
            {/if}
            <label>
              <span>{abierto === 'soltar' ? 'Para qué' : 'Por qué'}</span>
              <input required maxlength="300" bind:value={motivo} />
            </label>
            {#if abierto === 'guardar'}
              <label class="marca">
                <input type="checkbox" bind:checked={dos_personas} />Lo suelta otra persona, no quien lo pide
              </label>
            {/if}
            <div class="fila">
              <button class="btn primario" disabled={form.ocupado}>
                {abierto === 'guardar' ? 'Guardar' : abierto === 'pasar' ? 'Pasar' : 'Enviar'}
              </button>
              <button class="btn sutil" type="button" onclick={() => (abierto = null)}>Cancelar</button>
            </div>
          </form>
        {/if}
        {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}

        {#if d.liberaciones.length}
          <ul>
            {#each d.liberaciones as x (x.id)}
              <li>
                <div class="fila">
                  <span class="que">
                    <b>{euros(x.importe)}</b>
                    {x.maquina ? `para ${x.maquina}` : 'para todo el taller'}
                  </span>
                  <span class="chapa {ESTADOS[x.estado].tono}">{ESTADOS[x.estado].nombre}</span>
                  {#if gestiona && x.estado === 'pedida'}
                    <button
                      class="btn primario"
                      type="button"
                      disabled={form.ocupado}
                      onclick={() => decidir(x.id, true)}
                    >
                      Vale
                    </button>
                    <button
                      class="btn sutil"
                      type="button"
                      onclick={() => {
                        abierto = null;
                        rechazando = x.id;
                        motivo = '';
                      }}
                    >
                      No vale
                    </button>
                  {/if}
                </div>
                <small class="muted">
                  {x.motivo}. {x.pedido_por ?? 'Alguien'}, {fecha(x.creado)}.
                  {x.decidido_por && x.decidido_por !== x.pedido_por ? `Decidió ${x.decidido_por}.` : ''}
                  {x.respuesta ? `${x.respuesta}.` : ''}
                </small>
                {#if rechazando === x.id}
                  <div class="fila">
                    <input aria-label="Por qué no" placeholder="Por qué no" maxlength="300" bind:value={motivo} />
                    <button
                      class="btn"
                      type="button"
                      disabled={form.ocupado || !motivo.trim()}
                      onclick={() => decidir(x.id, false)}
                    >
                      No aceptar
                    </button>
                  </div>
                {/if}
              </li>
            {/each}
          </ul>
        {/if}
      </section>
    {/if}
  {/snippet}
</Cargando>

<style>
  section {
    margin: 24px 0;
  }
  form {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
    gap: 10px;
    margin: 12px 0;
  }
  label {
    display: grid;
    gap: 4px;
    align-content: start;
  }
  label:not(.marca) > :global(:not(span)) {
    width: 100%;
    min-width: 0;
  }
  .marca {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  form .fila,
  .marca {
    grid-column: 1 / -1;
  }
  ul {
    list-style: none;
    margin: 12px 0 0;
    padding: 0;
  }
  li {
    padding: 10px 0;
    border-bottom: 1px solid var(--border);
  }
  .que {
    flex: 1 1 180px;
  }
  li input {
    flex: 1 1 180px;
    min-width: 0;
  }
  small {
    display: block;
  }
</style>
