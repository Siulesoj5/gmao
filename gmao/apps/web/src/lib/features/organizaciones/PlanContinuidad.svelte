<script lang="ts">
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Plan de continuidad: qué servicios se recuperan primero, cuánto se puede perder y tardar, quién responde y a quién
   * se avisa; y cada simulacro o ensayo de restauración con lo real frente a los objetivos.
   */
  type Plan = Respuesta<'/api/continuidad'>;
  let plan = $state(api('GET', '/api/continuidad'));
  const recargar = () => (plan = api('GET', '/api/continuidad'));
  const CRITICIDAD = { alta: 'Alta', media: 'Media', baja: 'Baja' } as const;

  let servicio = $state({
    nombre: '',
    criticidad: 'alta' as 'alta' | 'media' | 'baja',
    prioridad: 1,
    rpo_horas: 24,
    rto_horas: 4,
    responsable_id: 0,
    comunicaciones: '',
    procedimiento: '',
  });
  let personas = $state<{ id: number; nombre: string }[]>([]);
  api('GET', '/api/usuarios')
    .then(
      (r) =>
        (personas = r
          .filter((p) => !p.tecnica && p.estado_cuenta === 'activa')
          .map((p) => ({ id: p.id, nombre: p.nombre }))),
    )
    .catch(() => (personas = []));

  async function anadirServicio(e: SubmitEvent) {
    e.preventDefault();
    try {
      await api('POST', '/api/continuidad/servicios', { body: servicio });
      avisos.ok('Servicio añadido al plan');
      servicio.nombre = '';
      recargar();
    } catch (err) {
      avisos.error(mensajeDeError(err));
    }
  }

  async function ensayo(servicioId: number, restauracion: Plan['restauraciones'][number]) {
    try {
      const r = await api('POST', '/api/continuidad/simulaciones', {
        body: { servicio_id: servicioId, tipo: 'ensayo_restauracion', copia_registro_id: restauracion.id },
      });
      avisos.ok(r.resultado === 'cumple' ? 'Ensayo registrado: cumple' : 'Ensayo registrado: no cumple');
      recargar();
    } catch (err) {
      avisos.error(mensajeDeError(err));
    }
  }
  let elegido = $state<Record<number, number>>({});
</script>

<h2 class="doc-seccion"><Icono nombre="life-buoy" tamano={16} />Plan de continuidad</h2>
<p class="muted">
  Qué se recupera primero si se pierde la instalación: cuánto se puede perder (punto de recuperación) y tardar (tiempo
  de recuperación), quién responde y a quién se avisa. Cada simulacro o ensayo queda registrado y no se cambia.
</p>
<Cargando promesa={plan}>
  {#snippet children(p)}
    {#if p.servicios.length}
      <div class="tabla-ancha">
        <table>
          <thead>
            <tr><th>Prioridad</th><th>Servicio</th><th>Objetivos</th><th>Responsable</th><th>Última prueba</th></tr>
          </thead>
          <tbody>
            {#each p.servicios as s (s.id)}
              <tr class:muted={!s.activo}>
                <td>{s.prioridad}</td>
                <td>
                  {s.nombre} <span class="chapa gris">{CRITICIDAD[s.criticidad]}</span>
                  {#if s.comunicaciones}<div class="muted">Avisar: {s.comunicaciones}</div>{/if}
                </td>
                <td>Perder ≤ {s.rpo_horas} h · Tardar ≤ {s.rto_horas} h</td>
                <td>{s.responsable}</td>
                <td>
                  {#if s.ultimo_resultado}
                    <span class="chapa {s.ultimo_resultado === 'cumple' ? 'bien' : 'alerta'}">
                      {s.ultimo_resultado === 'cumple' ? 'Cumple' : 'No cumple'}
                    </span>
                    <div class="muted">{fechaHora(s.ultima_simulacion ?? '')}</div>
                  {:else}
                    <span class="chapa aviso">Sin probar</span>
                  {/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else}
      <p class="muted">El plan no tiene servicios todavía.</p>
    {/if}

    {#if p.restauraciones.length && p.servicios.some((s) => s.activo)}
      <h3>Restauraciones por registrar como ensayo</h3>
      <ul class="lista-simple">
        {#each p.restauraciones as r (r.id)}
          <li>
            {fechaHora(r.creado)} · {r.copia} · {r.resultado === 'bien' ? 'bien' : 'falló'}
            {#if r.horas_copia !== null}· copia de hace {r.horas_copia} h{/if}
            <select bind:value={elegido[r.id]} aria-label="Servicio del ensayo">
              {#each p.servicios.filter((s) => s.activo) as s (s.id)}<option value={s.id}>{s.nombre}</option>{/each}
            </select>
            <button
              class="btn sutil"
              type="button"
              onclick={() => ensayo(elegido[r.id] ?? p.servicios.find((s) => s.activo)!.id, r)}
            >
              Registrar el ensayo
            </button>
          </li>
        {/each}
      </ul>
    {/if}

    {#if p.simulaciones.length}
      <h3>Simulaciones registradas</h3>
      <div class="tabla-ancha">
        <table>
          <thead><tr><th>Cuándo</th><th>Servicio</th><th>Medido</th><th>Resultado</th></tr></thead>
          <tbody>
            {#each p.simulaciones as r (r.id)}
              <tr>
                <td>{fechaHora(r.fin)}</td>
                <td>{r.servicio} <span class="muted">({r.tipo === 'simulacro' ? 'simulacro' : 'ensayo'})</span></td>
                <td>
                  Perdido {r.perdida_horas} h de {r.rpo_horas} · Tardado {r.duracion_horas} h de {r.rto_horas}
                  <details>
                    <summary>{r.pasos.length} pasos</summary>
                    <ol>
                      {#each r.pasos as paso, i (i)}
                        <li>
                          {fechaHora(paso.hora)} · {paso.paso} · {paso.resultado}{paso.nota ? ` · ${paso.nota}` : ''}
                        </li>
                      {/each}
                    </ol>
                  </details>
                </td>
                <td>
                  <span class="chapa {r.resultado === 'cumple' ? 'bien' : 'alerta'}">
                    {r.resultado === 'cumple' ? 'Cumple' : 'No cumple'}
                  </span>
                  {#each r.incumple as motivo (motivo)}<div class="muted">{motivo}</div>{/each}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}

    <details>
      <summary>Añadir un servicio al plan</summary>
      <form class="formulario" onsubmit={anadirServicio}>
        <label>Servicio <input bind:value={servicio.nombre} required maxlength="100" /></label>
        <label>
          Criticidad
          <select bind:value={servicio.criticidad}>
            <option value="alta">Alta</option><option value="media">Media</option><option value="baja">Baja</option>
          </select>
        </label>
        <label>Prioridad <input type="number" min="1" max="99" bind:value={servicio.prioridad} /></label>
        <label>
          Se puede perder (horas de datos) <input
            type="number"
            min="0.01"
            step="0.01"
            bind:value={servicio.rpo_horas}
          />
        </label>
        <label>
          Se puede tardar (horas) <input type="number" min="0.01" step="0.01" bind:value={servicio.rto_horas} />
        </label>
        <label>
          Responsable
          <select bind:value={servicio.responsable_id} required>
            {#each personas as persona (persona.id)}<option value={persona.id}>{persona.nombre}</option>{/each}
          </select>
        </label>
        <label>A quién se avisa y cómo <input bind:value={servicio.comunicaciones} maxlength="1000" /></label>
        <label>Cómo se recupera <textarea bind:value={servicio.procedimiento} maxlength="4000"></textarea></label>
        <div><button class="btn primario">Añadir</button></div>
      </form>
    </details>
  {/snippet}
</Cargando>
