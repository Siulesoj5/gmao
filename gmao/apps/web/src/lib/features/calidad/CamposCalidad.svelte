<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import type { Campo, Tipo } from './vista.ts';

  /** Qué datos propios se piden en las no conformidades, en todas o en las de un tipo. */
  let { tipos, puede }: { tipos: readonly Tipo[]; puede: boolean } = $props();
  const CLASES = {
    texto: 'Un texto',
    numero: 'Un número',
    fecha: 'Una fecha',
    lista: 'Una opción de una lista',
    si_no: 'Sí o no',
  } as const;
  const CUANDO = {
    nunca: 'Puede faltar',
    apuntar: 'No puede faltar al apuntarla',
    cerrar: 'No puede faltar para cerrarla',
  } as const;
  const nombreTipo = (id: number) => tipos.find((t) => t.id === id)?.versiones[0]!.nombre ?? '';
  let vez = $state(0);
  const lista = $derived((void vez, api('GET', '/api/campos-calidad')));
  const form = new EstadoForm();
  let abierto = $state(false);
  let cual = $state<Campo | null>(null);
  let nombre = $state('');
  let clase = $state<Campo['clase']>('texto');
  let opciones = $state('');
  let tipo = $state(0);
  let cuando = $state<Campo['cuando']>('nunca');
  function abrir(k: Campo | null) {
    cual = k;
    [nombre, clase, opciones] = [k?.nombre ?? '', k?.clase ?? 'texto', k?.opciones.join('\n') ?? ''];
    [tipo, cuando] = [k?.tipo_id ?? 0, k?.cuando ?? 'nunca'];
    form.error = '';
    abierto = true;
  }
  const guardar = (que: () => Promise<unknown>, dicho: string) =>
    form.run(async () => {
      await que();
      avisos.ok(dicho);
      abierto = false;
      vez++;
    });
  function enviar(e: SubmitEvent) {
    e.preventDefault();
    const k = cual;
    const lineas = opciones
      .split('\n')
      .map((x) => x.trim())
      .filter(Boolean);
    const body = { nombre: nombre.trim(), cuando, ...(clase === 'lista' ? { opciones: lineas } : {}) };
    void guardar(
      () =>
        k
          ? api('PUT', '/api/campos-calidad/{id}', { params: { id: k.id }, body })
          : api('POST', '/api/campos-calidad', { body: { ...body, clase, tipo_id: tipo || null } }),
      'Guardado',
    );
  }
  const pedir = (k: Campo, retirado: boolean) =>
    guardar(
      () =>
        api('PUT', '/api/campos-calidad/{id}', {
          params: { id: k.id },
          body: { nombre: k.nombre, opciones: k.opciones, cuando: k.cuando, retirado },
        }),
      retirado ? 'Ya no se pide. Lo que había apuntado se sigue viendo' : 'Se vuelve a pedir',
    );
</script>

<h2>Datos propios</h2>
<p class="muted">Lo que quieras pedir de más, como el lote o el número de albarán. Lo ya apuntado no cambia.</p>
{#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
{#if abierto}
  <form class="formulario" onsubmit={enviar}>
    <label class="campo">
      <span><Icono nombre="pencil" tamano={16} />Cómo se llama</span>
      <input required maxlength="60" bind:value={nombre} />
    </label>
    {#if !cual}
      <label class="campo">
        <span><Icono nombre="shapes" tamano={16} />Qué es</span>
        <select bind:value={clase}>
          {#each Object.entries(CLASES) as [v, n] (v)}<option value={v}>{n}</option>{/each}
        </select>
      </label>
      <label class="campo">
        <span><Icono nombre="tag" tamano={16} />En cuáles</span>
        <select bind:value={tipo}>
          <option value={0}>En todas</option>
          {#each tipos.filter((t) => t.activo) as t (t.id)}
            <option value={t.id}>Solo en «{t.versiones[0]!.nombre}»</option>
          {/each}
        </select>
      </label>
    {/if}
    {#if clase === 'lista'}
      <label class="campo">
        <span><Icono nombre="list-checks" tamano={16} />Opciones, una en cada línea</span>
        <textarea required rows="4" bind:value={opciones}></textarea>
      </label>
    {/if}
    <label class="campo">
      <span><Icono nombre="circle-alert" tamano={16} />Hace falta</span>
      <select bind:value={cuando}>
        {#each Object.entries(CUANDO) as [v, n] (v)}<option value={v}>{n}</option>{/each}
      </select>
    </label>
    <div class="fila">
      <button class="btn primario" disabled={form.ocupado}>Guardar</button>
      <button class="btn sutil" type="button" onclick={() => (abierto = false)}>Cancelar</button>
    </div>
  </form>
{:else}
  <Cargando promesa={lista}>
    {#snippet children(l)}
      {#if l.length}
        <ul>
          {#each l as k (k.id)}
            <li>
              <b>{k.nombre}</b>
              {#if k.retirado}<span class="chapa gris">Ya no se pide</span>{/if}
              <span class="muted">
                {CLASES[k.clase]}{k.clase === 'lista' ? `: ${k.opciones.join(', ')}` : ''}.
                {k.tipo_id ? `Solo en «${nombreTipo(k.tipo_id)}»` : 'En todas'}. {CUANDO[k.cuando]}.
              </span>
              {#if puede}
                {#if !k.retirado}
                  <button class="btn sutil" type="button" onclick={() => abrir(k)}>Cambiar</button>
                {/if}
                <button
                  class="btn sutil"
                  type="button"
                  disabled={form.ocupado}
                  onclick={() => void pedir(k, !k.retirado)}
                >
                  {k.retirado ? 'Volver a pedirlo' : 'Dejar de pedirlo'}
                </button>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
    {/snippet}
  </Cargando>
  {#if puede}
    <button class="btn" type="button" onclick={() => abrir(null)}>
      <Icono nombre="plus" tamano={15} />Pedir un dato
    </button>
  {/if}
{/if}

<style>
  h2 {
    margin-top: 28px;
  }
  form {
    max-width: 760px;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 0 0 12px;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 10px;
    padding: 8px 0;
    border-bottom: 1px solid var(--border);
  }
</style>
