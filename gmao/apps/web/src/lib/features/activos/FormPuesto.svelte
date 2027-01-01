<script lang="ts">
  import { untrack } from 'svelte';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Un puesto nuevo o los cambios de uno. */
  type Puesto = Respuesta<'/api/posiciones'>[number];
  let {
    puesto = null,
    alGuardar,
    alCancelar,
  }: { puesto?: Puesto | null; alGuardar: (id: number) => void; alCancelar: () => void } = $props();
  const p = untrack(() => puesto);
  let codigo = $state(p?.codigo ?? '');
  let nombre = $state(p?.nombre ?? '');
  let ubicacion_id = $state(p?.ubicacion_id ?? 0);
  let funcion = $state(p?.funcion ?? '');
  let requisitos = $state(p?.requisitos ?? '');
  let activo = $state(p ? p.activo === 1 : true);
  const form = new EstadoForm();
  const ubicaciones = api('GET', '/api/ubicaciones').catch(() => []);

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    const body = { codigo, nombre, ubicacion_id: ubicacion_id || null, funcion, requisitos };
    void form.run(async () => {
      if (p) await api('PUT', '/api/posiciones/{id}', { params: { id: p.id }, body: { ...body, activo } });
      const id = p?.id ?? (await api('POST', '/api/posiciones', { body })).id;
      avisos.ok('Guardado');
      alGuardar(id);
    });
  }
</script>

<form class="formulario" onsubmit={guardar}>
  <label class="campo">
    <span><Icono nombre="hash" tamano={16} />Código</span>
    <input required maxlength="40" placeholder="Por ejemplo: BOM-1" bind:value={codigo} />
  </label>
  <label class="campo">
    <span><Icono nombre="activos" tamano={16} />Nombre</span>
    <input required maxlength="120" placeholder="Por ejemplo: Bomba de refrigeración 1" bind:value={nombre} />
  </label>
  <label class="campo">
    <span><Icono nombre="shapes" tamano={16} />Dónde está</span>
    <select bind:value={ubicacion_id}>
      <option value={0}>Sin decir</option>
      {#await ubicaciones then l}
        {#each l.filter((u) => u.activo || u.id === p?.ubicacion_id) as u (u.id)}
          <option value={u.id}>{u.ruta}</option>
        {/each}
      {/await}
    </select>
  </label>
  <label class="campo">
    <span><Icono nombre="list-checks" tamano={16} />Para qué sirve</span>
    <input maxlength="300" placeholder="Añadir" bind:value={funcion} />
  </label>
  <label class="campo">
    <span><Icono nombre="shield-check" tamano={16} />Qué tiene que cumplir la máquina</span>
    <textarea maxlength="1000" rows="2" placeholder="Caudal, potencia, medidas…" bind:value={requisitos}></textarea>
  </label>
  {#if p}<label class="fila"><input type="checkbox" bind:checked={activo} /> Se usa</label>{/if}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>Guardar</button>
    <button class="btn sutil" type="button" onclick={alCancelar}>Cancelar</button>
  </div>
</form>
