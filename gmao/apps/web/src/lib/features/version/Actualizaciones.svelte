<script lang="ts">
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Actualizaciones: la ventana que prefiere la organización (en la central, el límite de todas), las actualizaciones
   * anunciadas y las versiones que se han visto en marcha. Quien administra la instalación las anuncia.
   */
  type Datos = Respuesta<'/api/actualizaciones'>;
  type Ventana = NonNullable<Datos['ventana']>;
  let datos = $state(api('GET', '/api/actualizaciones'));
  const recargar = () => (datos = api('GET', '/api/actualizaciones'));
  const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
  const TIPOS = {
    correctiva: 'Corrige errores',
    seguridad: 'Seguridad',
    evolutiva: 'Novedades',
    adaptativa: 'Adaptación',
    perfectiva: 'Mejoras',
    emergencia: 'Urgente',
  } as const;
  const ESTADO = { anunciada: 'Anunciada', instalada: 'Instalada', cancelada: 'Cancelada' } as const;
  const describir = (v: Ventana | null) =>
    v
      ? `${v.dias.map((d) => DIAS[d - 1]).join(', ')}, de ${v.desde} a ${v.hasta}${v.hasta <= v.desde ? ' del día siguiente' : ''}`
      : 'Sin fijar';

  let ventana = $state({ dias: [] as number[], desde: '22:00', hasta: '06:00' });
  let nueva = $state({
    version: '',
    tipo: 'evolutiva' as keyof typeof TIPOS,
    resumen: '',
    previsto: '',
    prevalidacion: '',
    emergencia: false,
    motivo_emergencia: '',
  });

  async function guardarVentana(e: SubmitEvent) {
    e.preventDefault();
    try {
      await api('POST', '/api/actualizaciones/ventana', { body: ventana });
      avisos.ok('Ventana guardada');
      recargar();
    } catch (err) {
      avisos.error(mensajeDeError(err));
    }
  }
  async function anunciar(e: SubmitEvent) {
    e.preventDefault();
    try {
      const { previsto, ...resto } = nueva;
      const r = await api('POST', '/api/actualizaciones', {
        body: { ...resto, ...(previsto ? { previsto: previsto.replace('T', ' ') } : {}) },
      });
      avisos.ok(
        r.fuera_de_ventana.length
          ? `Anunciada. Cae fuera de la ventana de ${r.fuera_de_ventana.map((o) => o.nombre).join(', ')}`
          : 'Anunciada a todas las organizaciones',
      );
      nueva.version = '';
      recargar();
    } catch (err) {
      avisos.error(mensajeDeError(err));
    }
  }
  let motivos = $state<Record<number, string>>({});
  async function cancelar(id: number) {
    const motivo = motivos[id]?.trim();
    if (!motivo) return avisos.error('Di por qué se cancela');
    try {
      await api('POST', '/api/actualizaciones/{id}/cancelar', { params: { id }, body: { motivo } });
      avisos.ok('Cancelada');
      recargar();
    } catch (err) {
      avisos.error(mensajeDeError(err));
    }
  }
</script>

<h2 class="doc-seccion">Actualizaciones</h2>
<Cargando promesa={datos}>
  {#snippet children(d)}
    <p class="muted">
      El programa es el mismo para todas las organizaciones de la instalación: se actualiza a la vez para todas. Cada
      una dice cuándo le viene mejor, dentro de la ventana de la instalación, y se le avisa antes. Horas de {d.zona}.
    </p>
    <dl class="ficha">
      <dt>Ventana de la instalación</dt>
      <dd>{describir(d.limite)}</dd>
      <dt>La de esta organización</dt>
      <dd>
        {describir(d.ventana)}
        {#if !d.ventana_cabe}<span class="chapa aviso">No cabe en la de la instalación</span>{/if}
      </dd>
    </dl>
    {#if d.puede_cambiar_ventana}
      <details>
        <summary>Cambiar la ventana</summary>
        <form class="formulario" onsubmit={guardarVentana}>
          <fieldset>
            <legend>Días</legend>
            {#each DIAS as dia, i (dia)}
              <label class="casilla"><input type="checkbox" value={i + 1} bind:group={ventana.dias} /> {dia}</label>
            {/each}
          </fieldset>
          <label>Desde <input type="time" step="900" bind:value={ventana.desde} required /></label>
          <label>Hasta <input type="time" step="900" bind:value={ventana.hasta} required /></label>
          <div><button class="btn primario">Guardar</button></div>
        </form>
      </details>
    {/if}

    {#if d.anuncios.length}
      <ul class="lista-simple">
        {#each d.anuncios as a (a.id)}
          <li>
            <strong>{a.version}</strong> <span class="chapa gris">{TIPOS[a.tipo]}</span>
            <span class="chapa {a.estado === 'instalada' ? 'bien' : a.estado === 'cancelada' ? 'gris' : 'aviso'}">
              {ESTADO[a.estado]}
            </span>
            {#if a.emergencia}<span class="chapa alerta">Emergencia</span>{/if}
            · {a.estado === 'instalada'
              ? `instalada el ${fechaHora(a.instalada ?? '')}`
              : `prevista el ${fechaHora(a.previsto)}`}
            {#if a.en_mi_ventana === false && a.estado === 'anunciada'}<span class="muted">
                (fuera de vuestra ventana)
              </span>{/if}
            <div>{a.resumen}</div>
            {#if a.prevalidacion}<div class="muted">Comprobada: {a.prevalidacion}</div>{/if}
            {#if a.emergencia}<div class="muted">Por qué es urgente: {a.motivo_emergencia}</div>{/if}
            {#if a.motivo_cancelacion}<div class="muted">Cancelada: {a.motivo_cancelacion}</div>{/if}
            {#if d.puede_anunciar && a.estado === 'anunciada'}
              <div class="fila">
                <input
                  bind:value={motivos[a.id]}
                  maxlength="1000"
                  placeholder="Por qué se cancela"
                  aria-label="Motivo"
                />
                <button class="btn sutil" type="button" onclick={() => cancelar(a.id)}>Cancelar</button>
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    {:else}
      <p class="muted">No hay actualizaciones anunciadas.</p>
    {/if}

    {#if d.puede_anunciar}
      <details>
        <summary>Anunciar una actualización</summary>
        <form class="formulario" onsubmit={anunciar}>
          <label>Versión <input bind:value={nueva.version} required placeholder="0.2.0" /></label>
          <label>
            Tipo
            <select bind:value={nueva.tipo}>
              {#each Object.entries(TIPOS) as [k, v] (k)}<option value={k}>{v}</option>{/each}
            </select>
          </label>
          <label>Qué trae <textarea bind:value={nueva.resumen} required maxlength="500"></textarea></label>
          <label class="casilla">
            <input type="checkbox" bind:checked={nueva.emergencia} /> Emergencia (solo seguridad o urgente: sin esperar a
            la ventana)
          </label>
          {#if nueva.emergencia}
            <label>
              Por qué no puede esperar <input bind:value={nueva.motivo_emergencia} required maxlength="1000" />
            </label>
          {:else}
            <label>Cuándo <input type="datetime-local" bind:value={nueva.previsto} required /></label>
            <label>
              Con qué se ha comprobado antes
              <input
                bind:value={nueva.prevalidacion}
                required
                maxlength="1000"
                placeholder="Ensayo de migraciones, pruebas…"
              />
            </label>
          {/if}
          <div><button class="btn primario">Anunciar</button></div>
        </form>
      </details>
    {/if}

    {#if d.historial.length}
      <h3>Versiones que se han visto en marcha</h3>
      <ul class="lista-simple">
        {#each d.historial as h (h.version + h.despliegue)}
          <li>{h.version} · desde el {fechaHora(h.vista)} <span class="muted">· despliegue {h.despliegue}</span></li>
        {/each}
      </ul>
    {/if}
  {/snippet}
</Cargando>
