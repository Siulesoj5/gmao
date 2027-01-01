<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import Aplazar from '#lib/features/notificaciones/Aplazar.svelte';
  import { CAMBIO, GRAVEDADES } from '#lib/features/notificaciones/aplazar.ts';
  import { rutaDeAviso } from '#lib/features/notificaciones/enlaces.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Todos mis avisos, también los dejados para más tarde, y cuáles quiero en la campana. */
  type Aviso = Respuesta<'/api/notificaciones/historial'>['lista'][number];
  type Tipo = Respuesta<'/api/notificaciones/preferencias'>[number];
  const VER = {
    todos: 'Todos',
    sin_leer: 'Sin leer',
    leidos: 'Leídos',
    aplazados: 'Para más tarde',
    resueltos: 'Ya hechos',
  } as const;
  const TONOS = { critica: 'alerta', alta: 'aviso', advertencia: '', informativa: 'gris' } as const;
  let ver = $state<keyof typeof VER>('todos');
  let tipo = $state('');
  let gravedad = $state<keyof typeof GRAVEDADES | ''>('');
  let desde = $state('');
  let hasta = $state('');
  let pagina = $state(1);
  let vez = $state(0);
  let aplazando = $state(0);
  let tipos = $state<Tipo[]>([]);

  const cargarTipos = () =>
    api('GET', '/api/notificaciones/preferencias').then((l) => {
      tipos = l;
    });
  void cargarTipos().catch(() => {});
  const nombres = $derived(new Map(tipos.map((t) => [t.tipo, t.nombre])));
  const filtro = $derived(JSON.stringify([ver, tipo, gravedad, desde, hasta]));
  $effect(() => {
    void filtro;
    pagina = 1;
  });
  const datos = $derived(
    (void vez,
    api('GET', '/api/notificaciones/historial', {
      query: {
        ver,
        tipo: tipo || undefined,
        gravedad: gravedad || undefined,
        desde: desde || undefined,
        hasta: hasta || undefined,
        pagina,
      },
    })),
  );

  async function hacer(f: () => Promise<unknown>) {
    try {
      await f();
      aplazando = 0;
      vez++;
      dispatchEvent(new Event(CAMBIO));
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }
  const leida = (n: Aviso) =>
    hacer(() =>
      n.leida
        ? api('POST', '/api/notificaciones/{id}/no-leida', { params: { id: n.id } })
        : api('POST', '/api/notificaciones/leidas', { body: { ids: [n.id] } }),
    );
  const yaMismo = (n: Aviso) =>
    hacer(() => api('PUT', '/api/notificaciones/{id}/aplazar', { params: { id: n.id }, body: { hasta: null } }));
  const aplazado = (n: Aviso) =>
    !!n.aplazada_hasta && Date.parse(`${n.aplazada_hasta.replace(' ', 'T')}Z`) > Date.now();

  async function elegir(t: Tipo) {
    const fuera = tipos.filter((x) => (x.tipo === t.tipo ? x.en_campana : !x.en_campana)).map((x) => x.tipo);
    try {
      await api('PUT', '/api/notificaciones/preferencias', { body: { fuera } });
      avisos.ok('Guardado');
      dispatchEvent(new Event(CAMBIO));
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
    await cargarTipos();
  }
</script>

<svelte:head><title>Mis avisos · GMAO</title></svelte:head>

<p class="migas"><a href={resolve('/cuenta')}>Mi cuenta</a></p>
<div class="cabecera"><h1>Mis avisos</h1></div>

<div class="formulario filtros">
  <label class="campo">
    <span>Ver</span>
    <select bind:value={ver}>
      {#each Object.entries(VER) as [k, n] (k)}<option value={k}>{n}</option>{/each}
    </select>
  </label>
  <label class="campo">
    <span>De qué</span>
    <select bind:value={tipo}>
      <option value="">De todo</option>
      {#each tipos as t (t.tipo)}<option value={t.tipo}>{t.nombre}</option>{/each}
    </select>
  </label>
  <label class="campo">
    <span>Urgencia</span>
    <select bind:value={gravedad}>
      <option value="">Cualquiera</option>
      {#each Object.entries(GRAVEDADES) as [k, n] (k)}<option value={k}>{n}</option>{/each}
    </select>
  </label>
  <div class="campo"><span>Desde</span><CampoFecha bind:value={desde} aria-label="Desde" /></div>
  <div class="campo"><span>Hasta</span><CampoFecha bind:value={hasta} aria-label="Hasta" /></div>
</div>

<Cargando promesa={datos}>
  {#snippet children(d)}
    {#if d.lista.length === 0}
      <p class="muted">No hay avisos así.</p>
    {:else}
      <ul class="lista">
        {#each d.lista as n (n.id)}
          <li class:nuevo={!n.leida}>
            <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- rutaDeAviso() ya la resuelve -->
            <a href={rutaDeAviso(n.enlace)}>{n.texto}</a>
            <div class="muted">
              <span class="chapa {TONOS[n.gravedad]}">{GRAVEDADES[n.gravedad]}</span>
              {#if n.resuelto}<span class="chapa bien">Ya está hecho</span>{/if}
              {[
                nombres.get(n.tipo) ?? '',
                fechaHora(n.creada),
                aplazado(n) ? `vuelve el ${fechaHora(n.aplazada_hasta)}: ${n.aplazada_motivo}` : '',
                n.leida ? `leído el ${fechaHora(n.leida)}` : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
            {#if aplazando === n.id}
              <Aplazar id={n.id} hecho={() => void hacer(async () => {})} cancelar={() => (aplazando = 0)} />
            {:else}
              <div class="fila">
                {#if aplazado(n)}
                  <button class="btn sutil" type="button" onclick={() => yaMismo(n)}>Volver a tenerlo ya</button>
                {:else}
                  <button class="btn sutil" type="button" onclick={() => leida(n)}>
                    {n.leida ? 'Marcar como no leído' : 'Marcar como leído'}
                  </button>
                  {#if n.se_puede_aplazar && !n.resuelto}
                    <button class="btn sutil" type="button" onclick={() => (aplazando = n.id)}>
                      Dejar para más tarde
                    </button>
                  {/if}
                {/if}
              </div>
            {/if}
          </li>
        {/each}
      </ul>
      {#if d.paginas > 1}
        <div class="fila">
          <button class="btn" type="button" disabled={pagina <= 1} onclick={() => pagina--}>Más nuevos</button>
          <span class="muted">Página {pagina} de {d.paginas}</span>
          <button class="btn" type="button" disabled={pagina >= d.paginas} onclick={() => pagina++}>
            Más antiguos
          </button>
        </div>
      {/if}
    {/if}
  {/snippet}
</Cargando>

<h2>Cuáles salen en la campana</h2>
<p class="muted">Los que quites se guardan igual y los sigues viendo aquí. Las averías urgentes salen siempre.</p>
<div class="tipos">
  {#each tipos as t (t.tipo)}
    <label class="fila">
      <input type="checkbox" checked={t.en_campana} disabled={!t.se_puede_quitar} onchange={() => elegir(t)} />
      {t.nombre}
    </label>
  {/each}
</div>

<style>
  .lista {
    list-style: none;
    margin: 12px 0;
    padding: 0;
  }
  .lista li {
    display: grid;
    gap: 4px;
    padding: 10px 12px;
    border-bottom: 1px solid var(--border);
  }
  .lista li.nuevo > a {
    font-weight: 600;
  }
  .tipos {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
    gap: 8px;
  }
</style>
