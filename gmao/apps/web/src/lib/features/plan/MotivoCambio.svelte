<script lang="ts" module>
  export interface Respuesta {
    motivo: string;
    nota: string;
  }
</script>

<script lang="ts">
  import { type FilaMaestra, leerLista } from '#lib/features/maestros/listas.ts';

  /** Antes de mover una orden: lo que pasa si se mueve y, si la semana está acordada, por qué se cambia. */
  let dialogo = $state<HTMLDialogElement>();
  let abierto = $state(false);
  let titulo = $state('');
  let varias = $state(false);
  let avisos = $state<string[]>([]);
  let obligatorio = $state(false);
  let motivos = $state<FilaMaestra[]>([]);
  let motivo = $state('');
  let nota = $state('');
  let resolver: ((r: Respuesta | null) => void) | null = null;

  /** Devuelve lo que se ha puesto, o null si al final no se mueve. */
  export async function preguntar(que: {
    avisos: string[];
    obligatorio: boolean;
    /** Cuando no se mueve una sola orden sino un plan entero: cómo se pregunta. */
    titulo?: string;
  }): Promise<Respuesta | null> {
    if (!que.avisos.length && !que.obligatorio) return { motivo: '', nota: '' };
    if (que.obligatorio) motivos = (await leerLista('motivos_fecha')).filas.filter((f) => f.activo);
    ({ avisos, obligatorio } = que);
    varias = que.titulo !== undefined;
    titulo = que.titulo ?? (obligatorio ? 'Esa semana ya está acordada' : '¿La mueves igualmente?');
    motivo = nota = '';
    abierto = true;
    dialogo?.showModal();
    return new Promise((r) => (resolver = r));
  }
  function terminar(r: Respuesta | null) {
    const fin = resolver;
    resolver = null;
    abierto = false;
    if (dialogo?.open) dialogo.close();
    fin?.(r);
  }
</script>

<dialog bind:this={dialogo} aria-labelledby="cambio-titulo" onclose={() => terminar(null)}>
  {#if abierto}
    <form
      onsubmit={(e) => {
        e.preventDefault();
        terminar({ motivo, nota: nota.trim() });
      }}
    >
      <h2 id="cambio-titulo">{titulo}</h2>
      {#if avisos.length}
        <ul>
          {#each avisos as a (a)}<li>{a}</li>{/each}
        </ul>
      {/if}
      {#if obligatorio}
        <label class="campo">
          <span>Por qué se cambia</span>
          <select required bind:value={motivo}>
            <option value="">Elige…</option>
            {#each motivos as m (m.codigo)}<option value={m.codigo}>{m.nombre}</option>{/each}
          </select>
        </label>
        <label class="campo">
          <span>Nota</span>
          <input maxlength="300" placeholder="Añadir" bind:value={nota} />
        </label>
      {/if}
      <div class="fila">
        <button class="btn primario">{varias ? 'Llevarlo al plan' : 'Mover'}</button>
        <button class="btn" type="button" onclick={() => terminar(null)}>
          {varias ? 'Todavía no' : 'Dejarla donde estaba'}
        </button>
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
  h2,
  ul {
    margin: 0;
  }
  ul {
    padding-left: 18px;
  }
  .fila {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
</style>
