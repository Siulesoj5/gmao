<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import { leerCsv, leerXlsx, textoDeCsv } from '#lib/features/importar/hoja.ts';
  import { sirve } from '#lib/features/instrumentos/vista.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { descargarCsv } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { type FichaControl, loMedido, loQueSePide } from './controles.ts';
  import { type Aparato, hojaVacia, type Leida, leerMedidas, TITULOS } from './hoja-medidas.ts';

  /** Apuntar muchas medidas de una vez con una hoja de cálculo. Con un solo error no se guarda nada. */
  let { ficha, alCambiar }: { ficha: FichaControl; alCambiar: () => Promise<void> } = $props();
  const sesion = leerSesion();
  const form = new EstadoForm();
  let leida = $state.raw<Leida | null>(null);
  let archivo = $state('');
  /** De una en una petición caben 500. */
  const TANDA = 500;

  async function aparatos(): Promise<Aparato[]> {
    if (!ficha.caracteristicas.some((c) => c.magnitud) || !sesion.puede('preventivo.ver')) return [];
    const lista = await api('GET', '/api/instrumentos', { query: {} });
    return lista.map((a) => ({ id: a.id, codigo: a.codigo, magnitud: a.magnitud, sirve: sirve(a) }));
  }
  function elegir(e: Event & { currentTarget: HTMLInputElement }) {
    const f = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    if (!f) return;
    leida = null;
    void form.run(async () => {
      const filas = /\.xlsx$/i.test(f.name)
        ? await leerXlsx(await f.arrayBuffer())
        : leerCsv(textoDeCsv(await f.arrayBuffer()));
      if (filas.length < 2) throw new Error('La hoja no tiene filas debajo de los títulos');
      archivo = f.name;
      leida = leerMedidas(ficha, filas, await aparatos());
    });
  }
  const guardar = () =>
    form.run(async () => {
      const { medidas } = leida!;
      for (let i = 0; i < medidas.length; i += TANDA)
        await api('POST', '/api/controles/{id}/medidas', {
          params: { id: ficha.id },
          body: { medidas: medidas.slice(i, i + TANDA), motivo: '' },
        });
      avisos.ok(medidas.length === 1 ? 'Guardada 1 medida' : `Guardadas ${medidas.length} medidas`);
      leida = null;
      await alCambiar();
    });
  const cuenta = (n: number, una: string, varias: string) => `${n} ${n === 1 ? una : varias}`;
</script>

<details>
  <summary>Apuntar muchas medidas con una hoja de cálculo</summary>
  <p class="muted">
    Baja la hoja, rellena la columna «Medida» y súbela, en CSV o en Excel. Se revisa antes de guardar.
  </p>
  <div class="fila">
    <button
      class="btn"
      type="button"
      onclick={() => descargarCsv(`control-${ficha.id}.csv`, TITULOS, hojaVacia(ficha))}
    >
      Bajar la hoja
    </button>
    <label class="btn">
      {form.ocupado ? 'Un momento…' : 'Subir la hoja rellena'}
      <input type="file" accept=".csv,.xlsx" hidden disabled={form.ocupado} onchange={elegir} />
    </label>
  </div>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  {#if leida}
    {@const l = leida}
    <div class="informe" role="status">
      <strong>
        {#if l.errores.length}
          {archivo}: hay {cuenta(l.errores.length, 'fila que corregir', 'filas que corregir')}. No se ha guardado nada.
        {:else if l.medidas.length}
          {archivo}: {cuenta(l.medidas.length, 'medida lista', 'medidas listas')} para guardar.
        {:else}
          {archivo}: no hay ninguna medida nueva.
        {/if}
      </strong>
      {#if l.vacias || l.iguales}
        <p class="muted">
          {[
            l.vacias && `${cuenta(l.vacias, 'fila está', 'filas están')} sin rellenar y sigue pendiente`,
            l.iguales && `${cuenta(l.iguales, 'fila ya estaba apuntada', 'filas ya estaban apuntadas')}`,
          ]
            .filter(Boolean)
            .join('. ')}.
        </p>
      {/if}
      {#if l.errores.length}
        <ul class="lista">
          {#each l.errores as e, i (i)}<li><strong>Fila {e.fila}:</strong> {e.texto}</li>{/each}
        </ul>
      {:else if l.medidas.length}
        <ul class="lista">
          {#each l.medidas as m (`${m.pieza}/${m.clave}`)}
            {@const c = ficha.caracteristicas.find((k) => k.clave === m.clave)!}
            <li>
              Pieza {m.pieza}, {c.nombre}:
              <strong>
                {loMedido(c, { valor: m.valor ?? null, texto: m.texto ?? '', incertidumbre: m.incertidumbre ?? null })}
              </strong>
              {#if loQueSePide(c)}<span class="muted">(se pide {loQueSePide(c)})</span>{/if}
            </li>
          {/each}
        </ul>
        <div class="fila">
          <button class="btn primario" type="button" disabled={form.ocupado} onclick={guardar}>Guardar</button>
          <button class="btn sutil" type="button" onclick={() => (leida = null)}>Cancelar</button>
        </div>
      {/if}
    </div>
  {/if}
</details>

<style>
  details {
    margin: 0 0 16px;
  }
  summary {
    cursor: pointer;
  }
  .informe {
    margin-top: 12px;
  }
  .informe p {
    margin: 4px 0;
  }
  .lista {
    max-height: 280px;
    overflow: auto;
    padding-left: 18px;
  }
  .lista li {
    padding: 2px 0;
  }
</style>
