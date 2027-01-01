<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import { type EnLista, TIPOS } from '#lib/features/documentos/etiquetas.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import Interruptor from '#lib/ui/Interruptor.svelte';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Qué tipo de documento tiene que tener cada máquina, y a cuáles les falta. */
  const sesion = leerSesion();
  const decide = sesion.puede('documentos.aprobar');
  let vez = $state(0);
  const lista = $derived((void vez, api('GET', '/api/documentos/exigencias')));
  let abierto = $state(false);
  let tipo = $state<EnLista['tipo']>('manual');
  let clase = $state(0);
  let criticas = $state(false);
  let conPlan = $state(false);
  let quitar = $state(0);
  let clases = $state.raw<{ id: number; nombre: string }[]>([]);
  void api('GET', '/api/taxonomia').then(
    (t) => (clases = t.clases),
    () => undefined,
  );
  const form = new EstadoForm();

  function poner(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/documentos/exigencias', {
        body: { tipo, clase_id: clase || null, solo_criticas: criticas, solo_con_plan: conPlan },
      });
      avisos.ok('Guardado');
      [abierto, clase, criticas, conPlan] = [false, 0, false, false];
      vez++;
    });
  }
  const sacar = (id: number) =>
    form.run(async () => {
      await api('DELETE', '/api/documentos/exigencias/{id}', { params: { id } });
      avisos.ok('Ya no se pide');
      quitar = 0;
      vez++;
    });
  const donde = (e: { clase: string | null; solo_criticas: boolean; solo_con_plan: boolean }) =>
    `${e.clase ? `las de clase ${e.clase}` : 'todas las máquinas'}${e.solo_criticas ? ', solo las críticas' : ''}${e.solo_con_plan ? ', solo las que tienen un plan en marcha' : ''}`;
</script>

<nav class="migas" aria-label="Dónde estás">
  <a href={resolve('/documentos')}><Icono nombre="file-text" tamano={15} />Documentos</a>
</nav>
<div class="cabecera">
  <h1>Documentos que no pueden faltar</h1>
  {#if decide && !abierto}
    <div class="herramientas">
      <button class="btn primario" type="button" onclick={() => (abierto = true)}>
        <Icono nombre="plus" tamano={15} />Añadir
      </button>
    </div>
  {/if}
</div>
{#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
{#if abierto}
  <form class="formulario" onsubmit={poner}>
    <label class="campo">
      <span><Icono nombre="file-text" tamano={16} />Qué documento</span>
      <select bind:value={tipo}>
        {#each Object.entries(TIPOS) as [v, n] (v)}<option value={v}>{n}</option>{/each}
      </select>
    </label>
    <label class="campo">
      <span><Icono nombre="shapes" tamano={16} />En qué máquinas</span>
      <select bind:value={clase}>
        <option value={0}>En todas</option>
        {#each clases as k (k.id)}<option value={k.id}>Las de clase {k.nombre}</option>{/each}
      </select>
    </label>
    <div class="campo">
      <span><Icono nombre="shield-check" tamano={16} />Solo las críticas</span><Interruptor
        bind:marcado={criticas}
        texto={criticas ? 'Sí, solo las de criticidad A' : 'No'}
        etiqueta="Solo las críticas"
      />
    </div>
    <div class="campo">
      <span><Icono nombre="calendar-check" tamano={16} />Solo las que tienen un plan</span><Interruptor
        bind:marcado={conPlan}
        texto={conPlan ? 'Sí, solo las que tienen mantenimiento preventivo en marcha' : 'No'}
        etiqueta="Solo las que tienen un plan"
      />
    </div>
    <div class="fila">
      <button class="btn primario" disabled={form.ocupado}>Guardar</button>
      <button class="btn sutil" type="button" onclick={() => (abierto = false)}>Cancelar</button>
    </div>
  </form>
{/if}
<Cargando promesa={lista}>
  {#snippet children(l)}
    {#each l as e (e.id)}
      <section>
        <h2>{TIPOS[e.tipo]} <span class="muted sub">· {donde(e)}</span></h2>
        {#if !e.maquinas}
          <p class="muted">Ahora no hay ninguna máquina así.</p>
        {:else if !e.faltan.length}
          <p>
            <span class="chapa bien">No falta</span> Lo {e.maquinas === 1
              ? 'tiene la única'
              : `tienen las ${e.maquinas}`}.
          </p>
        {:else}
          <p>Falta en {e.faltan.length} de {e.maquinas === 1 ? '1 máquina' : `${e.maquinas} máquinas`}:</p>
          <ul>
            {#each e.faltan as m (m.id)}
              <li>
                <a href={resolve('/activos/[id]', { id: String(m.id) })}>{m.nombre}</a>
                <span class="codigo">{m.codigo}</span>
              </li>
            {/each}
          </ul>
        {/if}
        {#if decide}
          {#if quitar === e.id}
            <p class="fila">
              <button class="btn" type="button" disabled={form.ocupado} onclick={() => void sacar(e.id)}>
                Sí, dejar de pedirlo
              </button>
              <button class="btn sutil" type="button" onclick={() => (quitar = 0)}>Cancelar</button>
            </p>
          {:else}
            <button class="btn sutil" type="button" onclick={() => (quitar = e.id)}>Dejar de pedirlo</button>
          {/if}
        {/if}
      </section>
    {:else}
      <p class="muted">
        Di aquí qué documentos tiene que tener cada máquina, por ejemplo el manual o el certificado, y verás a cuáles
        les falta.
      </p>
    {/each}
  {/snippet}
</Cargando>

<style>
  form {
    max-width: 760px;
    margin: 12px 0;
  }
  .sub {
    font-weight: 400;
    font-size: 15px;
  }
  ul {
    columns: 260px;
    padding-left: 18px;
    margin: 8px 0;
  }
  li {
    margin-bottom: 6px;
  }
</style>
