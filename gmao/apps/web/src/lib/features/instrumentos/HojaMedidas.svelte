<script lang="ts">
  import { untrack } from 'svelte';
  import { api } from '#lib/api/client.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaLocal } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { clave, type FichaMedicion, hojaDe, leer, pegar } from './medicion.ts';

  /** Las casillas de un estudio. Se pueden pegar de una hoja de cálculo y guardar a medias. */
  let { estudio, alGuardar }: { estudio: FichaMedicion; alGuardar: () => void } = $props();
  const x = untrack(() => estudio);
  const porDias = x.tipo === 'estabilidad';
  const ultimo = Math.max(-1, ...x.medidas.map((m) => m.pieza));
  let dias = $state(
    porDias
      ? Array.from(
          { length: Math.min(x.piezas, ultimo + 2) },
          (_, i) => x.medidas.find((m) => m.pieza === i)?.fecha ?? fechaLocal(),
        )
      : [],
  );
  let valores = $state<Record<string, string>>(
    Object.fromEntries(
      x.medidas.map((m) => [clave(m.pieza, m.persona, m.repeticion), String(m.valor).replace('.', ',')]),
    ),
  );
  let mal = $state.raw<string[]>([]);
  const hoja = $derived(hojaDe(x, dias.length));
  const total = $derived(hoja.filas.reduce((s, f) => s + f.claves.length, 0));
  const puestas = $derived(Object.values(valores).filter((v) => v.trim()).length);
  const form = new EstadoForm();
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    const r = leer(valores, porDias ? dias : null);
    mal = r.mal;
    form.error = mal.length ? 'Lo marcado no es un número' : '';
    if (mal.length) return;
    void form.run(async () => {
      await api('PUT', '/api/instrumentos/{id}/estudios/{estudio}/medidas', {
        ...{ params: { id: x.instrumento_id, estudio: x.id }, body: { medidas: r.medidas } },
      });
      avisos.ok('Guardado');
      alGuardar();
    });
  }
  function alPegar(e: ClipboardEvent, k: string) {
    const t = e.clipboardData?.getData('text') ?? '';
    if (!/[\t\n]/.test(t)) return;
    e.preventDefault();
    Object.assign(valores, pegar(hoja, k, t));
  }
</script>

<form onsubmit={guardar}>
  <p class="muted">
    En {x.unidad}. Se pueden pegar varias casillas a la vez desde una hoja de cálculo.
    {#if !porDias}{puestas} de {total} puestas.{/if}
  </p>
  <div class="tabla-ancha">
    <table>
      <thead>
        <tr>
          <th>{{ repetir: 'Pieza', sesgo: 'Vez', estabilidad: 'Día' }[x.tipo]}</th>
          {#each hoja.columnas as c (c)}<th>{c}</th>{/each}
        </tr>
      </thead>
      <tbody>
        {#each hoja.filas as f, i (f.nombre)}
          <tr>
            <th scope="row">
              {#if porDias}<CampoFecha bind:value={dias[i]!} aria-label="Día {f.nombre}" />{:else}{f.nombre}{/if}
            </th>
            {#each f.claves as k, j (k)}
              <td>
                <input
                  inputmode="decimal"
                  class:mal={mal.includes(k)}
                  aria-label="{f.nombre}, {hoja.columnas[j]}"
                  bind:value={() => valores[k] ?? '', (v) => (valores[k] = v)}
                  onpaste={(e) => alPegar(e, k)}
                />
              </td>
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>Guardar las medidas</button>
    {#if porDias && dias.length < x.piezas}
      <button class="btn sutil" type="button" onclick={() => dias.push(fechaLocal())}>Añadir otro día</button>
    {/if}
  </div>
</form>

<style>
  form > .fila {
    margin-top: 12px;
  }
  td input {
    width: 84px;
  }
  .mal {
    border-color: var(--danger);
  }
  thead th {
    white-space: nowrap;
  }
</style>
