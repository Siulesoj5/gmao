<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { api, type Esquema } from '#lib/api/client.ts';
  import { type Codigo, direccionPropia, type Leido, POR, TIPOS, unico } from '#lib/features/almacen/codigos.ts';
  import SelectorRepuesto from '#lib/features/almacen/SelectorRepuesto.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Leer un código con un lector de mano, que escribe y pulsa Intro, o escribirlo. Se abre lo que sea; si es de varias
   * cosas se elige, y si no es de nada se le puede poner a un repuesto.
   */
  const gestiona = leerSesion().puede('almacen.gestionar');
  let codigo = $state('');
  let buscado = $state('');
  let leido = $state.raw<Leido | null>(null);
  let lista = $state.raw<Esquema<'Repuesto'>[]>([]);
  let repuesto = $state(0);
  let tipo = $state<Codigo['tipo']>('barras');
  const form = new EstadoForm();

  const rutaRepuesto = (id: number) => resolve('/almacen/[id]', { id: String(id) });
  const rutaHueco = (h: { almacen_id: number; hueco: string }) =>
    `${resolve('/almacen/hueco')}?almacen=${h.almacen_id}&hueco=${encodeURIComponent(h.hueco)}`;
  const rutaMaquina = (id: number) => resolve('/activos/[id]', { id: String(id) });
  // eslint-disable-next-line svelte/no-navigation-without-resolve -- las rutas salen de resolve() o son de esta web
  const abrir = (ruta: string) => goto(ruta);

  function leer(e: SubmitEvent) {
    e.preventDefault();
    const texto = codigo.trim();
    if (!texto) return;
    leido = null;
    void form.run(async () => {
      const propia = direccionPropia(texto, location.origin);
      if (propia) return void (await abrir(propia));
      const l = await api('GET', '/api/almacen/leer', { query: { codigo: texto } });
      const [r, h, m] = [l.repuestos[0], l.huecos[0], l.maquinas[0]];
      if (unico(l)) return void (await abrir(r ? rutaRepuesto(r.id) : h ? rutaHueco(h) : rutaMaquina(m!.id)));
      buscado = texto;
      codigo = '';
      leido = l;
      if (gestiona && !r && !lista.length) lista = await api('GET', '/api/almacen/repuestos');
    });
  }
  function poner(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const params = { id: repuesto };
      const ya = await api('GET', '/api/almacen/repuestos/{id}/codigos', { params });
      await api('PUT', '/api/almacen/repuestos/{id}/codigos', {
        params,
        body: {
          codigos: [...ya.map((x) => ({ codigo: x.codigo, tipo: x.tipo, nota: x.nota })), { codigo: buscado, tipo }],
        },
      });
      avisos.ok('Código puesto');
      await abrir(rutaRepuesto(repuesto));
    });
  }
</script>

<h1>Leer un código</h1>
<p class="muted">
  Pasa el lector por la etiqueta o el envase, o escribe el código. Sirve el de un repuesto, un lote, un hueco o una
  máquina. Las etiquetas con QR también se abren con la cámara del móvil.
</p>
<form class="fila leer" onsubmit={leer}>
  <!-- svelte-ignore a11y_autofocus -->
  <input aria-label="Código" placeholder="Código" maxlength="400" autocomplete="off" autofocus bind:value={codigo} />
  <button class="btn primario" disabled={form.ocupado}>Buscar</button>
</form>
{#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
{#if leido}
  {@const hay = leido.repuestos.length + leido.huecos.length + leido.maquinas.length}
  <section aria-live="polite">
    {#if hay}
      <h2>{buscado} es de {hay} cosas. ¿Cuál buscas?</h2>
      <ul>
        {#each leido.repuestos as r (r.id)}
          <li>
            <a href={resolve('/almacen/[id]', { id: String(r.id) })}>{r.codigo} · {r.descripcion}</a>
            <span class="muted">{POR[r.por]}{r.activo ? '' : '. De baja'}</span>
          </li>
        {/each}
        {#each leido.huecos as h (h.almacen_id)}
          <li>
            <a href="{resolve('/almacen/hueco')}?almacen={h.almacen_id}&hueco={encodeURIComponent(h.hueco)}">
              Hueco {h.hueco}
            </a> <span class="muted">{h.almacen}</span>
          </li>
        {/each}
        {#each leido.maquinas as m (m.id)}
          <li>
            <a href={resolve('/activos/[id]', { id: String(m.id) })}>{m.codigo} · {m.nombre}</a>
            <span class="muted">Máquina</span>
          </li>
        {/each}
      </ul>
    {:else}
      <h2>{buscado} no es de nada</h2>
      {#if gestiona}
        <p>Si es de un repuesto que ya tienes, dilo y la próxima vez saldrá solo.</p>
        <form class="poner" onsubmit={poner}>
          <SelectorRepuesto bind:valor={repuesto} bind:lista />
          <select aria-label="Qué código es" bind:value={tipo}>
            {#each Object.entries(TIPOS) as [k, v] (k)}<option value={k}>{v}</option>{/each}
          </select>
          <button class="btn primario" disabled={form.ocupado || !repuesto}>Ponérselo</button>
        </form>
      {/if}
    {/if}
  </section>
{/if}

<style>
  .leer {
    max-width: 520px;
  }
  .leer input {
    flex: 1;
    min-width: 0;
    font-size: 18px;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    padding: 10px 0;
    border-bottom: 1px solid var(--border);
  }
  li .muted {
    display: block;
  }
  .poner {
    display: grid;
    gap: 10px;
    max-width: 420px;
    justify-items: start;
  }
</style>
