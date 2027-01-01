<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import type { Documento, Revision } from './etiquetas.ts';

  /** Los vistos buenos de la revisión que se está mirando, y el de esta persona si le toca. */
  let { d, r, alGuardar }: { d: Documento; r: Revision; alGuardar: () => void } = $props();
  const sesion = leerSesion();
  const form = new EstadoForm();
  let comentario = $state('');
  let quitar = $state(0);

  const responder = (visto: number, bien: boolean) =>
    form.run(async () => {
      await api('POST', '/api/documentos/{id}/vistos/{visto}', {
        params: { id: d.id, visto },
        body: { bien, comentario: comentario.trim() },
      });
      avisos.ok(bien ? 'Visto bueno dado' : 'Devuelto para corregir');
      alGuardar();
    });
  const seguir = (visto: number) =>
    form.run(async () => {
      await api('DELETE', '/api/documentos/{id}/vistos/{visto}', { params: { id: d.id, visto } });
      avisos.ok('Ya no se espera su visto bueno');
      alGuardar();
    });
</script>

{#if d.mi_visto !== null}
  {@const mio = d.mi_visto}
  <form
    class="toca"
    onsubmit={(e) => {
      e.preventDefault();
      void responder(mio, (e.submitter as HTMLButtonElement | null)?.value !== 'mal');
    }}
  >
    <label class="campo">
      <span><strong>Te piden tu visto bueno</strong></span>
      <textarea rows="2" maxlength="500" placeholder="Comentario, o qué hay que corregir" bind:value={comentario}
      ></textarea>
    </label>
    <div class="fila">
      <button class="btn primario" value="bien" disabled={form.ocupado}>Está bien</button>
      <button class="btn" value="mal" disabled={form.ocupado || !comentario.trim()}>Devolver para corregir</button>
    </div>
  </form>
{/if}
{#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
{#if r.vistos.length}
  <h3>Vistos buenos</h3>
  <ul>
    {#each r.vistos as v (v.id)}
      <li>
        <span>{v.persona}</span>
        {#if v.dado}
          <span class="chapa bien">Visto bueno</span><span class="muted">{fechaHora(v.dado)}</span>
        {:else}
          <span class="muted">Falta</span>
          {#if sesion.puede('documentos.aprobar')}
            {#if quitar === v.id}
              <button class="btn" type="button" disabled={form.ocupado} onclick={() => void seguir(v.id)}>
                Sí, seguir sin el suyo
              </button>
              <button class="btn sutil" type="button" onclick={() => (quitar = 0)}>Cancelar</button>
            {:else}
              <button class="btn sutil" type="button" onclick={() => (quitar = v.id)}>Seguir sin el suyo</button>
            {/if}
          {/if}
        {/if}
      </li>
    {/each}
  </ul>
{/if}

<style>
  .toca {
    border: 1px solid var(--accent);
    border-radius: 10px;
    padding: 14px 16px;
    margin: 14px 0;
    max-width: 760px;
  }
  .toca textarea {
    width: 100%;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 8px 0 16px;
    max-width: 760px;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 12px;
    min-height: 44px;
    padding: 6px 0;
    border-bottom: 1px solid var(--border);
  }
  li > span:first-child {
    min-width: 180px;
  }
</style>
