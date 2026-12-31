<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import Datos from '#lib/features/paradas/Datos.svelte';
  import EditarTrabajo from '#lib/features/paradas/EditarTrabajo.svelte';
  import Estado from '#lib/features/paradas/Estado.svelte';
  import Gantt from '#lib/features/paradas/Gantt.svelte';
  import { aLaVez, avance, desvio, ESTADOS, type Parada, type Trabajo } from '#lib/features/paradas/vista.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaHora, numero } from '#lib/ui/formato.ts';

  /** Una parada: sus trabajos en el tiempo, lo que no admite retraso y lo acordado frente a lo real. */
  const params = $derived({ id: Number(page.params.id) });
  let parada = $state.raw<Parada | null>(null);
  let editando = $state(false);
  let trabajo = $state.raw<Trabajo | 'nuevo' | null>(null);
  const leer = async () => {
    parada = await api('GET', '/api/paradas/{id}', { params });
    trabajo = null;
    editando = false;
  };
  const carga = $derived((void params, leer()));
  const form = new EstadoForm();
  const borrar = () =>
    form.run(async () => {
      await api('DELETE', '/api/paradas/{id}', { params });
      await goto(resolve('/paradas'));
    });
</script>

<p><a href={resolve('/paradas')}>← Paradas programadas</a></p>
<Cargando promesa={carga}>
  {#if parada}
    {@const p = parada}
    {@const abierta = p.estado === 'propuesta' || p.estado === 'acordada'}
    {@const base = p.bases.at(-1)}
    {@const movidos = p.trabajos
      .map((t) => ({ t, d: desvio(t, base) }))
      .filter((x) => x.d !== null && Math.abs(x.d.dias) >= 0.1)}
    <h1>{p.nombre}</h1>
    <p>
      <span class="chapa {ESTADOS[p.estado].tono}">{ESTADOS[p.estado].nombre}</span>
      Del {fecha(p.desde)} al {fecha(p.hasta)}. {p.activos.map((a) => a.codigo).join(', ')}{p.responsable
        ? `. Responsable: ${p.responsable}`
        : ''}
    </p>
    {#if editando}
      <Datos parada={p} alCancelar={() => (editando = false)} alGuardar={() => void leer()} />
    {:else}
      {#if p.objetivo}<p>{p.objetivo}</p>{/if}
      {#if p.contingencia}<p><strong>Si algo falla:</strong> {p.contingencia}</p>{/if}
      {#if p.acordada}
        <p class="muted">
          Acordada con {p.acordada_con} el {fechaHora(p.acordada)}. Lo apuntó {p.acordada_por ?? 'alguien'}.
        </p>
      {/if}
      {#if p.real_desde && p.real_hasta}
        <p>
          <strong>Duró del {fecha(p.real_desde)} al {fecha(p.real_hasta)}.</strong>
          {p.conclusion}
        </p>
      {/if}
      {#if abierta}
        <div class="fila">
          <button class="btn" type="button" onclick={() => (editando = true)}>Cambiar los datos</button>
          {#if p.estado === 'propuesta' && !p.acordada}
            <button class="btn sutil" type="button" disabled={form.ocupado} onclick={() => void borrar()}>
              Borrar
            </button>
          {/if}
        </div>
        {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      {/if}

      <h2>Trabajos</h2>
      {#if p.trabajos.length}
        <p>
          {numero(p.horas)} h de principio a fin. Caben {numero(p.caben)} h.
          {avance(p.trabajos)} % hecho.
          {#if p.desviacion}
            <span class="muted">Con las dudas que hay, puede variar unas {numero(p.desviacion, 1)} h.</span>
          {/if}
        </p>
        {#if p.horas > p.caben}
          <p class="error" role="alert">No caben: faltan {numero(p.horas - p.caben)} h.</p>
        {/if}
        {#each aLaVez(p.trabajos) as [a, b] (`${a.id}-${b.id}`)}
          <p class="ojo">{a.asignado} tiene a la vez «{a.nombre}» y «{b.nombre}».</p>
        {/each}
        <Gantt parada={p} alPulsar={(t) => (trabajo = t)} />
      {:else}
        <p class="muted">Todavía no hay ninguno.</p>
      {/if}
      {#if trabajo}
        {#key trabajo}
          <EditarTrabajo
            parada={p}
            trabajo={trabajo === 'nuevo' ? null : trabajo}
            alCancelar={() => (trabajo = null)}
            alCambiar={() => void leer()}
          />
        {/key}
      {:else if abierta}
        <button class="btn" type="button" onclick={() => (trabajo = 'nuevo')}>Añadir un trabajo</button>
      {/if}

      {#if base}
        <h2>Lo acordado y lo real</h2>
        <p class="muted">
          Se compara con las fechas del {fechaHora(base.creado)}: {base.motivo}.{p.bases.length > 1
            ? ` Hay ${p.bases.length} acuerdos guardados.`
            : ''}
        </p>
        <ul>
          {#each movidos as { t, d } (t.id)}
            <li>
              {t.nombre}: {d!.real ? 'acabó' : 'acabará'}
              {numero(Math.abs(d!.dias), 1)} días {d!.dias > 0 ? 'más tarde' : 'antes'}
            </li>
          {:else}<li>Todo va en las fechas acordadas.</li>{/each}
        </ul>
      {/if}
      {#if abierta}<div class="pie">
          {#key p}<Estado parada={p} alCambiar={() => void leer()} />{/key}
        </div>{/if}
    {/if}
  {/if}
</Cargando>

<style>
  .fila {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  .ojo {
    color: var(--warn);
  }
  .pie {
    margin-top: 24px;
  }
</style>
