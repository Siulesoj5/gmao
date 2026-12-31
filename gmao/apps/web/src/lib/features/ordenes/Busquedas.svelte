<script lang="ts">
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { ROLES_PLURAL } from '#lib/features/usuarios/personas.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Guardar los filtros puestos con un nombre y volver a ponerlos. Quien planifica puede compartirlos; quien los abre ve
   * las órdenes que ya podía ver.
   */
  type Guardada = Respuesta<'/api/busquedas-guardadas'>[number];
  let {
    filtros,
    aplicar,
    guarda,
    comparte,
  }: { filtros: string; aplicar: (f: string) => void; guarda: boolean; comparte: boolean } = $props();

  const CON_QUIEN = ['responsable', 'tecnico', 'operador', 'administrador', 'consulta'] as const;
  let lista = $state.raw<Guardada[]>([]);
  let dialogo = $state<HTMLDialogElement>();
  let abierto = $state(false);
  let nombre = $state('');
  let para = $state('');
  const form = new EstadoForm();

  /** Los mismos filtros en el mismo orden, para saber si los puestos ya están guardados. */
  const clave = (f: string) =>
    [...new URLSearchParams(f)]
      .map((x) => x.join('='))
      .sort()
      .join('&');
  const puesta = $derived(lista.find((b) => clave(b.consulta) === clave(filtros)));

  const cargar = () =>
    api('GET', '/api/busquedas-guardadas').then(
      (l) => void (lista = l),
      () => undefined,
    );
  void cargar();

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/busquedas-guardadas', { body: { nombre: nombre.trim(), consulta: filtros, para } });
      avisos.ok('Búsqueda guardada');
      dialogo?.close();
      await cargar();
    });
  }
  function quitar(b: Guardada) {
    void form.run(async () => {
      await api('DELETE', '/api/busquedas-guardadas/{id}', { params: { id: b.id } });
      const { nombre, consulta, para } = b;
      const otraVez = () => api('POST', '/api/busquedas-guardadas', { body: { nombre, consulta, para } });
      // Una de otra persona no se puede devolver a su nombre.
      if (b.mia) avisos.hecho('Búsqueda borrada', otraVez, () => void cargar());
      else avisos.ok('Búsqueda borrada');
      await cargar();
    });
  }
  function abrir() {
    nombre = para = form.error = '';
    abierto = true;
    dialogo?.showModal();
  }
  const rotulo = (b: Guardada) => (b.mia ? `${b.nombre}${b.para ? ' (compartida)' : ''}` : `${b.nombre} (de ${b.de})`);
</script>

{#if lista.length}
  <select
    aria-label="Búsquedas guardadas"
    value={puesta?.id ?? 0}
    onchange={(e) => aplicar(lista.find((b) => b.id === Number(e.currentTarget.value))?.consulta ?? '')}
  >
    <option value={0}>Búsquedas guardadas</option>
    {#each lista as b (b.id)}<option value={b.id}>{rotulo(b)}</option>{/each}
  </select>
{/if}
{#if puesta?.se_quita}
  <button class="btn sutil" type="button" disabled={form.ocupado} onclick={() => puesta && quitar(puesta)}>
    Borrar «{puesta.nombre}»
  </button>
{:else if guarda && filtros && !puesta}
  <button class="btn" type="button" onclick={abrir}><Icono nombre="plus" tamano={14} />Guardar búsqueda</button>
{/if}

<dialog bind:this={dialogo} aria-labelledby="guardar-busqueda" onclose={() => (abierto = false)}>
  {#if abierto}
    <form onsubmit={guardar}>
      <h2 id="guardar-busqueda">Guardar esta búsqueda</h2>
      <label class="campo">
        <span>Nombre</span>
        <input required maxlength="60" placeholder="Urgentes de la prensa" bind:value={nombre} />
      </label>
      {#if comparte}
        <label class="campo">
          <span>Quién la ve</span>
          <select bind:value={para}>
            <option value="">Solo yo</option>
            <option value="todos">Toda la organización</option>
            {#each CON_QUIEN as r (r)}<option value={r}>{ROLES_PLURAL[r]}</option>{/each}
          </select>
          <small class="muted">Se comparten los filtros. Cada persona ve las órdenes que ya podía ver.</small>
        </label>
      {/if}
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      <div class="fila">
        <button class="btn" type="button" onclick={() => dialogo?.close()}>Cancelar</button>
        <button class="btn primario" disabled={form.ocupado}>Guardar</button>
      </div>
    </form>
  {/if}
</dialog>

<style>
  dialog {
    width: min(460px, calc(100vw - 32px));
    padding: 20px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--hoja);
    color: var(--text);
    box-shadow: var(--shadow-lg);
  }
  dialog::backdrop {
    background: rgb(15 23 42 / 0.45);
  }
  form {
    display: grid;
    gap: 14px;
  }
  h2 {
    margin: 0;
  }
  .fila {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
</style>
