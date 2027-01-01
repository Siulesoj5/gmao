<script lang="ts">
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { aObjetos, type Celda, leerCsv, leerXlsx, textoDeCsv } from '#lib/features/importar/hoja.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { descargarCsv } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Traer de una vez medidas apuntadas en una hoja o sacadas de un aparato o de otro programa. */
  let {
    puntos,
    alGuardar,
    alCancelar,
  }: { puntos: Respuesta<'/api/puntos'>; alGuardar: () => void; alCancelar: () => void } = $props();
  const ALIAS = {
    ...{ codigo: 'maquina', activo: 'maquina', equipo: 'maquina', punto_de_medida: 'punto', variable: 'punto' },
    ...{ dia: 'fecha', fecha_y_hora: 'fecha', medida: 'valor', lectura: 'valor', id: 'identificador' },
  };
  let filas = $state.raw<Record<string, Celda>[]>([]);
  let archivo = $state('');
  const mandar = (validar: boolean) => api('POST', '/api/puntos/lecturas/importar', { body: { filas, validar } });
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
      [filas, archivo, r] = [aObjetos(hoja, ALIAS, ['fecha']), f.name, null];
      if (!filas.length) return void (form.error = 'La hoja no tiene filas debajo de los títulos');
      r = await mandar(true);
    });
  }
  const guardar = () =>
    form.run(async () => {
      r = await mandar(false);
      if (r.errores.length) return;
      avisos.ok(
        `${r.nuevas === 1 ? 'Apuntada 1 medida' : `Apuntadas ${r.nuevas} medidas`}${r.ordenes ? `. Órdenes creadas: ${r.ordenes}` : ''}`,
      );
      alGuardar();
    });
  const plantilla = () =>
    descargarCsv(
      'medidas.csv',
      ['maquina', 'punto', 'unidad', 'fecha', 'valor', 'identificador', 'comentario'],
      puntos.filter((p) => p.activo).map((p) => [p.activo_codigo, p.nombre, p.unidad, null, null, null, null]),
    );
</script>

<section>
  <h2>Traer medidas de una hoja</h2>
  <ol>
    <li>
      Descarga la hoja con tus puntos de medida, o usa la que saque tu aparato con esos mismos títulos.
      <button class="btn" type="button" onclick={plantilla}>Descargar la hoja</button>
    </li>
    <li>
      Escribe el día y el valor. Si la medida tiene un identificador en el otro programa, ponlo: así no entra dos veces.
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
      <strong>{archivo}</strong>: {r.nuevas} por apuntar{r.repetidas ? `, ${r.repetidas} que ya estaban` : ''}{r.vacias
        ? `, ${r.vacias} sin valor`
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
    {#if r?.nuevas && !r.errores.length}
      <button class="btn primario" type="button" disabled={form.ocupado} onclick={() => void guardar()}>
        Apuntarlas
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
  h2 {
    margin: 0;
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
</style>
