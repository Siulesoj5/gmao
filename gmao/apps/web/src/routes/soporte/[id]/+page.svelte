<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api, mensajeDeError } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import {
    AMBITOS,
    atiende,
    CLASES,
    ESTADOS,
    type EstadoExpediente,
    PRIORIDADES,
    TIPOS,
    tonoEstado,
  } from '#lib/features/soporte/etiquetas.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Un expediente: lo apuntado, responder, cambiar el estado y, para el soporte, asignar y escalar. */
  const sesion = leerSesion();
  const deSoporte = $derived(atiende(sesion.yo?.rol));
  const id = $derived(Number(page.params.id));
  let expediente = $state(api('GET', '/api/expedientes/{id}', { params: { id: Number(page.params.id) } }));
  const recargar = () => (expediente = api('GET', '/api/expedientes/{id}', { params: { id } }));

  const QUE = {
    mensaje: 'Mensaje',
    interna: 'Nota interna',
    evidencia: 'Evidencia',
    estado: 'Estado',
    asignacion: 'Asignación',
    escalado: 'Escalado',
  } as const;

  let escrito = $state({ tipo: 'mensaje' as 'mensaje' | 'interna' | 'evidencia', texto: '' });
  let cambio = $state({
    estado: '' as EstadoExpediente | '',
    motivo: '',
    solucion: '',
    causa_raiz: '',
    correccion: '',
    conocimiento: false,
  });
  let escalado = $state({ motivo: '', problema_id: 0 });
  let asignado = $state(0);
  let atienden = $state<{ id: number; nombre: string }[]>([]);
  $effect(() => {
    if (!deSoporte) return;
    api('GET', '/api/usuarios')
      .then(
        (r) =>
          (atienden = r
            .filter(
              (p) => (p.rol === 'soporte' || p.rol === 'plataforma') && !p.tecnica && p.estado_cuenta === 'activa',
            )
            .map((p) => ({ id: p.id, nombre: p.nombre }))),
      )
      .catch(() => (atienden = []));
  });

  /** A qué estados puede pasar cada uno (lo mismo que comprueba el servidor). */
  const SIGUIENTES: Record<'soporte' | 'quien_abre', Record<EstadoExpediente, EstadoExpediente[]>> = {
    soporte: {
      abierto: ['en_curso', 'en_espera', 'resuelto'],
      en_curso: ['en_espera', 'resuelto'],
      en_espera: ['en_curso', 'resuelto'],
      resuelto: ['en_curso', 'cerrado'],
      cerrado: [],
    },
    quien_abre: { abierto: [], en_curso: [], en_espera: ['en_curso'], resuelto: ['en_curso', 'cerrado'], cerrado: [] },
  };

  async function hacer(accion: () => Promise<unknown>, ok: string) {
    try {
      await accion();
      avisos.ok(ok);
      recargar();
      return true;
    } catch (err) {
      avisos.error(mensajeDeError(err));
      return false;
    }
  }
  async function escribir(e: SubmitEvent) {
    e.preventDefault();
    if (await hacer(() => api('POST', '/api/expedientes/{id}/entradas', { params: { id }, body: escrito }), 'Apuntado'))
      escrito.texto = '';
  }
  async function cambiarEstado(e: SubmitEvent) {
    e.preventDefault();
    if (!cambio.estado) return;
    const { estado, ...resto } = cambio;
    if (
      await hacer(
        () => api('POST', '/api/expedientes/{id}/estado', { params: { id }, body: { estado, ...resto } }),
        'Estado cambiado',
      )
    )
      cambio.estado = '';
  }
  async function escalar(e: SubmitEvent) {
    e.preventDefault();
    const body = { motivo: escalado.motivo, ...(escalado.problema_id ? { problema_id: escalado.problema_id } : {}) };
    if (await hacer(() => api('POST', '/api/expedientes/{id}/escalar', { params: { id }, body }), 'Escalado'))
      escalado.motivo = '';
  }
  const asignar = () =>
    hacer(
      () => api('POST', '/api/expedientes/{id}/asignar', { params: { id }, body: { asignado_id: asignado } }),
      'Asignado',
    );
</script>

<p><a href={resolve('/soporte')}>← Soporte</a></p>
<Cargando promesa={expediente}>
  {#snippet children(e)}
    <h1>{e.id} · {e.titulo}</h1>
    <p>
      <span class="chapa {tonoEstado(e.estado)}">{ESTADOS[e.estado]}</span>
      {#if e.fuera_de_plazo}<span class="chapa alerta">Fuera de plazo</span>{/if}
      <span class="muted">{TIPOS[e.tipo]} · {PRIORIDADES[e.prioridad as 1 | 2 | 3 | 4]} · nivel {e.nivel}</span>
    </p>
    <dl class="ficha">
      <dt>Lo abrió</dt>
      <dd>{e.abierto_por} ({e.organizacion}) · {fechaHora(e.creado)}</dd>
      <dt>Versión y entorno</dt>
      <dd>{e.version} · {e.entorno === 'prueba' ? 'pruebas' : 'producción'}{e.modulo ? ` · ${e.modulo}` : ''}</dd>
      {#if e.tipo === 'mantenimiento'}
        <dt>Intervención</dt>
        <dd>
          {AMBITOS[e.ambito as keyof typeof AMBITOS] ?? e.ambito} · {CLASES[e.clase as keyof typeof CLASES] ?? e.clase}
        </dd>
      {/if}
      <dt>Primera respuesta</dt>
      <dd>{e.respondido ? fechaHora(e.respondido) : `antes del ${fechaHora(e.vence_respuesta)}`}</dd>
      <dt>Resolución</dt>
      <dd>{e.resuelto ? fechaHora(e.resuelto) : `antes del ${fechaHora(e.vence_resolucion)}`}</dd>
      {#if e.asignado}<dt>Asignado</dt>
        <dd>{e.asignado}</dd>{/if}
      {#if e.problema_id}
        <dt>Problema</dt>
        <dd><a href={resolve('/soporte/[id]', { id: String(e.problema_id) })}>{e.problema_id}</a></dd>
      {/if}
      {#if e.solucion}<dt>Solución</dt>
        <dd>{e.solucion}</dd>{/if}
      {#if e.causa_raiz}<dt>Causa raíz</dt>
        <dd>{e.causa_raiz}</dd>{/if}
      {#if e.correccion}<dt>Corregido en</dt>
        <dd>{e.correccion}</dd>{/if}
    </dl>
    {#if e.descripcion}<p class="texto-largo">{e.descripcion}</p>{/if}

    <h2 class="doc-seccion">Seguimiento</h2>
    <ol class="lista-simple">
      {#each e.entradas as x (x.id)}
        <li class:muted={x.tipo !== 'mensaje' && x.tipo !== 'evidencia'}>
          <strong>{QUE[x.tipo]}</strong> · {x.usuario ?? 'El programa'} · {fechaHora(x.creado)}
          <div class="texto-largo">{x.texto}</div>
        </li>
      {:else}
        <li class="muted">Todavía no hay nada apuntado.</li>
      {/each}
    </ol>

    {#if e.estado !== 'cerrado'}
      <form class="formulario" onsubmit={escribir}>
        <label>
          Qué apuntas
          <select bind:value={escrito.tipo}>
            <option value="mensaje">Mensaje</option>
            <option value="evidencia">Evidencia (qué se ha visto o medido)</option>
            {#if deSoporte}<option value="interna">Nota interna (no la ve quien lo abrió)</option>{/if}
          </select>
        </label>
        <label>Texto <textarea bind:value={escrito.texto} required maxlength="4000"></textarea></label>
        <div><button class="btn primario">Apuntar</button></div>
      </form>
    {/if}

    {#if SIGUIENTES[deSoporte ? 'soporte' : 'quien_abre'][e.estado].length}
      <h2 class="doc-seccion">Cambiar el estado</h2>
      <form class="formulario" onsubmit={cambiarEstado}>
        <label>
          Pasa a
          <select bind:value={cambio.estado} required>
            <option value="" disabled>Elige</option>
            {#each SIGUIENTES[deSoporte ? 'soporte' : 'quien_abre'][e.estado] as s (s)}
              <option value={s}>{ESTADOS[s]}</option>
            {/each}
          </select>
        </label>
        <label>Motivo <input bind:value={cambio.motivo} maxlength="1000" /></label>
        {#if cambio.estado === 'resuelto'}
          <label>
            Solución <textarea bind:value={cambio.solucion} required={!e.solucion} maxlength="4000"></textarea>
          </label>
          <label>
            Causa raíz{e.tipo === 'problema' ? '' : ' (si se conoce)'}
            <textarea bind:value={cambio.causa_raiz} maxlength="2000"></textarea>
          </label>
          <label>Corregido en (versión, cambio u orden) <input bind:value={cambio.correccion} maxlength="300" /></label>
          <label class="casilla">
            <input type="checkbox" bind:checked={cambio.conocimiento} /> Publicar la solución para otros (sin decir de quién
            era)
          </label>
        {/if}
        <div><button class="btn primario">Cambiar</button></div>
      </form>
    {/if}

    {#if deSoporte && e.estado !== 'resuelto' && e.estado !== 'cerrado'}
      <h2 class="doc-seccion">Atender</h2>
      <div class="formulario">
        <label>
          Asignar a
          <select bind:value={asignado}>
            {#each atienden as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
          </select>
        </label>
        <div><button class="btn" type="button" onclick={asignar} disabled={!asignado}>Asignar</button></div>
      </div>
      {#if e.nivel < 3}
        <form class="formulario" onsubmit={escalar}>
          <label>
            Motivo para subirlo al nivel {e.nivel + 1} <input bind:value={escalado.motivo} required maxlength="1000" />
          </label>
          <label>
            Es parte del problema número (opcional)
            <input type="number" min="0" bind:value={escalado.problema_id} />
          </label>
          <div><button class="btn">Escalar</button></div>
        </form>
      {/if}
    {/if}
  {/snippet}
</Cargando>
