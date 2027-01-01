<script lang="ts">
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { loQuePasa } from './ubicaciones.ts';

  /** Mover una ubicación con lo que tiene dentro, o juntarla con otra que es la misma. Se ve antes lo que cambia. */
  let {
    u,
    lista,
    alGuardar,
    alCancelar,
  }: {
    u: Respuesta<'/api/ubicaciones'>[number];
    lista: Respuesta<'/api/ubicaciones'>;
    alGuardar: () => void;
    alCancelar: () => void;
  } = $props();
  let juntar = $state(false);
  /** -1: sin elegir. */
  let destino = $state(-1);
  let motivo = $state('');
  let previa = $state.raw<Respuesta<'/api/ubicaciones/{id}/mover'> | null>(null);
  const form = new EstadoForm();
  const otras = $derived(lista.filter((x) => x.id !== u.id && x.activo));
  $effect(() => {
    const query = { destino, juntar: juntar ? 1 : 0 };
    const id = u.id;
    previa = null;
    form.error = '';
    if (destino < 0) return;
    let sigue = true;
    api('GET', '/api/ubicaciones/{id}/mover', { params: { id }, query }).then(
      (p) => sigue && (previa = p),
      (e: unknown) => sigue && (form.error = mensajeDeError(e)),
    );
    return () => (sigue = false);
  });
  function guardar(ev: SubmitEvent) {
    ev.preventDefault();
    const { sitios, maquinas } = previa!;
    void form.run(async () => {
      await api('POST', '/api/ubicaciones/{id}/mover', {
        params: { id: u.id },
        body: { destino, juntar, motivo, sitios, maquinas },
      });
      avisos.ok(juntar ? 'Juntadas' : 'Movida');
      alGuardar();
    });
  }
</script>

<form onsubmit={guardar}>
  <h3>Mover o juntar {u.nombre}</h3>
  <div class="fila" role="radiogroup" aria-label="Qué se hace">
    <label class="opcion">
      <input type="radio" name="que" checked={!juntar} onchange={() => ((juntar = false), (destino = -1))} /> Llevarla a otro
      sitio
    </label>
    <label class="opcion">
      <input type="radio" name="que" checked={juntar} onchange={() => ((juntar = true), (destino = -1))} /> Está repetida:
      juntarla con otra
    </label>
  </div>
  <label>
    {juntar ? 'Con cuál se junta' : 'Dentro de'}
    <select bind:value={destino}>
      <option value={-1}>Elige</option>
      {#if !juntar && u.padre_id !== null}<option value={0}>(en lo más alto)</option>{/if}
      {#each otras as x (x.id)}<option value={x.id}>{x.ruta}</option>{/each}
    </select>
  </label>
  {#if previa?.impide}
    <p class="error" role="alert">No se puede: {previa.impide}.</p>
  {:else if previa}
    <div class="previa">
      <p><span class="muted">Ahora:</span> {previa.antes}<br /><span class="muted">Después:</span> {previa.despues}</p>
      <ul>
        {#each loQuePasa(previa, u.nombre, juntar) as x (x)}<li>{x}</li>{/each}
      </ul>
    </div>
    <label>Por qué <input required maxlength="300" bind:value={motivo} /></label>
  {/if}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    {#if previa && !previa.impide}
      <button class="btn primario" disabled={form.ocupado}>{juntar ? 'Juntarlas' : 'Mover'}</button>
    {/if}
    <button class="btn" type="button" onclick={alCancelar}>Cancelar</button>
  </div>
</form>

<style>
  form {
    display: grid;
    gap: 12px;
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 16px;
    margin-bottom: 16px;
    max-width: 680px;
  }
  h3,
  .previa p {
    margin: 0;
  }
  label {
    display: grid;
    gap: 4px;
    font-size: 13px;
  }
  .opcion {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .opcion input {
    flex: none;
    width: 16px;
  }
  select {
    min-width: 0;
    width: 100%;
  }
  ul {
    margin: 8px 0 0;
    padding-left: 18px;
  }
</style>
