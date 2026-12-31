<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import SelectorMaestro from '#lib/features/maestros/SelectorMaestro.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaLocal } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { CLASES, type Papel } from './vista.ts';

  /** Apuntar un título, carné o autorización, corregirlo mientras no se ha comprobado o renovarlo. */
  let {
    persona,
    papel,
    renueva = false,
    alGuardar,
    alCerrar,
  }: {
    persona: number;
    papel?: Papel;
    renueva?: boolean;
    alGuardar: (id: number) => void;
    alCerrar: () => void;
  } = $props();
  // Quien usa esto lo monta de nuevo para cada papel.
  // svelte-ignore state_referenced_locally
  const [x, corrige] = [papel, papel !== undefined && !renueva];
  let tipo = $state(x?.tipo ?? '');
  let clase = $state<keyof typeof CLASES | ''>(x?.clase ?? '');
  let numero = $state(x?.numero ?? '');
  let emisor = $state(x?.emisor ?? '');
  let alcance = $state(x?.alcance ?? '');
  let emitida = $state(corrige ? (x?.emitida ?? '') : '');
  let desde = $state(corrige ? (x?.desde ?? '') : '');
  let caduca = $state(corrige ? (x?.caduca ?? '') : '');
  const form = new EstadoForm();
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const body = {
        ...{ tipo, clase: clase || 'otra', numero: numero.trim(), emisor: emisor.trim(), alcance: alcance.trim() },
        ...{ emitida: emitida || null, desde: desde || null, caduca: caduca || null },
      } as const;
      let id = x?.id ?? 0;
      if (corrige) await api('PUT', '/api/habilitaciones/{id}', { params: { id }, body });
      else ({ id } = await api('POST', '/api/habilitaciones', { body: { ...body, usuario_id: persona } }));
      avisos.ok(corrige ? 'Guardado' : 'Apuntado. Añade ahora la foto o el PDF');
      alGuardar(id);
    });
  }
</script>

<form class="formulario" onsubmit={guardar}>
  {#if renueva}
    <p class="muted">El de antes sigue valiendo hasta que caduque o se compruebe este.</p>
  {/if}
  <label class="campo">Qué es <SelectorMaestro lista="habilitaciones" required bind:valor={tipo} /></label>
  <label class="campo">
    De qué clase es
    <select required bind:value={clase}>
      <option value="" disabled>Elige…</option>
      {#each Object.entries(CLASES) as [v, n] (v)}<option value={v}>{n}</option>{/each}
    </select>
  </label>
  <label class="campo">Quién lo da <input maxlength="160" bind:value={emisor} /></label>
  <label class="campo">Número o código oficial <input maxlength="80" bind:value={numero} /></label>
  <label class="campo">
    Para qué vale
    <input maxlength="300" placeholder="Baja tensión, sin trabajos en tensión" bind:value={alcance} />
  </label>
  <label class="campo">Fecha del papel <CampoFecha max={fechaLocal()} bind:value={emitida} /></label>
  <label class="campo">Vale desde (si es otra) <CampoFecha bind:value={desde} /></label>
  <label class="campo">Caduca (si caduca) <CampoFecha bind:value={caduca} /></label>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>Guardar</button>
    <button class="btn" type="button" onclick={alCerrar}>Cancelar</button>
  </div>
</form>

<style>
  form {
    max-width: 560px;
    margin: 12px 0;
  }
  .fila {
    display: flex;
    gap: 10px;
  }
</style>
