<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import { aObjetos, type Celda, leerCsv, leerXlsx, textoDeCsv } from '#lib/features/importar/hoja.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { descargarCsv, fecha, fechaLocal } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Traer las horas de cada uno de una hoja de cálculo. Primero se comprueba; si algo no está bien, no se guarda nada. */
  let { alGuardar, alCancelar }: { alGuardar: () => void; alCancelar: () => void } = $props();
  const mandar = (validar: boolean) => api('POST', '/api/turnos/importar', { body: { filas, validar, cambiar } });
  const ALIAS = {
    ...{ nombre: 'persona', quien: 'persona', trabajador: 'persona', empleado: 'persona', correo: 'persona' },
    ...{ fecha: 'dia', horario: 'horas', turno: 'horas', notas: 'nota', observaciones: 'nota' },
  };
  let filas = $state.raw<Record<string, Celda>[]>([]);
  let archivo = $state('');
  let cambiar = $state(false);
  let r = $state.raw<Awaited<ReturnType<typeof mandar>> | null>(null);
  const form = new EstadoForm();
  // Los días que ya tienen otras horas se arreglan marcando la casilla; lo demás, corrigiendo la hoja.
  const puestos = $derived(r?.errores.some((e) => e.error.includes('otras horas puestas')) ?? false);
  const enviar = async (validar: boolean) => {
    r = await mandar(validar);
    return r;
  };

  function leer(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    void form.run(async () => {
      const datos = await f.arrayBuffer();
      const hoja = /\.xlsx$/i.test(f.name) ? await leerXlsx(datos) : leerCsv(textoDeCsv(datos));
      [filas, archivo, r] = [aObjetos(hoja, ALIAS, ['dia']), f.name, null];
      if (!filas.length) return void (form.error = 'La hoja no tiene filas debajo de los títulos');
      await enviar(true);
    });
  }
  const guardar = () =>
    form.run(async () => {
      const x = await enviar(false);
      if (!x.puestas) return;
      avisos.ok(x.puestas === 1 ? 'Puestas las horas de 1 día' : `Puestas las horas de ${x.puestas} días`);
      alGuardar();
    });
  const dias = (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`;
  const plantilla = () =>
    descargarCsv(
      'turnos.csv',
      ['persona', 'dia', 'horas', 'nota'],
      [
        ['Ana García', fecha(fechaLocal()), '6:00-14:00', ''],
        ['Ana García', fecha(fechaLocal()), '8:00-13:00 y 15:00-18:00', ''],
        ['Luis Pérez', fecha(fechaLocal()), 'libra', 'Lo cambia con Ana'],
      ],
    );
</script>

<section>
  <p>
    Una fila por persona y día, con cuatro columnas: persona, día, horas y nota. En «horas» se escribe 6:00-14:00, el
    nombre de un turno o «libra».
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
      {[
        r.nuevas && `${dias(r.nuevas)} por poner`,
        r.cambiadas && `${dias(r.cambiadas)} que cambian de horas`,
        r.iguales && `${dias(r.iguales)} que ya estaban igual`,
        r.errores.length && `${r.errores.length} ${r.errores.length === 1 ? 'fila' : 'filas'} con algo que corregir`,
      ]
        .filter(Boolean)
        .join(', ')}.
    </p>
    {#if r.errores.length}
      <ul>
        {#each r.errores.slice(0, 100) as e (e.fila)}<li><strong>Fila {e.fila}.</strong> {e.error}</li>{/each}
        {#if r.errores.length > 100}<li class="muted">Y {r.errores.length - 100} más.</li>{/if}
      </ul>
      <p class="muted">No se ha guardado nada. Corrige la hoja y vuelve a elegirla.</p>
    {/if}
    {#if puestos || cambiar}
      <label class="opcion">
        <input
          type="checkbox"
          bind:checked={cambiar}
          onchange={() => void form.run(async () => void (await enviar(true)))}
        />
        Cambiar las horas de los días que ya tienen otras
      </label>
    {/if}
    {#if !r.errores.length && r.nuevas + r.cambiadas > 0}
      <div>
        <button class="btn primario" type="button" disabled={form.ocupado} onclick={() => void guardar()}>
          Poner las horas y avisar a cada uno
        </button>
      </div>
    {/if}
  {/if}
</section>

<style>
  section {
    display: grid;
    gap: 10px;
    max-width: 820px;
    margin: 12px 0 24px;
  }
  .fila {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  ul {
    margin: 0;
    padding-left: 20px;
  }
  .opcion {
    display: inline-flex;
    gap: 6px;
    align-items: center;
  }
</style>
