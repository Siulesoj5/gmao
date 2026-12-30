<script lang="ts">
  import { api, mensajeDeError } from '#lib/api/client.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Quién no está unos días. Mientras, sus avisos llegan también a quien le sustituye. */
  let version = $state(0);
  const lista = $derived.by(() => {
    void version;
    return api('GET', '/api/ausencias');
  });
  const personas = api('GET', '/api/asignables').catch(() => []);
  const hoy = new Date().toISOString().slice(0, 10);
  let usuario_id = $state<number | null>(null);
  let suplente_id = $state<number | null>(null);
  let desde = $state(hoy);
  let hasta = $state('');
  const form = new EstadoForm();

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/ausencias', { body: { usuario_id: usuario_id!, suplente_id, desde, hasta } });
      avisos.ok('Apuntado');
      usuario_id = suplente_id = null;
      hasta = '';
      version++;
    });
  }

  async function quitar(id: number) {
    try {
      await api('DELETE', '/api/ausencias/{id}', { params: { id } });
      avisos.ok('Quitado');
      version++;
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }
</script>

<h1>Ausencias</h1>
<p>
  Mientras alguien no está, los avisos de sus órdenes y de sus acciones llegan también a quien le sustituye. Sus órdenes
  no cambian de manos solas, y quien le sustituye no gana permisos.
</p>

<Cargando promesa={lista}>
  {#snippet children(xs)}
    {#if xs.length}
      <ul>
        {#each xs as x (x.id)}
          <li>
            <div>
              <strong>{x.persona}</strong>
              {x.desde <= hoy ? 'no está' : 'no estará'}
              {x.desde === x.hasta ? `el ${fecha(x.desde)}` : `del ${fecha(x.desde)} al ${fecha(x.hasta)}`}
              <br />
              <span class="muted">
                {x.suplente ? `Le sustituye ${x.suplente}` : 'Nadie le sustituye'}{x.ordenes_abiertas
                  ? ` · tiene ${x.ordenes_abiertas} ${x.ordenes_abiertas === 1 ? 'orden' : 'órdenes'} sin terminar`
                  : ''}
              </span>
            </div>
            <button
              class="btn"
              type="button"
              aria-label="Quitar la ausencia de {x.persona}"
              onclick={() => quitar(x.id)}
            >
              Quitar
            </button>
          </li>
        {/each}
      </ul>
    {:else}<p class="muted">No consta que falte nadie.</p>{/if}
  {/snippet}
</Cargando>

<h2>Apuntar una ausencia</h2>
<form class="formulario" onsubmit={guardar}>
  {#await personas then ps}
    <label class="campo">
      Quién no va a estar
      <select required bind:value={usuario_id}>
        <option value={null}>Elige…</option>
        {#each ps as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
      </select>
    </label>
    <label class="campo">Primer día <CampoFecha required bind:value={desde} /></label>
    <label class="campo">Último día <CampoFecha required min={desde} bind:value={hasta} /></label>
    <label class="campo">
      Quién le sustituye
      <select bind:value={suplente_id}>
        <option value={null}>Nadie</option>
        {#each ps.filter((p) => p.id !== usuario_id) as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
      </select>
    </label>
  {/await}
  <p class="muted">No hace falta decir por qué falta.</p>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div><button class="btn primario" disabled={form.ocupado}>Apuntar</button></div>
</form>

<style>
  ul {
    list-style: none;
    padding: 0;
    max-width: 720px;
  }
  li {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    padding: 12px 0;
    border-bottom: 1px solid var(--border);
  }
  form {
    max-width: 480px;
  }
</style>
