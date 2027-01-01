<script lang="ts">
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import { fecha } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Retención y bloqueos de una organización: cuántos días se conserva cada categoría de datos después de cerrarla, y
   * por qué; y los bloqueos por investigación, que impiden eliminarla (a ella y a las que cuelgan de ella) mientras no
   * se levanten. El programa no trae plazos legales: los pone la organización con su base.
   */
  type Datos = Respuesta<'/api/organizaciones/{id}/retencion'>;
  type Categoria = 'ordenes' | 'auditoria' | 'documentos' | 'personas' | 'medidas' | 'almacen' | 'costes';
  let { id }: { id: number } = $props();
  let version = $state(0);
  const datos = $derived.by(() => {
    void version;
    return api('GET', '/api/organizaciones/{id}/retencion', { params: { id } });
  });
  let categoria = $state<Categoria>('ordenes');
  let dias = $state<number | null>(null);
  let base = $state('');
  let motivo = $state('');
  let bloqueo = $state({ categoria: '' as Categoria | '', motivo: '', expediente: '' });
  let motivoLevantar = $state('');
  let ocupado = $state(false);

  async function hacer(paso: () => Promise<unknown>, ok: string) {
    ocupado = true;
    try {
      await paso();
      avisos.ok(ok);
      motivo = motivoLevantar = '';
      version++;
    } catch (e) {
      avisos.error(mensajeDeError(e));
    } finally {
      ocupado = false;
    }
  }
  const nombre = (d: Datos, c: string | null) => (c ? (d.categorias.find((x) => x.clave === c)?.nombre ?? c) : 'Todo');
</script>

{#await datos then d}
  <h2 class="doc-seccion">Retención de datos</h2>
  <p class="muted">
    Cuánto se conserva cada categoría después de cerrar la organización. El cierre no deja conservar menos que la más
    larga. Sin días, la categoría no tiene retención propia.
  </p>
  {#if d.politicas.length}
    <table>
      <thead><tr><th>Categoría</th><th>Días</th><th>Base</th><th>Cambiada</th></tr></thead>
      <tbody>
        {#each d.politicas as p (p.categoria)}
          <tr>
            <td>{nombre(d, p.categoria)}</td>
            <td>{p.dias}</td>
            <td>{p.base}</td>
            <td class="muted">{fecha(p.cambiada)}{p.cambiada_por ? ` · ${p.cambiada_por}` : ''}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
  <form
    class="rejilla"
    onsubmit={(e) => {
      e.preventDefault();
      void hacer(
        () =>
          api('POST', '/api/organizaciones/{id}/retencion', {
            params: { id },
            body: { categoria, dias, base: base.trim(), motivo: motivo.trim() },
          }),
        dias === null ? 'Retención quitada' : 'Retención guardada',
      );
    }}
  >
    <label class="campo">
      <span>Categoría</span>
      <select bind:value={categoria}>
        {#each d.categorias as c (c.clave)}<option value={c.clave}>{c.nombre}</option>{/each}
      </select>
    </label>
    <label class="campo">
      <span>Días</span><input type="number" min="1" max="36500" placeholder="Vacío: quitarla" bind:value={dias} />
    </label>
    <label class="campo">
      <span>Base</span><input maxlength="200" placeholder="Qué obligación o decisión lo pide" bind:value={base} />
    </label>
    <label class="campo">
      <span>Motivo del cambio</span><input required maxlength="300" placeholder="Obligatorio" bind:value={motivo} />
    </label>
    <div><button class="btn" disabled={ocupado || !motivo.trim()}>Guardar</button></div>
  </form>

  <h2 class="doc-seccion">Bloqueos por investigación</h2>
  <p class="muted">
    Mientras haya uno sin levantar, ni esta organización ni las que cuelgan de ella se pueden eliminar.
  </p>
  <form
    class="rejilla"
    onsubmit={(e) => {
      e.preventDefault();
      void hacer(
        () =>
          api('POST', '/api/organizaciones/{id}/bloqueos', {
            params: { id },
            body: {
              categoria: bloqueo.categoria || null,
              motivo: bloqueo.motivo.trim(),
              expediente: bloqueo.expediente.trim(),
            },
          }),
        'Bloqueo puesto',
      ).then(() => (bloqueo = { categoria: '', motivo: '', expediente: '' }));
    }}
  >
    <label class="campo">
      <span>Qué bloquea</span>
      <select bind:value={bloqueo.categoria}>
        <option value="">Todo</option>
        {#each d.categorias as c (c.clave)}<option value={c.clave}>{c.nombre}</option>{/each}
      </select>
    </label>
    <label class="campo">
      <span>Motivo</span><input required maxlength="300" placeholder="Obligatorio" bind:value={bloqueo.motivo} />
    </label>
    <label class="campo">
      <span>Expediente</span><input maxlength="100" bind:value={bloqueo.expediente} />
    </label>
    <div><button class="btn" disabled={ocupado || !bloqueo.motivo.trim()}>Poner el bloqueo</button></div>
  </form>
  {#if d.bloqueos.length}
    <table>
      <thead><tr><th>Puesto</th><th>Qué</th><th>Motivo</th><th>Estado</th><th></th></tr></thead>
      <tbody>
        {#each d.bloqueos as b (b.id)}
          <tr class:levantado={b.levantado}>
            <td class="muted">{fecha(b.puesto)}{b.puesto_por ? ` · ${b.puesto_por}` : ''}</td>
            <td>{nombre(d, b.categoria)}</td>
            <td>{b.motivo}{b.expediente ? ` (expediente ${b.expediente})` : ''}</td>
            <td>
              {b.levantado
                ? `Levantado el ${fecha(b.levantado)}${b.levantado_por ? ` por ${b.levantado_por}` : ''}: ${b.motivo_levantar ?? ''}`
                : 'Activo'}
            </td>
            <td>
              {#if !b.levantado}
                <input
                  maxlength="300"
                  placeholder="Motivo"
                  aria-label="Motivo para levantarlo"
                  bind:value={motivoLevantar}
                />
                <button
                  class="btn sutil"
                  type="button"
                  disabled={ocupado || !motivoLevantar.trim()}
                  onclick={() =>
                    hacer(
                      () =>
                        api('POST', '/api/organizaciones/{id}/bloqueos/{bid}/levantar', {
                          params: { id, bid: b.id },
                          body: { motivo: motivoLevantar.trim() },
                        }),
                      'Bloqueo levantado',
                    )}
                >
                  Levantar
                </button>
              {/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
{:catch e}
  <p class="error">{mensajeDeError(e)}</p>
{/await}

<style>
  .levantado {
    opacity: 0.85;
  }
</style>
