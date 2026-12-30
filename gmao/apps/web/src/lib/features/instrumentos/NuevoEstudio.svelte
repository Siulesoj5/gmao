<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaLocal } from '#lib/ui/formato.ts';
  import { TIPOS_ESTUDIO } from './medicion.ts';
  import type { Ficha } from './vista.ts';

  /** Preparar un estudio: qué se quiere saber, con cuántas medidas y cómo se va a hacer. */
  let { ficha, alGuardar, alCancelar }: { ficha: Ficha; alGuardar: (id: number) => void; alCancelar: () => void } =
    $props();
  type Tipo = keyof typeof TIPOS_ESTUDIO;
  const VECES: Record<Tipo, number> = { repetir: 3, sesgo: 10, estabilidad: 3 };
  let tipo = $state<Tipo>('repetir');
  let titulo = $state('');
  let fecha = $state(fechaLocal());
  let personas = $state('');
  let piezas = $state<number | null>(10);
  let repeticiones = $state<number | null>(3);
  let referencia = $state<number | null>(null);
  let tolerancia = $state<number | null>(null);
  let diseno = $state<string>(TIPOS_ESTUDIO.repetir.diseno);
  let supuestos = $state<string>(TIPOS_ESTUDIO.repetir.supuestos);
  const form = new EstadoForm();
  const elegir = (t: Tipo) =>
    ([tipo, repeticiones, diseno, supuestos] = [t, VECES[t], TIPOS_ESTUDIO[t].diseno, TIPOS_ESTUDIO[t].supuestos]);
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const { id } = await api('POST', '/api/instrumentos/{id}/estudios', {
        params: { id: ficha.id },
        body: {
          ...{ tipo, titulo, fecha, piezas: piezas ?? 1, repeticiones: repeticiones!, referencia, tolerancia },
          ...{
            diseno,
            supuestos,
            personas: personas
              .split(',')
              .map((p) => p.trim())
              .filter(Boolean),
          },
        },
      });
      alGuardar(id);
    });
  }
</script>

<form onsubmit={guardar}>
  <label>
    Qué quieres saber
    <select value={tipo} onchange={(e) => elegir(e.currentTarget.value as Tipo)}>
      {#each Object.entries(TIPOS_ESTUDIO) as [v, t] (v)}<option value={v}>{t.pregunta}</option>{/each}
    </select>
    <span class="muted">{TIPOS_ESTUDIO[tipo].como}</span>
  </label>
  <label>
    Qué se mide <input required maxlength="120" placeholder="Diámetro de los ejes" bind:value={titulo} />
  </label>
  <label>Cuándo se empieza <CampoFecha required bind:value={fecha} /></label>
  {#if tipo === 'repetir'}
    <label>
      Quién mide
      <input required maxlength="300" placeholder="A, B, C" bind:value={personas} />
      <span class="muted">Separados por comas. Vale con letras: no hacen falta los nombres.</span>
    </label>
    <label>Cuántas piezas <input type="number" min="2" max="30" required bind:value={piezas} /></label>
  {/if}
  <label>
    {{
      repetir: 'Cuántas veces mide cada uno cada pieza',
      sesgo: 'Cuántas veces se mide',
      estabilidad: 'Cuántas medidas cada día',
    }[tipo]}
    <input
      type="number"
      min={{ repetir: 2, sesgo: 10, estabilidad: 1 }[tipo]}
      max={{ repetir: 5, sesgo: 50, estabilidad: 10 }[tipo]}
      required
      bind:value={repeticiones}
    />
  </label>
  {#if tipo === 'sesgo'}
    <label>
      Cuánto mide de verdad ({ficha.unidad})
      <input type="number" step="any" required bind:value={referencia} />
    </label>
  {:else if tipo === 'repetir'}
    <label>
      Tolerancia de la pieza ({ficha.unidad})
      <input type="number" step="any" min="0" bind:value={tolerancia} />
      <span class="muted">
        De lo mínimo a lo máximo que se admite. Si no la pones, se mira si distingue unas piezas de otras.
      </span>
    </label>
  {/if}
  <label>Cómo se va a hacer <textarea required maxlength="2000" bind:value={diseno}></textarea></label>
  <label>Lo que se da por supuesto <textarea maxlength="2000" bind:value={supuestos}></textarea></label>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>Preparar</button>
    <button class="btn sutil" type="button" onclick={alCancelar}>Cancelar</button>
  </div>
</form>

<style>
  form {
    display: grid;
    gap: 12px;
    max-width: 560px;
  }
  label {
    display: grid;
    gap: 4px;
  }
</style>
