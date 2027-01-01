<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import { aObjetos, type Celda, leerCsv, leerXlsx, textoDeCsv } from '#lib/features/importar/hoja.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { descargarCsv } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Traer de una vez un catálogo de precios que ya se tenía en una hoja. */
  let { alGuardar, alCancelar }: { alGuardar: () => void; alCancelar: () => void } = $props();
  const ALIAS = {
    ...{ descripcion: 'nombre', trabajo: 'nombre', unidad_de_obra: 'nombre', medida: 'unidad', ud: 'unidad' },
    ...{ referencia: 'codigo', importe: 'precio', precio_unitario: 'precio' },
  };
  let filas = $state.raw<Record<string, Celda>[]>([]);
  let archivo = $state('');
  const mandar = (validar: boolean) =>
    api('POST', '/api/costes/unidades/importar', {
      body: {
        filas: filas.map(({ codigo, nombre, unidad, alcance, precio }) => ({
          codigo,
          nombre,
          unidad,
          alcance,
          precio,
        })),
        validar,
      },
    });
  let r = $state.raw<Awaited<ReturnType<typeof mandar>> | null>(null);
  const form = new EstadoForm();
  function leer(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    void form.run(async () => {
      const datos = await f.arrayBuffer();
      const hoja = /\.xlsx$/i.test(f.name) ? await leerXlsx(datos) : leerCsv(textoDeCsv(datos));
      [filas, archivo, r] = [aObjetos(hoja, ALIAS), f.name, null];
      if (!filas.length) return void (form.error = 'La hoja no tiene filas debajo de los títulos');
      r = await mandar(true);
    });
  }
  const guardar = () =>
    form.run(async () => {
      r = await mandar(false);
      if (r.errores.length) return;
      avisos.ok(r.nuevas === 1 ? 'Traída 1 unidad de obra' : `Traídas ${r.nuevas} unidades de obra`);
      alGuardar();
    });
  const plantilla = () =>
    descargarCsv(
      'unidades-de-obra.csv',
      ['codigo', 'nombre', 'unidad', 'precio', 'alcance'],
      [['PINTAR', 'Pintar una bancada', 'm²', 18.5, 'Lijar y dos manos']],
    );
</script>

<section>
  <p>
    La hoja lleva código, nombre, unidad y precio. Entran sin aprobar, para que las repases.
    <button class="btn sutil" type="button" onclick={plantilla}>Descargar una hoja de ejemplo</button>
  </p>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  {#if r}
    <p role="status">
      <strong>{archivo}</strong>: {r.nuevas === 1 ? '1 nueva' : `${r.nuevas} nuevas`}{r.repetidas
        ? `, ${r.repetidas} que ya estaban`
        : ''}{r.errores.length ? ` y ${r.errores.length} con algo que corregir` : ''}.
    </p>
    {#if r.errores.length}
      <ul class="error">
        {#each r.errores.slice(0, 50) as e (e.fila)}<li>Fila {e.fila}: {e.error}</li>{/each}
      </ul>
    {/if}
  {/if}
  <div class="fila">
    <label class="btn" class:primario={!r || r.errores.length}>
      {archivo ? 'Elegir otra hoja' : 'Elegir la hoja (.xlsx o .csv)'}
      <input type="file" accept=".csv,.xlsx" hidden disabled={form.ocupado} onchange={leer} />
    </label>
    {#if r?.nuevas && !r.errores.length}
      <button class="btn primario" type="button" disabled={form.ocupado} onclick={() => void guardar()}>
        Traerlas
      </button>
    {/if}
    <button class="btn sutil" type="button" onclick={alCancelar}>Cancelar</button>
  </div>
</section>

<style>
  section {
    display: grid;
    gap: 10px;
    max-width: 640px;
    margin: 12px 0 24px;
  }
  p {
    margin: 0;
  }
  .fila {
    flex-wrap: wrap;
  }
</style>
