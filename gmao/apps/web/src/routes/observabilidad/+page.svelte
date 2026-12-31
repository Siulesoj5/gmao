<script lang="ts">
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Observabilidad de la instalación: cada métrica con su valor y sus umbrales, las últimas 24 horas por hora y por grupo
   * de rutas, y las alertas enviadas. Quien administra la instalación cambia los umbrales y manda alertas de prueba.
   */
  type Datos = Respuesta<'/api/observabilidad'>;
  type Metrica = Datos['metricas'][number];
  let datos = $state(api('GET', '/api/observabilidad'));
  const recargar = () => (datos = api('GET', '/api/observabilidad'));
  const NIVEL = { bien: 'Bien', aviso: 'Aviso', critico: 'Crítico', sin_datos: 'Sin datos' } as const;
  const TONO = { bien: 'bien', aviso: 'aviso', critico: 'alerta', sin_datos: 'gris' } as const;

  let personas = $state<{ id: number; nombre: string }[]>([]);
  api('GET', '/api/usuarios')
    .then(
      (r) =>
        (personas = r
          .filter((p) => !p.tecnica && p.estado_cuenta === 'activa')
          .map((p) => ({ id: p.id, nombre: p.nombre }))),
    )
    .catch(() => (personas = []));

  let editando = $state<{
    metrica: Metrica['metrica'];
    aviso: number;
    critico: number;
    activo: boolean;
    responsable_id: number;
  } | null>(null);
  const editar = (m: Metrica) =>
    (editando = {
      metrica: m.metrica,
      aviso: m.aviso,
      critico: m.critico,
      activo: m.activo,
      responsable_id: m.responsable_id ?? 0,
    });

  async function guardar(e: SubmitEvent) {
    e.preventDefault();
    if (!editando) return;
    const { metrica, responsable_id, ...resto } = editando;
    try {
      await api('POST', '/api/observabilidad/umbrales/{metrica}', {
        params: { metrica },
        body: { ...resto, responsable_id: responsable_id || null },
      });
      avisos.ok('Umbrales guardados');
      editando = null;
      recargar();
    } catch (err) {
      avisos.error(mensajeDeError(err));
    }
  }

  async function probar(metrica: Metrica['metrica']) {
    try {
      const r = await api('POST', '/api/observabilidad/prueba', { body: { metrica } });
      avisos.ok(
        r.avisados
          ? `Alerta de prueba enviada a ${r.avisados} ${r.avisados === 1 ? 'persona' : 'personas'}`
          : 'No hay nadie a quien avisar',
      );
      recargar();
    } catch (err) {
      avisos.error(mensajeDeError(err));
    }
  }
  const cifra = (v: number | null, unidad: string) => (v === null ? '—' : `${v.toLocaleString('es-ES')} ${unidad}`);
</script>

<h1>Observabilidad</h1>
<p class="muted">
  Se mide desde dentro del propio servidor: si la instalación entera cae, no puede avisar de ello. Para eso hace falta
  una comprobación externa de <code>/api/salud</code>. Cada petición devuelve su identificador en la cabecera
  <code>x-correlacion</code>, el mismo que queda en los registros y en la auditoría.
</p>

<Cargando promesa={datos}>
  {#snippet children(d)}
    <div class="tabla-ancha">
      <table>
        <thead>
          <tr>
            <th>Métrica</th><th>Ahora</th><th>Aviso</th><th>Crítico</th><th>Avisa a</th>{#if d.puede_ajustar}<th
              ></th>{/if}
          </tr>
        </thead>
        <tbody>
          {#each d.metricas as m (m.metrica)}
            <tr class:muted={!m.activo}>
              <td>
                {m.nombre}
                <div class="muted">{m.explicacion}</div>
              </td>
              <td><span class="chapa {TONO[m.nivel]}">{NIVEL[m.nivel]}</span> {cifra(m.valor, m.unidad)}</td>
              <td>{m.sentido === 'menor_peor' ? 'bajo ' : ''}{cifra(m.aviso, m.unidad)}</td>
              <td>{m.sentido === 'menor_peor' ? 'bajo ' : ''}{cifra(m.critico, m.unidad)}</td>
              <td>{m.activo ? (m.responsable ?? 'Administración de la central') : 'No avisa'}</td>
              {#if d.puede_ajustar}
                <td>
                  <button class="btn sutil" type="button" onclick={() => editar(m)}>Cambiar</button>
                  <button class="btn sutil" type="button" onclick={() => probar(m.metrica)}>Probar alerta</button>
                </td>
              {/if}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>

    {#if editando}
      <form class="formulario" onsubmit={guardar}>
        <h2 class="doc-seccion">Umbrales de «{d.metricas.find((m) => m.metrica === editando?.metrica)?.nombre}»</h2>
        <label>Aviso <input type="number" min="0" step="any" bind:value={editando.aviso} required /></label>
        <label>Crítico <input type="number" min="0" step="any" bind:value={editando.critico} required /></label>
        <label>
          Responsable
          <select bind:value={editando.responsable_id}>
            <option value={0}>Administración de la central</option>
            {#each personas as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
          </select>
        </label>
        <label class="casilla">
          <input type="checkbox" bind:checked={editando.activo} /> Avisar cuando pase del umbral
        </label>
        <div>
          <button class="btn primario">Guardar</button>
          <button class="btn" type="button" onclick={() => (editando = null)}>Cancelar</button>
        </div>
      </form>
    {/if}

    <h2 class="doc-seccion">Últimas 24 horas</h2>
    {#if d.horas.length}
      <div class="tabla-ancha">
        <table>
          <thead>
            <tr>
              <th>Hora (UTC)</th><th>Peticiones</th><th>Fallos</th><th>Rechazadas</th><th>Lentas</th><th>Media</th>
            </tr>
          </thead>
          <tbody>
            {#each d.horas as h (h.hora)}
              <tr>
                <td>{h.hora}</td><td>{h.peticiones}</td><td class:alerta={h.errores > 0}>{h.errores}</td>
                <td>{h.rechazadas}</td><td>{h.lentas}</td><td>{h.latencia} ms</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      <h3>Por grupo de rutas</h3>
      <div class="tabla-ancha">
        <table>
          <thead>
            <tr>
              <th>Grupo</th><th>Peticiones</th><th>Fallos</th><th>Rechazadas</th><th>Media</th><th>La más lenta</th>
            </tr>
          </thead>
          <tbody>
            {#each d.grupos as g (g.grupo)}
              <tr>
                <td>{g.grupo === 'sin_ruta' ? 'Rutas que no existen' : g.grupo}</td><td>{g.peticiones}</td>
                <td class:alerta={g.errores > 0}>{g.errores}</td><td>{g.rechazadas}</td><td>{g.latencia} ms</td>
                <td>{g.ms_max} ms</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else}
      <p class="muted">Todavía no hay peticiones medidas.</p>
    {/if}

    <h2 class="doc-seccion">Alertas enviadas</h2>
    {#if d.alertas.length}
      <ul class="lista-simple">
        {#each d.alertas as a (a.id)}
          <li>
            {fechaHora(a.creada)} · {a.texto}
            <span class="muted">· a {a.avisados} {a.avisados === 1 ? 'persona' : 'personas'}</span>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="muted">No se ha enviado ninguna.</p>
    {/if}
  {/snippet}
</Cargando>
