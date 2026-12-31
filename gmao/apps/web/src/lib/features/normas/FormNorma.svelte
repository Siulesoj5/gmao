<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { type Norma, type Origen, ORIGENES } from './vista.ts';

  /** Los datos de una norma: lo que no cambia de una versión a otra. */
  let { norma, alGuardar, alCerrar }: { norma?: Norma; alGuardar: (id: number) => void; alCerrar: () => void } =
    $props();
  // Quien usa esto lo monta de nuevo para cada norma.
  // svelte-ignore state_referenced_locally
  const n = norma;
  let origen = $state<Origen>(n?.origen ?? 'ley');
  let codigo = $state(n?.codigo ?? '');
  let titulo = $state(n?.titulo ?? '');
  let ambito = $state(n?.ambito ?? 'España');
  let aplica = $state(n?.aplica ?? '');
  let responsable = $state(n?.responsable_id ?? 0);
  let cada = $state(n?.cada_meses ?? 12);
  let personas = $state.raw<{ id: number; nombre: string }[]>([]);
  void api('GET', '/api/asignables').then(
    (l) => (personas = l),
    () => undefined,
  );
  const form = new EstadoForm();
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const body = {
        ...{ origen, codigo: codigo.trim(), titulo: titulo.trim(), ambito: ambito.trim(), aplica: aplica.trim() },
        ...{ responsable_id: responsable || null, cada_meses: cada },
      };
      let id = n?.id ?? 0;
      if (n) await api('PUT', '/api/normas/{id}', { params: { id }, body });
      else ({ id } = await api('POST', '/api/normas', { body }));
      avisos.ok('Guardado');
      alGuardar(id);
    });
  }
</script>

<form class="formulario" onsubmit={guardar}>
  <label class="campo">
    De dónde sale
    <select bind:value={origen}>
      {#each Object.entries(ORIGENES) as [v, t] (v)}<option value={v}>{t}</option>{/each}
    </select>
  </label>
  <label class="campo">
    Cómo se cita <input required maxlength="80" placeholder="RD 614/2001" bind:value={codigo} />
  </label>
  <label class="campo">
    De qué trata <input
      required
      maxlength="300"
      placeholder="Protección frente al riesgo eléctrico"
      bind:value={titulo}
    />
  </label>
  <label class="campo">Dónde rige <input maxlength="80" bind:value={ambito} /></label>
  <label class="campo">
    Por qué nos toca
    <textarea maxlength="1000" rows="2" placeholder="Trabajamos en cuadros y en el transformador" bind:value={aplica}
    ></textarea>
  </label>
  <label class="campo">
    Quién la lleva
    <select bind:value={responsable}>
      <option value={0}>Nadie en concreto</option>
      {#each personas as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
      {#if n?.responsable_id && !personas.some((p) => p.id === n.responsable_id)}
        <option value={n.responsable_id}>{n.responsable}</option>
      {/if}
    </select>
  </label>
  <label class="campo">
    Mirar si ha cambiado cada (meses) <input type="number" required min="1" max="60" bind:value={cada} />
  </label>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>Guardar</button>
    <button class="btn" type="button" onclick={alCerrar}>Cancelar</button>
  </div>
</form>

<style>
  form {
    max-width: 640px;
  }
  .fila {
    display: flex;
    gap: 10px;
  }
</style>
