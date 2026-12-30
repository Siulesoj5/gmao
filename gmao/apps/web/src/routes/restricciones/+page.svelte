<script lang="ts">
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import { nombrePermiso, PERMISOS } from '#lib/features/organizaciones/vista.ts';
  import { restricciones } from '#lib/features/restricciones/mias.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Restricciones por campo de la organización en la que se trabaja: qué permiso hace falta para ver o para cambiar
   * un campo concreto. Valen aquí y en las organizaciones de debajo, salvo que una ponga la suya. Quien no puede verlo
   * lo recibe vacío en todas partes (fichas, listas, datos y búsqueda); quien no puede cambiarlo cambia lo demás.
   */
  type Campo = Respuesta<'/api/restricciones'>['campos'][number];
  type Permiso = NonNullable<Campo['ver']>;
  let campos = $state<Campo[]>([]);
  let error = $state('');
  const cargar = async () => {
    try {
      campos = (await api('GET', '/api/restricciones')).campos;
      error = '';
    } catch (e) {
      error = mensajeDeError(e);
    }
  };
  void cargar();
  const CENTRALES = ['catalogos.gestionar', 'ajustes.gestionar', 'derechos.gestionar'];
  const opciones = Object.keys(PERMISOS).filter((p) => !CENTRALES.includes(p)) as Permiso[];

  let editando = $state<{ c: Campo; ver: Permiso | ''; cambiar: Permiso | ''; motivo: string } | null>(null);
  const editar = (c: Campo) => (editando = { c, ver: c.ver ?? '', cambiar: c.cambiar ?? '', motivo: '' });

  async function guardar(e: SubmitEvent) {
    e.preventDefault();
    if (!editando) return;
    const { c, ver, cambiar, motivo } = editando;
    try {
      await api('PUT', '/api/restricciones/{recurso}/{campo}', {
        params: { recurso: c.recurso, campo: c.campo },
        body: { ver: ver || null, cambiar: cambiar || null, motivo: motivo.trim() },
      });
      avisos.ok('Restricción guardada');
      editando = null;
      restricciones.olvidar();
      await cargar();
    } catch (er) {
      avisos.error(mensajeDeError(er));
    }
  }
  async function quitar(c: Campo) {
    try {
      await api('DELETE', '/api/restricciones/{recurso}/{campo}', { params: { recurso: c.recurso, campo: c.campo } });
      avisos.ok('Restricción quitada');
      restricciones.olvidar();
      await cargar();
    } catch (er) {
      avisos.error(mensajeDeError(er));
    }
  }
</script>

<h1>Restricciones por campo</h1>
<p class="muted">
  Qué permiso hace falta para ver o para cambiar un dato concreto, además del que da la pantalla. Vale en esta
  organización y en las de debajo. Quien no puede verlo lo recibe vacío en las fichas, las listas, los datos y la
  búsqueda; quien no puede cambiarlo puede cambiar lo demás de la ficha.
</p>
{#if error}<p class="error" role="alert">{error}</p>{/if}

<table class="tabla">
  <thead><tr><th>Campo</th><th>Para verlo</th><th>Para cambiarlo</th><th>Motivo</th><th></th></tr></thead>
  <tbody>
    {#each campos as c (c.recurso + c.campo)}
      <tr>
        <td>
          {c.nombre}
          {#if c.heredada}<span class="chapa violeta" title="Se cambia allí">De {c.organizacion}</span>{/if}
        </td>
        <td>{c.ver ? nombrePermiso(c.ver) : '—'}</td>
        <td>{c.cambiar ? nombrePermiso(c.cambiar) : '—'}</td>
        <td class="muted">{c.motivo}</td>
        <td class="acciones">
          <button class="btn sutil peq" onclick={() => editar(c)}>
            {c.organizacion_id && !c.heredada ? 'Cambiar' : c.heredada ? 'Poner otra aquí' : 'Restringir'}
          </button>
          {#if c.organizacion_id && !c.heredada}
            <button class="btn sutil peq" onclick={() => quitar(c)}>Quitar</button>
          {/if}
        </td>
      </tr>
    {/each}
  </tbody>
</table>

{#if editando}
  {@const x = editando}
  <form class="formulario hoja" onsubmit={guardar}>
    <strong>{x.c.nombre}</strong>
    <label class="campo">
      <span>Para verlo hace falta</span>
      <select bind:value={x.ver}>
        <option value="">Nada más (lo ve quien ve la ficha)</option>
        {#each opciones as p (p)}<option value={p}>{nombrePermiso(p)}</option>{/each}
      </select>
    </label>
    <label class="campo">
      <span>Para cambiarlo hace falta</span>
      <select bind:value={x.cambiar}>
        <option value="">Nada más (lo cambia quien cambia la ficha)</option>
        {#each opciones as p (p)}<option value={p}>{nombrePermiso(p)}</option>{/each}
      </select>
    </label>
    <label class="campo"><span>Motivo</span><input bind:value={x.motivo} required maxlength="300" /></label>
    <div class="botones">
      <button class="btn primario" disabled={!x.motivo.trim() || (!x.ver && !x.cambiar)}>Guardar</button>
      <button class="btn" type="button" onclick={() => (editando = null)}>Cancelar</button>
    </div>
  </form>
{/if}

<style>
  .hoja {
    margin-top: 14px;
    padding: 14px;
    border: 1px solid var(--border);
    border-radius: 8px;
    max-width: 640px;
  }
  .botones {
    display: flex;
    gap: 8px;
  }
  .acciones {
    white-space: nowrap;
    text-align: right;
  }
</style>
