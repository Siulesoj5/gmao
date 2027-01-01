<script lang="ts">
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { aObjetos, type Celda, leerCsv, leerXlsx, textoDeCsv } from '#lib/features/importar/hoja.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { descargarCsv } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Contar en papel o en una hoja y traerlo de una vez. */
  let {
    recuento,
    alGuardar,
    alCancelar,
  }: { recuento: Respuesta<'/api/almacen/recuentos/{id}'>; alGuardar: () => void; alCancelar: () => void } = $props();
  const ALIAS = {
    ...{ cantidad: 'contada', hay: 'contada', cuanto_hay: 'contada', recuento: 'contada' },
    ...{ repuesto: 'codigo', articulo: 'codigo', referencia: 'codigo' },
  };
  let filas = $state.raw<Record<string, Celda>[]>([]);
  let archivo = $state('');
  let cuando = $state('');
  const mandar = (validar: boolean) =>
    api('POST', '/api/almacen/recuentos/{id}/importar', {
      params: { id: recuento.id },
      body: {
        ...{ filas: filas.map((f) => ({ codigo: f.codigo, contada: f.contada })), validar },
        contado_el: cuando ? new Date(cuando).toISOString() : null,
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
      avisos.ok(r.contadas === 1 ? 'Apuntado 1 repuesto' : `Apuntados ${r.contadas} repuestos`);
      alGuardar();
    });
  const plantilla = () =>
    descargarCsv(
      'para-contar.csv',
      ['hueco', 'codigo', 'descripcion', 'unidad', 'contada'],
      recuento.lineas.filter((l) => l.contada === null).map((l) => [l.hueco, l.codigo, l.descripcion, l.unidad, null]),
    );
</script>

<section>
  <ol>
    <li>
      Descarga la hoja con lo que falta por contar.
      <button class="btn" type="button" onclick={plantilla}>Descargar la hoja</button>
    </li>
    <li>Escribe cuánto hay de cada cosa. Si no queda nada, pon un 0. Lo que dejes vacío sigue sin contar.</li>
    <li>
      <label>
        Di cuándo se contó, si no ha sido ahora mismo
        <input type="datetime-local" bind:value={cuando} onchange={() => (r = null)} />
      </label>
    </li>
    <li>
      <label class="btn primario">
        {archivo ? 'Elegir otra hoja' : 'Elegir la hoja (.xlsx o .csv)'}
        <input type="file" accept=".csv,.xlsx" hidden disabled={form.ocupado} onchange={leer} />
      </label>
    </li>
  </ol>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  {#if r}
    <p role="status">
      <strong>{archivo}</strong>: {r.contadas} por apuntar{r.iguales ? `, ${r.iguales} que ya estaban` : ''}{r.vacias
        ? `, ${r.vacias} sin rellenar`
        : ''}{r.errores.length ? ` y ${r.errores.length} con algo que corregir` : ''}.
    </p>
    {#if r.errores.length}
      <ul class="error">
        {#each r.errores.slice(0, 50) as e (e.fila)}<li>Fila {e.fila}: {e.error}</li>{/each}
      </ul>
      <p>No se ha apuntado nada. Corrige la hoja y vuelve a elegirla.</p>
    {/if}
  {/if}
  <div class="fila">
    {#if filas.length && !r?.errores.length && (!r || r.contadas)}
      <button class="btn primario" type="button" disabled={form.ocupado} onclick={() => void guardar()}>
        Apuntarlo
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
  ol {
    display: grid;
    gap: 12px;
    margin: 0;
    padding-left: 20px;
  }
  p {
    margin: 0;
  }
  label:not(.btn) {
    display: grid;
    gap: 4px;
    justify-items: start;
  }
  .fila {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
</style>
