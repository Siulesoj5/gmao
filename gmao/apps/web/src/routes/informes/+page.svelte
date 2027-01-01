<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import CabeceraIndicadores from '#lib/features/indicadores/CabeceraIndicadores.svelte';
  import FormPlantilla from '#lib/features/informe/FormPlantilla.svelte';
  import { ESTADOS_INFORME, PERIODOS } from '#lib/features/informe/informes.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha } from '#lib/ui/formato.ts';

  /** Los informes preparados y las plantillas de las que salen. */
  type Plantilla = Respuesta<'/api/informes'>['plantillas'][number];
  let vez = $state(0);
  const datos = $derived((void vez, api('GET', '/api/informes')));
  /** 0: una nueva; null: ninguna. */
  let editando = $state<number | null>(null);
  let preparando = $state(0);
  let dia = $state('');
  const form = new EstadoForm();

  function preparar(e: SubmitEvent, p: Plantilla) {
    e.preventDefault();
    void form.run(async () => {
      const { id } = await api('POST', '/api/informes', { body: { plantilla_id: p.id, dia: dia || null } });
      await goto(resolve('/informes/[id]', { id: String(id) }));
    });
  }
  const cerrar = () => {
    editando = null;
    vez++;
  };
</script>

<CabeceraIndicadores actual="informes" />
<Cargando promesa={datos}>
  {#snippet children(d)}
    {#if d.informes.length}
      <div class="tabla-ancha">
        <table>
          <thead><tr><th>Informe</th><th>De qué días</th><th>Estado</th></tr></thead>
          <tbody>
            {#each d.informes as i (i.id)}
              <tr>
                <td>
                  <a href={resolve('/informes/[id]', { id: String(i.id) })}>{i.nombre}</a>
                  {#if i.revision > 1}<span class="muted">revisión {i.revision}</span>{/if}
                </td>
                <td>{i.desde === i.hasta ? fecha(i.desde) : `${fecha(i.desde)} a ${fecha(i.hasta)}`}</td>
                <td><span class="chapa {ESTADOS_INFORME[i.estado].tono}">{ESTADOS_INFORME[i.estado].nombre}</span></td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else}
      <p class="muted">
        Todavía no hay ninguno. {d.puede_gestionar ? 'Crea una plantilla y prepara el primero.' : ''}
      </p>
    {/if}
    {#if d.puede_gestionar}
      <h2>Plantillas</h2>
      <ul>
        {#each d.plantillas as p (p.id)}
          <li>
            {#if editando === p.id}
              <FormPlantilla
                plantilla={p}
                apartados={d.apartados}
                alGuardar={cerrar}
                alCancelar={() => (editando = null)}
              />
            {:else}
              <strong>{p.nombre}</strong>
              {#if !p.activa}<span class="chapa gris">Sin usar</span>{/if}
              <div class="muted">
                {PERIODOS[p.periodo]}{p.sola ? ', se prepara solo' : ''} · {p.apartados
                  .map((k) => d.apartados.find((a) => a.clave === k)?.nombre ?? k)
                  .join(', ')}
              </div>
              {#if preparando === p.id}
                <form class="formulario" onsubmit={(e) => preparar(e, p)}>
                  <div class="campo">
                    <span>Un día del periodo</span>
                    <CampoFecha bind:value={dia} aria-label="Un día del periodo" />
                  </div>
                  <p class="muted">Vacío: el último que ha acabado.</p>
                  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
                  <div class="fila">
                    <button class="btn primario" disabled={form.ocupado}>Preparar</button>
                    <button class="btn sutil" type="button" onclick={() => (preparando = 0)}>Cancelar</button>
                  </div>
                </form>
              {:else}
                <div class="fila">
                  {#if p.activa}
                    <button class="btn" type="button" onclick={() => ([preparando, dia, form.error] = [p.id, '', ''])}>
                      Preparar un informe
                    </button>
                  {/if}
                  <button class="btn sutil" type="button" onclick={() => (editando = p.id)}>Cambiar</button>
                </div>
              {/if}
            {/if}
          </li>
        {/each}
      </ul>
      {#if editando === 0}
        <FormPlantilla apartados={d.apartados} alGuardar={cerrar} alCancelar={() => (editando = null)} />
      {:else}
        <button class="btn" type="button" onclick={() => (editando = 0)}>
          <Icono nombre="plus" tamano={15} />Nueva plantilla
        </button>
      {/if}
    {/if}
  {/snippet}
</Cargando>

<style>
  ul {
    list-style: none;
    padding: 0;
    display: grid;
    gap: 16px;
  }
  li .fila {
    margin-top: 6px;
  }
</style>
