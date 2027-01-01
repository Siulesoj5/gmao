<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha } from '#lib/ui/formato.ts';
  import Interruptor from '#lib/ui/Interruptor.svelte';
  import { contiene } from '#lib/ui/texto.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { loQueHay, type Marca, type Relacion, RELACIONES, vigente } from './marcas.ts';

  /**
   * Las marcas de las máquinas y los repuestos. Debajo, las que alguien ha escrito en una ficha y todavía no están
   * apuntadas: se apuntan con un clic, o se dice que son otra forma de escribir una que ya está.
   */
  let { alCambiar }: { alCambiar?: () => void } = $props();
  const sesion = leerSesion();
  const veProveedores = sesion.puede('proveedores.ver');
  const hoy = new Date().toLocaleDateString('sv-SE');
  let version = $state(0);
  const leidas = $derived.by(() => {
    void version;
    return api('GET', '/api/marcas');
  });
  const proveedores = veProveedores
    ? api('GET', '/api/proveedores').then((l) => l.filter((p) => p.activo))
    : Promise.resolve([]);

  type Suelta = Respuesta<'/api/marcas'>['sin_ficha'][number];
  type Fila = { proveedor_id: number; relacion: Relacion; desde: string; hasta: string };
  const VACIA = { nombre: '', nombres: '', empresa: '', pais: '', web: '', notas: '', activo: true };
  let buscar = $state('');
  /** La que se cambia; 0, una nueva; null, ninguna. */
  let abierta = $state<number | null>(null);
  let f = $state({ ...VACIA });
  let lleva = $state<Fila[]>([]);
  let juntando = $state({ quita_id: 0, motivo: '' });
  const form = new EstadoForm();

  function abrir(m: Marca | null, nombre = '') {
    abierta = m?.id ?? 0;
    f = m
      ? {
          ...{ nombre: m.nombre, nombres: m.nombres.join(', '), empresa: m.empresa, pais: m.pais, web: m.web },
          ...{ notas: m.notas, activo: m.activo === 1 },
        }
      : { ...VACIA, nombre };
    lleva = (m?.proveedores ?? []).map((p) => ({
      ...{ proveedor_id: p.proveedor_id, relacion: p.relacion, desde: p.desde ?? '', hasta: p.hasta ?? '' },
    }));
    juntando = { quita_id: 0, motivo: '' };
    form.error = '';
  }
  const cuerpo = (x: typeof f, l: readonly Fila[]) => ({
    ...{ nombre: x.nombre.trim(), empresa: x.empresa, pais: x.pais, web: x.web, notas: x.notas },
    nombres: x.nombres
      .split(',')
      .map((n) => n.trim())
      .filter(Boolean),
    proveedores: l.filter((p) => p.proveedor_id).map((p) => ({ ...p, desde: p.desde || null, hasta: p.hasta || null })),
  });
  const listo = (texto: string) => {
    avisos.ok(texto);
    abierta = null;
    version++;
    alCambiar?.();
  };
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const body = cuerpo($state.snapshot(f), $state.snapshot(lleva));
      if (abierta)
        await api('PUT', '/api/marcas/{id}', { params: { id: abierta }, body: { ...body, activo: f.activo } });
      else await api('POST', '/api/marcas', { body });
      listo('Marca guardada');
    });
  }
  function esLaMisma(s: Suelta, m: Marca) {
    abrir(m);
    f.nombres = [...m.nombres, s.nombre].join(', ');
    void form.run(async () => {
      await api('PUT', '/api/marcas/{id}', {
        params: { id: m.id },
        body: { ...cuerpo($state.snapshot(f), $state.snapshot(lleva)), activo: f.activo },
      });
      listo(`«${s.nombre}» es ahora otra forma de escribir ${m.nombre}`);
    });
  }
  function juntar() {
    const id = abierta;
    if (!id) return;
    void form.run(async () => {
      await api('POST', '/api/marcas/{id}/juntar', { params: { id }, body: $state.snapshot(juntando) });
      listo('Juntadas');
    });
  }
</script>

{#snippet formulario(todas: readonly Marca[])}
  <form class="ficha" onsubmit={guardar}>
    <div class="campos">
      <label><span>Marca</span><input required maxlength="120" bind:value={f.nombre} /></label>
      <label>
        <span>También se escribe o se llamaba</span>
        <input maxlength="600" placeholder="Separadas por comas" bind:value={f.nombres} />
      </label>
      <label>
        <span>Empresa que la fabrica</span>
        <input maxlength="160" placeholder="Si no se llama igual" bind:value={f.empresa} />
      </label>
      <label><span>País</span><input maxlength="60" bind:value={f.pais} /></label>
      <label><span>Web</span><input maxlength="200" bind:value={f.web} /></label>
      <label><span>Notas</span><input maxlength="1000" bind:value={f.notas} /></label>
    </div>
    {#if veProveedores}
      <h3>Quién la lleva</h3>
      {#each lleva as p, i (i)}
        <div class="lleva">
          <select aria-label="Proveedor {i + 1}" bind:value={p.proveedor_id} required>
            <option value={0} disabled>Elige…</option>
            {#await proveedores then ps}
              {#each ps as x (x.id)}<option value={x.id}>{x.nombre}</option>{/each}
            {/await}
          </select>
          <select aria-label="Qué hace con la marca, {i + 1}" bind:value={p.relacion}>
            {#each Object.entries(RELACIONES) as [k, v] (k)}<option value={k}>{v}</option>{/each}
          </select>
          <label><span class="muted">Desde</span><CampoFecha bind:value={p.desde} aria-label="Desde, {i + 1}" /></label>
          <label><span class="muted">Hasta</span><CampoFecha bind:value={p.hasta} aria-label="Hasta, {i + 1}" /></label>
          <button
            class="btn sutil peq"
            type="button"
            aria-label="Quitar el proveedor {i + 1}"
            onclick={() => lleva.splice(i, 1)}
          >
            Quitar
          </button>
        </div>
      {/each}
      <button
        class="btn sutil peq"
        type="button"
        onclick={() => lleva.push({ proveedor_id: 0, relacion: 'distribuidor', desde: '', hasta: '' })}
      >
        <Icono nombre="plus" tamano={14} />Añadir proveedor
      </button>
    {/if}
    {#if abierta}
      <Interruptor bind:marcado={f.activo} texto="Se ofrece al apuntar máquinas y repuestos" />
      {@const otras = todas.filter((m) => m.id !== abierta && m.sustituida_por_id === null)}
      {#if otras.length}
        <details>
          <summary>Otra marca es la misma, o ahora se llama así</summary>
          <div class="lleva">
            <select aria-label="La que se junta con esta" bind:value={juntando.quita_id}>
              <option value={0} disabled>Elige…</option>
              {#each otras as m (m.id)}<option value={m.id}>{m.nombre}</option>{/each}
            </select>
            <input aria-label="Por qué" placeholder="Por qué" maxlength="300" bind:value={juntando.motivo} />
            <button
              class="btn peq"
              type="button"
              disabled={!juntando.quita_id || !juntando.motivo.trim() || form.ocupado}
              onclick={juntar}
            >
              Juntarla con esta
            </button>
          </div>
          <p class="muted">
            Sus nombres y quien la lleva pasan a esta. Las fichas de las máquinas y los repuestos no cambian.
          </p>
        </details>
      {/if}
    {/if}
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <div class="fila">
      <button class="btn primario" disabled={form.ocupado || !f.nombre.trim()}>Guardar</button>
      <button class="btn sutil" type="button" onclick={() => (abierta = null)}>Cancelar</button>
    </div>
  </form>
{/snippet}

<Cargando promesa={leidas}>
  {#snippet children(d)}
    {@const lista = d.marcas.filter(
      (m) => m.sustituida_por_id === null && contiene([m.nombre, ...m.nombres, m.empresa].join(' '), buscar),
    )}
    <div class="cabeza">
      <input type="search" placeholder="Buscar una marca" aria-label="Buscar una marca" bind:value={buscar} />
      {#if d.puede_cambiar}
        <button class="btn" type="button" onclick={() => abrir(null)}><Icono nombre="plus" tamano={15} />Añadir</button>
      {/if}
    </div>
    {#if abierta === 0}{@render formulario(d.marcas)}{/if}
    {#if lista.length}
      <ul class="marcas">
        {#each lista as m (m.id)}
          <li class:fuera={!m.activo}>
            {#if abierta === m.id}
              {@render formulario(d.marcas)}
            {:else}
              <div class="una">
                <div>
                  <b>{m.nombre}</b>
                  {#if m.nombres.length}<span class="muted">o {m.nombres.join(', ')}</span>{/if}
                  {#if !m.activo}<span class="chapa gris">De baja</span>{/if}
                  <div class="muted">{[m.empresa, m.pais, loQueHay(m)].filter(Boolean).join(' · ')}</div>
                  {#if m.notas}<div class="muted">{m.notas}</div>{/if}
                  {#each m.proveedores as p (`${p.proveedor_id}${p.relacion}`)}
                    <div class:pasado={!vigente(p, hoy)}>
                      {RELACIONES[p.relacion]}
                      <a href={resolve('/proveedores/[id]', { id: String(p.proveedor_id) })}>{p.proveedor}</a>
                      {#if p.desde || p.hasta}
                        <span class="muted">
                          {p.desde ? `desde el ${fecha(p.desde)}` : ''}
                          {p.hasta ? `hasta el ${fecha(p.hasta)}` : ''}
                        </span>
                      {/if}
                    </div>
                  {/each}
                </div>
                {#if d.puede_cambiar}
                  <button class="btn sutil peq" type="button" aria-label="Cambiar {m.nombre}" onclick={() => abrir(m)}>
                    Cambiar
                  </button>
                {/if}
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    {:else}
      <p class="muted">{buscar.trim() ? 'Ninguna marca se llama así.' : 'Todavía no hay ninguna apuntada.'}</p>
    {/if}
    {#if d.sin_ficha.length}
      <h3>Escritas en alguna ficha y sin apuntar <span class="muted">{d.sin_ficha.length}</span></h3>
      <ul class="marcas">
        {#each d.sin_ficha.filter((s) => contiene(s.nombre, buscar)) as s (s.nombre)}
          {@const igual = d.marcas.find((m) => m.id === s.parecida?.id)}
          <li class="una">
            <div>
              <b>{s.nombre}</b>
              <div class="muted">{loQueHay(s)}</div>
            </div>
            {#if d.puede_cambiar}
              <div class="fila">
                {#if igual}
                  <button class="btn peq" type="button" disabled={form.ocupado} onclick={() => esLaMisma(s, igual)}>
                    Es {igual.nombre}
                  </button>
                {/if}
                <button class="btn sutil peq" type="button" onclick={() => abrir(null, s.nombre)}>Apuntarla</button>
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  {/snippet}
</Cargando>

<style>
  .cabeza {
    display: flex;
    gap: 10px;
    margin: 12px 0;
  }
  .cabeza input {
    flex: 1;
    min-width: 0;
  }
  .marcas {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .marcas > li {
    padding: 10px 0;
    border-top: 1px solid var(--border);
  }
  .una {
    display: flex;
    justify-content: space-between;
    align-items: start;
    gap: 12px;
  }
  .fuera,
  .pasado {
    color: var(--muted);
  }
  h3 {
    font-size: 15px;
    margin: 18px 0 8px;
  }
  .ficha {
    display: grid;
    gap: 12px;
    justify-items: start;
    padding: 14px;
    margin-bottom: 12px;
    border: 1px solid var(--border);
    border-radius: 10px;
  }
  .ficha h3 {
    margin: 4px 0 0;
  }
  .campos {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 12px;
    width: 100%;
  }
  .campos label {
    display: grid;
    gap: 4px;
    align-content: start;
  }
  .lleva {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: 8px;
  }
  .lleva label {
    display: grid;
    gap: 2px;
    width: 150px;
  }
  summary {
    cursor: pointer;
    margin-bottom: 8px;
  }
</style>
