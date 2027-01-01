<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { estadoPapel } from './papeles.ts';

  /** Los papeles de un proveedor y de la gente suya que viene, y si están en regla. */
  let { proveedor }: { proveedor: number } = $props();
  type Datos = Respuesta<'/api/papeles/de/{id}'>;
  type Papel = Datos['papeles'][number];
  let version = $state(0);
  const datos = $derived((void version, api('GET', '/api/papeles/de/{id}', { params: { id: proveedor } })));
  const hoy = fechaLocal();

  type Abierto =
    | { que: 'papel'; persona: number | null }
    | { que: 'persona' }
    | { que: 'no_vale'; id: number }
    | { que: 'permiso'; id: number; autorizada: boolean }
    | { que: 'borrar'; id: number };
  let abierto = $state<Abierto | null>(null);
  let tipo = $state(0);
  let emisor = $state('');
  let referencia = $state('');
  let hasta = $state('');
  let nombre = $state('');
  let cometido = $state('');
  let motivo = $state('');
  const form = new EstadoForm();
  function abrir(x: Abierto | null) {
    [abierto, tipo, emisor, referencia, hasta, nombre, cometido, motivo] = [x, 0, '', '', '', '', '', ''];
    form.error = '';
  }
  const hacer = (f: () => Promise<unknown>) =>
    form.run(async () => {
      await f();
      avisos.ok('Guardado');
      abrir(null);
      version++;
    });
  const revisar = (id: number, vale: boolean, por = '') =>
    hacer(() => api('POST', '/api/papeles/{id}/revision', { params: { id }, body: { vale, motivo: por } }));
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    const x = abierto;
    if (!x) return;
    if (x.que === 'no_vale') return void revisar(x.id, false, motivo.trim());
    void hacer(() => {
      if (x.que === 'papel')
        return api('POST', '/api/papeles', {
          body: {
            ...{ proveedor_id: proveedor, persona_id: x.persona, tipo_id: tipo },
            ...{ emisor: emisor.trim(), referencia: referencia.trim(), hasta: hasta || null },
          },
        });
      if (x.que === 'persona')
        return api('POST', '/api/papeles/personas', {
          body: { proveedor_id: proveedor, nombre: nombre.trim(), cometido: cometido.trim() },
        });
      if (x.que === 'permiso')
        return api('POST', '/api/papeles/personas/{id}/permiso', {
          params: { id: x.id },
          body: { autorizada: x.autorizada, motivo: motivo.trim() },
        });
      return api('DELETE', '/api/papeles/personas/{id}', { params: { id: x.id } });
    });
  }
  const aqui = (x: Abierto) => abierto?.que === x.que && JSON.stringify(abierto) === JSON.stringify(x);
</script>

{#await datos then d}
  {#if d.tipos.length || d.papeles.length || d.personas.length}
    <h2>Papeles en regla</h2>
    <p>
      {#if d.faltan.length}<span class="chapa alerta">Falta: {d.faltan.join(', ')}</span>
      {:else}<span class="chapa bien">La empresa tiene todo lo obligatorio</span>{/if}
    </p>
    {@render lista(d, null)}
    {#if d.puede && d.tipos.some((t) => t.de === 'empresa')}
      {@render anadir(d, null)}
    {/if}

    <h3>Quién puede venir</h3>
    {#each d.personas as p (p.id)}
      <div class="una">
        <p>
          <strong>{p.nombre}</strong>{p.cometido ? `, ${p.cometido}` : ''}
          {#if !p.autorizada}<span class="chapa alerta">No puede venir</span>
          {:else if p.faltan.length}<span class="chapa aviso">Falta: {p.faltan.join(', ')}</span>
          {:else}<span class="chapa bien">En regla</span>{/if}
          {#if p.motivo}<span class="muted">{p.motivo}</span>{/if}
        </p>
        {@render lista(d, p.id)}
        {#if d.puede}
          <div class="fila">
            {#if d.tipos.some((t) => t.de === 'persona')}{@render anadir(d, p.id)}{/if}
            {#if !abierto}
              <button
                class="btn sutil"
                type="button"
                onclick={() => abrir({ que: 'permiso', id: p.id, autorizada: !p.autorizada })}
              >
                {p.autorizada ? 'Ya no puede venir' : 'Puede volver a venir'}
              </button>
              <button class="btn sutil" type="button" onclick={() => abrir({ que: 'borrar', id: p.id })}>Borrar</button>
            {/if}
          </div>
          {#if aqui({ que: 'permiso', id: p.id, autorizada: !p.autorizada })}{@render porque('Por qué')}{/if}
          {#if aqui({ que: 'borrar', id: p.id })}
            <form class="formulario" onsubmit={guardar}>
              <p>Se borra a {p.nombre} con todos sus papeles. No se puede deshacer.</p>
              {@render botones('Borrar')}
            </form>
          {/if}
        {/if}
      </div>
    {:else}
      <p class="muted">Nadie apuntado.</p>
    {/each}
    {#if d.puede && !abierto}
      <button class="btn" type="button" onclick={() => abrir({ que: 'persona' })}>Apuntar a alguien</button>
    {/if}
    {#if abierto?.que === 'persona'}
      <form class="formulario" onsubmit={guardar}>
        <label>Nombre <input required maxlength="120" bind:value={nombre} /></label>
        <label>A qué viene <input maxlength="120" placeholder="Electricista" bind:value={cometido} /></label>
        <p class="muted">Solo el nombre. No apuntes su DNI ni nada de su salud.</p>
        {@render botones('Guardar')}
      </form>
    {/if}
    {#if form.error && !abierto}<p class="error" role="alert">{form.error}</p>{/if}
    <p class="muted"><a href={resolve('/proveedores/papeles')}>Qué papeles se piden</a></p>
  {/if}
{/await}

{#snippet lista(d: Datos, persona: number | null)}
  {@const suyos = d.papeles.filter((x: Papel) => x.persona_id === persona)}
  {#if suyos.length}
    <ul>
      {#each suyos as x (x.id)}
        {@const e = estadoPapel(x, hoy)}
        <li>
          {x.tipo} <span class="chapa {e.tono}">{e.nombre}</span>
          <span class="muted">
            {[
              x.hasta ? `hasta el ${fecha(x.hasta)}` : 'sin fecha de caducidad',
              x.emisor,
              x.referencia,
              x.motivo,
              x.revisado_por ? `lo miró ${x.revisado_por}` : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
          {#if d.puede && !abierto}
            {#if x.estado === 'por_revisar'}
              <button class="btn" type="button" disabled={form.ocupado} onclick={() => revisar(x.id, true)}>
                Vale
              </button>
            {/if}
            {#if x.estado !== 'no_vale'}
              <button class="btn sutil" type="button" onclick={() => abrir({ que: 'no_vale', id: x.id })}>
                No vale
              </button>
            {/if}
          {/if}
          {#if aqui({ que: 'no_vale', id: x.id })}{@render porque('Por qué no vale')}{/if}
        </li>
      {/each}
    </ul>
  {/if}
{/snippet}

{#snippet anadir(d: Datos, persona: number | null)}
  {#if !abierto}
    <button class="btn" type="button" onclick={() => abrir({ que: 'papel', persona })}>Apuntar un papel</button>
  {:else if aqui({ que: 'papel', persona })}
    <form class="formulario" onsubmit={guardar}>
      <label>
        Qué papel es
        <select required bind:value={tipo}>
          <option value={0} disabled>Elige…</option>
          {#each d.tipos.filter((t) => t.de === (persona ? 'persona' : 'empresa')) as t (t.id)}
            <option value={t.id}>{t.nombre}{t.obligatorio ? '' : ' (no obligatorio)'}</option>
          {/each}
        </select>
      </label>
      <label>Hasta cuándo vale <CampoFecha bind:value={hasta} /></label>
      <label>Quién lo da <input maxlength="160" bind:value={emisor} /></label>
      <label>Número o dónde está guardado <input maxlength="200" bind:value={referencia} /></label>
      <p class="muted">No cuenta hasta que alguien lo mire y diga que vale.</p>
      {@render botones('Guardar')}
    </form>
  {/if}
{/snippet}

{#snippet porque(pregunta: string)}
  <form class="formulario" onsubmit={guardar}>
    <label>{pregunta} <input required maxlength="300" bind:value={motivo} /></label>
    {@render botones('Guardar')}
  </form>
{/snippet}

{#snippet botones(texto: string)}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>{texto}</button>
    <button class="btn sutil" type="button" onclick={() => abrir(null)}>Cancelar</button>
  </div>
{/snippet}

<style>
  form {
    display: grid;
    gap: 12px;
    margin: 12px 0;
  }
  form label {
    display: grid;
    gap: 4px;
  }
  .fila {
    flex-wrap: wrap;
  }
  .una + .btn {
    margin-top: 12px;
  }
  .una + .una {
    margin-top: 12px;
    padding-top: 12px;
    border-top: 1px solid var(--border);
  }
  ul {
    padding-left: 20px;
  }
  li + li {
    margin-top: 6px;
  }
</style>
