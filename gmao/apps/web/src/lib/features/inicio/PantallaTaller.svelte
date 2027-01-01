<script lang="ts">
  import { ESTADOS } from '#lib/features/ordenes/etiquetas.ts';
  import { BLOQUES_PANTALLA, haceCuanto, type VistaPantalla } from './pantalla.ts';

  /** Lo que se ve en la pantalla del taller: letra grande, sin botones, y se pone al día sola. */
  let {
    codigo,
    fetcher = (...a) => fetch(...a),
    cadaMs = 60_000,
  }: { codigo: string; fetcher?: typeof fetch; cadaMs?: number } = $props();
  let d = $state.raw<VistaPantalla | null>(null);
  let error = $state('');
  let reloj = $state(new Date());
  /** Cuándo llegó lo que se ve. */
  let visto = $state(new Date());
  let sinConexion = $state(false);
  /** Cada seis horas se vuelve a abrir entera, para coger las versiones nuevas del programa. */
  const VECES = 360;
  let veces = 0;

  async function pedir() {
    try {
      const r = await fetcher('/api/pantalla', { headers: { authorization: `Bearer ${codigo}` }, cache: 'no-store' });
      if (r.status === 401) {
        d = null;
        error = ((await r.json()) as { error: string }).error;
        return;
      }
      if (!r.ok) throw new Error(String(r.status));
      d = (await r.json()) as VistaPantalla;
      [visto, error, sinConexion] = [new Date(), '', false];
      if (++veces >= VECES) location.reload();
    } catch {
      // Se sigue viendo lo último, con la hora que tiene.
      sinConexion = true;
    }
  }
  $effect(() => {
    void pedir();
    const datos = setInterval(() => void pedir(), cadaMs);
    const hora = setInterval(() => (reloj = new Date()), 5000);
    return () => {
      clearInterval(datos);
      clearInterval(hora);
    };
  });
  const enHora = (x: Date) => x.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  const estado = (e: string) => (ESTADOS as Record<string, string>)[e] ?? e;
  const dia = $derived(reloj.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }));
</script>

<main>
  {#if d}
    {@const v = d}
    <header>
      <div>
        <h1>{v.nombre}</h1>
        <p class="muted">{v.organizacion}</p>
      </div>
      <p class="hora"><b>{enHora(reloj)}</b><span class="muted">{dia}</span></p>
    </header>
    {#if sinConexion}<p class="corte" role="alert">Sin conexión. Esto es de las {enHora(visto)}.</p>{/if}
    <div class="bloques">
      {#each v.bloques as b (b)}
        {#if b === 'cifras' && v.cifras}
          <dl>
            <div class:mal={v.cifras.paradas > 0}>
              <dt>Máquinas paradas</dt>
              <dd>{v.cifras.paradas}<small>de {v.cifras.maquinas}</small></dd>
            </div>
            <div>
              <dt>Trabajos abiertos</dt>
              <dd>{v.cifras.abiertas}</dd>
            </div>
            <div class:mal={v.cifras.atrasadas > 0}>
              <dt>Atrasados</dt>
              <dd>{v.cifras.atrasadas}</dd>
            </div>
            <div>
              <dt>Hechos esta semana</dt>
              <dd>{v.cifras.terminadas}</dd>
            </div>
          </dl>
        {:else if b === 'paradas'}
          <section>
            <h2>{BLOQUES_PANTALLA.paradas.nombre}</h2>
            <ul>
              {#each v.paradas as m (m.codigo)}
                <li>
                  <span>
                    <b>{m.codigo}</b>
                    {m.nombre}
                    {#if m.ubicacion}<small>{m.ubicacion}</small>{/if}
                  </span>
                  <span class="lado">{haceCuanto(m.desde, v.ahora)}</span>
                </li>
              {:else}<li class="muted">Ninguna</li>{/each}
            </ul>
          </section>
        {:else if b === 'averias' || b === 'hoy'}
          <section>
            <h2>{BLOQUES_PANTALLA[b].nombre}</h2>
            <ul>
              {#each v[b] as o (o.id)}
                <li>
                  <span>
                    <b>{o.codigo}</b>
                    {o.nombre}
                    <small>
                      Orden {o.id} · {estado(o.estado)}
                      {#if b === 'hoy' && (o.fecha_programada ?? '').slice(0, 10) < v.ahora.slice(0, 10)}· Atrasada{/if}
                    </small>
                  </span>
                  <span class="lado">
                    {#if o.prioridad === 1}<span class="chapa alerta">Urgente</span>{/if}
                    {#if b === 'averias'}{haceCuanto(o.desde, v.ahora)}{/if}
                  </span>
                </li>
              {:else}<li class="muted">Nada</li>{/each}
            </ul>
          </section>
        {/if}
      {/each}
    </div>
  {:else if error}
    <p class="aviso" role="alert">{error}</p>
  {:else}
    <p class="aviso" role="status">{sinConexion ? 'Sin conexión. Se vuelve a intentar sola.' : 'Cargando…'}</p>
  {/if}
</main>

<style>
  main {
    min-height: 100vh;
    padding: clamp(16px, 2.5vw, 48px);
    font-size: clamp(16px, 1.35vw, 30px);
  }
  header {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: flex-start;
    gap: 0.5em 2em;
    margin-bottom: 1.2em;
  }
  h1 {
    font-size: 2em;
    margin: 0;
  }
  header p {
    margin: 0;
  }
  .hora {
    display: grid;
    text-align: right;
  }
  .hora b {
    font-size: 2em;
    line-height: 1.2;
    font-variant-numeric: tabular-nums;
  }
  .bloques {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 19em), 1fr));
    gap: 1.6em 2.4em;
  }
  dl {
    grid-column: 1 / -1;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(9em, 1fr));
    gap: 1em;
    margin: 0;
    padding: 1em 0;
    border-block: 1px solid var(--border);
  }
  dt {
    color: var(--muted);
  }
  dd {
    margin: 0;
    font-size: 3em;
    font-weight: 700;
    line-height: 1.1;
    font-variant-numeric: tabular-nums;
  }
  dd small {
    margin-left: 0.5em;
    font-size: 0.33em;
    font-weight: 400;
    color: var(--muted);
  }
  .mal dd {
    color: var(--danger);
  }
  h2 {
    font-size: 1.25em;
    margin: 0 0 0.3em;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    display: flex;
    justify-content: space-between;
    gap: 1em;
    padding: 0.55em 0;
    border-bottom: 1px solid var(--border);
  }
  li small {
    display: block;
    color: var(--muted);
    font-size: 0.8em;
  }
  .lado {
    display: flex;
    align-items: center;
    gap: 0.6em;
    white-space: nowrap;
  }
  .lado .chapa {
    font-size: 0.8em;
  }
  .corte {
    color: var(--warn);
    font-weight: 600;
  }
  .aviso {
    margin-top: 30vh;
    text-align: center;
    font-size: 1.3em;
  }
</style>
