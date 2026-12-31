<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import { aObjetos, type Celda, leerCsv, leerXlsx, textoDeCsv } from '#lib/features/importar/hoja.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { descargarCsv, fecha, fechaLocal } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Traer avisos de avería de una hoja. Primero se comprueba y se enseña; si algo no está bien, no entra ninguno. */
  let { alGuardar, alCancelar }: { alGuardar: () => void; alCancelar: () => void } = $props();
  const COLUMNAS = {
    maquina: 'Máquina',
    que_pasa: 'Qué pasa',
    detalles: 'Detalles',
    prioridad: 'Prioridad',
    desde: 'Desde',
    parada: 'Parada',
    peligro: 'Peligro',
  } as const;
  const ALIAS = {
    ...{ activo: 'maquina', equipo: 'maquina', codigo: 'maquina', titulo: 'que_pasa', averia: 'que_pasa' },
    ...{ aviso: 'que_pasa', descripcion: 'detalles', notas: 'detalles', observaciones: 'detalles' },
    ...{ fecha: 'desde', desde_que_dia: 'desde', maquina_parada: 'parada', riesgo: 'peligro' },
  };
  const mandar = (validar: boolean) => api('POST', '/api/ordenes/importar', { body: { filas, validar } });
  let filas = $state.raw<Record<string, Celda>[]>([]);
  let archivo = $state('');
  let r = $state.raw<Awaited<ReturnType<typeof mandar>> | null>(null);
  const form = new EstadoForm();
  const error = $derived(new Map(r?.errores.map((e) => [e.fila, e.error])));
  const VISIBLES = 50;
  // Primero las filas con algo que corregir.
  const muestra = $derived(
    filas
      .map((f, i) => ({ f, fila: i + 2 }))
      .sort((a, b) => Number(error.has(b.fila)) - Number(error.has(a.fila)))
      .slice(0, VISIBLES),
  );

  function leer(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    void form.run(async () => {
      const datos = await f.arrayBuffer();
      const hoja = /\.xlsx$/i.test(f.name) ? await leerXlsx(datos) : leerCsv(textoDeCsv(datos));
      [filas, archivo, r] = [aObjetos(hoja, ALIAS, ['desde']), f.name, null];
      if (!filas.length) return void (form.error = 'La hoja no tiene filas debajo de los títulos');
      r = await mandar(true);
    });
  }
  const guardar = () =>
    form.run(async () => {
      r = await mandar(false);
      if (!r.puestas) return;
      avisos.ok(r.puestas === 1 ? 'Ha entrado 1 aviso' : `Han entrado ${r.puestas} avisos`);
      alGuardar();
    });
  const texto = (v: Celda | undefined) => (v === null || v === undefined ? '' : String(v));
  const plantilla = () =>
    descargarCsv('avisos.csv', Object.keys(COLUMNAS), [
      ['TOR-01', 'Pierde aceite', 'Por debajo del cabezal', 'alta', fecha(fechaLocal()), 'no', 'no'],
      ['PRE-02', 'No arranca', '', '', fecha(fechaLocal()), 'sí', 'no'],
    ]);
</script>

<section>
  <p>
    Una fila por aviso. Hacen falta la máquina (su código o su nombre) y qué pasa. Lo demás se puede dejar vacío. Entran
    sin aprobar, para que los revises.
  </p>
  <div class="fila">
    <label class="btn primario">
      {archivo ? 'Elegir otra hoja' : 'Elegir la hoja (.xlsx o .csv)'}
      <input type="file" accept=".csv,.xlsx" hidden disabled={form.ocupado} onchange={leer} />
    </label>
    <button class="btn" type="button" onclick={plantilla}>Descargar un ejemplo</button>
    <button class="btn sutil" type="button" onclick={alCancelar}>Cancelar</button>
  </div>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  {#if r}
    <p role="status">
      <strong>{archivo}</strong>:
      {r.nuevas === 1 ? '1 aviso listo' : `${r.nuevas} avisos listos`}{r.errores.length
        ? ` y ${r.errores.length} ${r.errores.length === 1 ? 'fila' : 'filas'} con algo que corregir`
        : ''}.
      {#if r.errores.length}No ha entrado ninguno. Corrige la hoja y vuelve a elegirla.{/if}
    </p>
    <div class="tabla-ancha">
      <table>
        <thead>
          <tr>
            <th>Fila</th>
            {#each Object.entries(COLUMNAS) as [k, n] (k)}<th>{n}</th>{/each}
          </tr>
        </thead>
        <tbody>
          {#each muestra as { f, fila } (fila)}
            <tr>
              <td>{fila}</td>
              {#each Object.keys(COLUMNAS) as k (k)}<td>{texto(f[k])}</td>{/each}
            </tr>
            {#if error.has(fila)}
              <tr><td></td><td class="mal" colspan={Object.keys(COLUMNAS).length}>{error.get(fila)}</td></tr>
            {/if}
          {/each}
        </tbody>
      </table>
    </div>
    {#if filas.length > VISIBLES}<p class="muted">Y {filas.length - VISIBLES} filas más.</p>{/if}
    {#if !r.errores.length}
      <div>
        <button class="btn primario" type="button" disabled={form.ocupado} onclick={() => void guardar()}>
          {r.nuevas === 1 ? 'Meter el aviso' : `Meter los ${r.nuevas} avisos`}
        </button>
      </div>
    {/if}
  {/if}
</section>

<style>
  section {
    display: grid;
    gap: 10px;
    margin: 12px 0 24px;
    min-width: 0;
  }
  .tabla-ancha {
    min-width: 0;
  }
  .fila {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  .mal {
    color: var(--danger);
  }
</style>
