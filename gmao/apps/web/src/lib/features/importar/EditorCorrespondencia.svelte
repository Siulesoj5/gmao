<script lang="ts">
  import { untrack } from 'svelte';
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { claveColumna } from './hoja.ts';

  /**
   * Crear o cambiar una correspondencia para migrar desde otro programa: qué columna de su exportación es qué campo de
   * aquí, qué valor suyo es qué valor nuestro y qué poner cuando no lo trae. Las columnas salen del archivo subido y de
   * la correspondencia que se edita.
   */
  type Existente = Respuesta<'/api/importar/correspondencias'>[number];
  let {
    tipo,
    campos,
    titulos,
    existente = null,
    guardada,
    cerrar,
  }: {
    tipo: 'activos' | 'repuestos' | 'planes' | 'personas';
    campos: readonly string[];
    titulos: readonly string[];
    existente?: Existente | null;
    guardada: (id: number) => void;
    cerrar: () => void;
  } = $props();

  // El formulario parte de la correspondencia que se abre; quien lo usa lo vuelve a crear para abrir otra.
  const inicial = untrack(() => existente);
  const columnasIniciales = () => {
    const desde = inicial?.columnas ?? {};
    const todas = [...new Set([...titulos.map(claveColumna).filter(Boolean), ...Object.keys(desde)])];
    const titulo = new Map(titulos.map((t) => [claveColumna(t), t]));
    return todas.map((k) => ({
      columna: titulo.get(k) ?? k,
      campo: desde[k] ?? (campos.includes(k) && !inicial ? k : ''),
    }));
  };
  const parejas = (v: Record<string, Record<string, string>> = {}) =>
    Object.entries(v).flatMap(([campo, t]) => Object.entries(t).map(([de, a]) => ({ campo, de, a })));

  let nombre = $state(inicial?.nombre ?? '');
  let origen = $state(inicial?.origen ?? '');
  let columnas = $state(columnasIniciales());
  let valores = $state(parejas(inicial?.valores));
  let fijos = $state(Object.entries(inicial?.fijos ?? {}).map(([campo, valor]) => ({ campo, valor })));
  let ocupado = $state(false);

  const usados = $derived(new Set(columnas.map((c) => c.campo).filter(Boolean)));

  async function guardar(e: SubmitEvent) {
    e.preventDefault();
    const cuerpo = {
      nombre,
      origen,
      columnas: Object.fromEntries(columnas.filter((c) => c.campo).map((c) => [c.columna, c.campo])),
      valores: valores.reduce<Record<string, Record<string, string>>>((t, v) => {
        if (v.campo && v.de.trim()) (t[v.campo] ??= {})[v.de] = v.a;
        return t;
      }, {}),
      fijos: Object.fromEntries(fijos.filter((f) => f.campo && f.valor.trim()).map((f) => [f.campo, f.valor])),
    };
    ocupado = true;
    try {
      if (existente) {
        await api('PUT', '/api/importar/correspondencias/{id}', {
          params: { id: existente.id },
          body: { ...cuerpo, version: existente.version },
        });
        guardada(existente.id);
      } else {
        const r = await api('POST', '/api/importar/correspondencias', { body: { ...cuerpo, tipo } });
        guardada(r.id);
      }
      avisos.ok('Correspondencia guardada');
    } catch (err) {
      avisos.error(mensajeDeError(err));
    } finally {
      ocupado = false;
    }
  }
</script>

<form class="panel editor" onsubmit={guardar}>
  <h3>{existente ? `Cambiar «${existente.nombre}»` : 'Nueva correspondencia'}</h3>
  <p class="muted">
    Para migrar desde otro programa sin rehacer su exportación. Se guarda para la organización y vale también para quien
    cargue por la API.
  </p>
  <div class="fila">
    <label>Nombre <input bind:value={nombre} required maxlength="80" placeholder="GMAO anterior" /></label>
    <label>De dónde vienen <input bind:value={origen} maxlength="80" placeholder="Exportación del ERP" /></label>
  </div>

  <h4>Columnas</h4>
  <table>
    <thead><tr><th>Columna del archivo</th><th>Campo de aquí</th></tr></thead>
    <tbody>
      {#each columnas as c, i (i)}
        <tr>
          <td>{c.columna}</td>
          <td>
            <select bind:value={c.campo} aria-label={`Campo para ${c.columna}`}>
              <option value="">No usar</option>
              {#each campos as campo (campo)}
                <option value={campo} disabled={campo !== c.campo && usados.has(campo)}>{campo}</option>
              {/each}
            </select>
          </td>
        </tr>
      {:else}
        <tr><td colspan="2" class="muted">Sube primero un archivo del otro programa.</td></tr>
      {/each}
    </tbody>
  </table>

  <h4>Cambiar valores</h4>
  <p class="muted">Por ejemplo, su importancia «Alta» es nuestra criticidad «A». Sin tildes ni mayúsculas.</p>
  {#each valores as v, i (i)}
    <div class="fila">
      <select bind:value={v.campo} aria-label="Campo">
        {#each campos as campo (campo)}<option value={campo}>{campo}</option>{/each}
      </select>
      <input bind:value={v.de} maxlength="200" placeholder="Su valor" aria-label="Su valor" />
      <span aria-hidden="true">→</span>
      <input bind:value={v.a} maxlength="200" placeholder="El de aquí" aria-label="El valor de aquí" />
      <button class="btn sutil" type="button" onclick={() => valores.splice(i, 1)}>Quitar</button>
    </div>
  {/each}
  <button class="btn" type="button" onclick={() => valores.push({ campo: campos[0]!, de: '', a: '' })}>
    Añadir un valor
  </button>

  <h4>Si la fila no lo trae</h4>
  {#each fijos as f, i (i)}
    <div class="fila">
      <select bind:value={f.campo} aria-label="Campo">
        {#each campos.filter((x) => x !== 'codigo') as campo (campo)}<option value={campo}>{campo}</option>{/each}
      </select>
      <input bind:value={f.valor} maxlength="200" placeholder="Valor" aria-label="Valor" />
      <button class="btn sutil" type="button" onclick={() => fijos.splice(i, 1)}>Quitar</button>
    </div>
  {/each}
  <button class="btn" type="button" onclick={() => fijos.push({ campo: campos[1]!, valor: '' })}>Añadir un fijo</button>

  <div class="fila pie">
    <button class="btn primario" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
    <button class="btn" type="button" onclick={cerrar}>Cancelar</button>
  </div>
</form>

<style>
  .editor {
    margin: 12px 0 20px;
    display: grid;
    gap: 10px;
  }
  .editor h3,
  .editor h4,
  .editor p {
    margin: 0;
  }
  .fila {
    display: flex;
    gap: 8px;
    align-items: center;
    flex-wrap: wrap;
  }
</style>
