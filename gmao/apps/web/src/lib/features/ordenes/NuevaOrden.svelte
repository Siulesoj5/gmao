<script lang="ts">
  import { api, type Esquema } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { PRIORIDADES, TIPOS } from './etiquetas.ts';

  /**
   * Avisar de una avería (operador, técnico) o crear una orden (responsable). Quien planifica elige además el tipo,
   * la prioridad y a quién se asigna; a quien solo avisa no se le enseñan esos campos (y el servidor no los usaría).
   */
  let {
    planifica,
    activos,
    activoFijo = null,
    alCrear,
  }: {
    planifica: boolean;
    activos: Esquema<'Activo'>[];
    activoFijo?: number | null;
    alCrear: (id: number) => void;
  } = $props();

  let activo_id = $state(0);
  let titulo = $state('');
  let descripcion = $state('');
  let tipo = $state<'correctiva' | 'preventiva' | 'mejora'>('correctiva');
  let prioridad = $state(3);
  let asignado_id = $state(0);
  // Correctivo inmediato o diferido (UNE-EN 13306:2018, 7.7 y 7.8). Vacío: lo decide el servidor por la prioridad.
  let modalidad = $state<'' | 'inmediato' | 'diferido'>('');
  let especialidad = $state('');
  const form = new EstadoForm();
  const asignables = $derived(planifica ? api('GET', '/api/asignables') : Promise.resolve([]));
  const especialidades = $derived(
    planifica
      ? api('GET', '/api/maestros/{lista}', { params: { lista: 'especialidades' } }).then((m) =>
          m.filas.filter((f) => f.activo),
        )
      : Promise.resolve([]),
  );

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const { id } = await api('POST', '/api/ordenes', {
        body: {
          activo_id: activoFijo ?? activo_id,
          titulo: titulo.trim(),
          descripcion: descripcion.trim(),
          prioridad,
          ...(planifica
            ? {
                tipo,
                ...(asignado_id ? { asignado_id } : {}),
                ...(tipo === 'correctiva' && modalidad ? { modalidad } : {}),
                ...(especialidad ? { especialidad } : {}),
              }
            : {}),
        },
      });
      avisos.ok(planifica ? 'Orden creada' : 'Aviso enviado: mantenimiento lo revisará');
      titulo = '';
      descripcion = '';
      alCrear(id);
    });
  }
</script>

<form class="panel nueva" onsubmit={enviar}>
  <h2>{planifica ? 'Nueva orden de trabajo' : 'Avisar de una avería'}</h2>
  {#if activoFijo === null}
    <label class="campo">
      <span>Máquina</span>
      <select required bind:value={activo_id}>
        <option value={0} disabled>Elige…</option>
        {#each activos as a (a.id)}<option value={a.id}>{a.codigo} · {a.nombre}</option>{/each}
      </select>
    </label>
  {/if}
  <label class="campo"><span>Qué pasa</span><input required maxlength="160" bind:value={titulo} /></label>
  <label class="campo">
    <span>Detalles (cuándo empezó, ruidos, qué estabas haciendo…)</span><textarea bind:value={descripcion}></textarea>
  </label>
  <label class="campo">
    <span>Prioridad</span>
    <select bind:value={prioridad}>
      {#each Object.entries(PRIORIDADES) as [valor, nombre] (valor)}<option value={Number(valor)}>
          {nombre}
        </option>{/each}
    </select>
  </label>
  {#if planifica}
    <label class="campo">
      <span>Tipo</span>
      <select bind:value={tipo}>
        {#each Object.entries(TIPOS) as [valor, nombre] (valor)}<option value={valor}>{nombre}</option>{/each}
      </select>
    </label>
    {#if tipo === 'correctiva'}
      <label class="campo">
        <span>Modalidad</span>
        <select bind:value={modalidad}>
          <option value="">Según la prioridad (urgente y alta: inmediato)</option>
          <option value="inmediato">Correctivo inmediato</option>
          <option value="diferido">Correctivo diferido</option>
        </select>
      </label>
    {/if}
    {#await especialidades then lista}
      <label class="campo">
        <span>Especialidad</span>
        <select bind:value={especialidad}>
          <option value="">Cualquiera</option>
          {#each lista as e (e.codigo)}<option value={e.codigo}>{e.nombre}</option>{/each}
        </select>
      </label>
    {/await}
    {#await asignables then personas}
      <label class="campo">
        <span>Asignar a</span>
        <select bind:value={asignado_id}>
          <option value={0}>Sin asignar todavía</option>
          {#each personas as p (p.id)}
            <option value={p.id}>{p.nombre}{p.especialidad ? ` (${p.especialidad.replaceAll('_', ' ')})` : ''}</option>
          {/each}
        </select>
      </label>
    {/await}
  {/if}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div><button class="btn primario" disabled={form.ocupado}>{planifica ? 'Crear orden' : 'Enviar aviso'}</button></div>
</form>

<style>
  .nueva {
    display: grid;
    gap: 12px;
    max-width: 560px;
  }
  h2 {
    margin: 0;
  }
</style>
