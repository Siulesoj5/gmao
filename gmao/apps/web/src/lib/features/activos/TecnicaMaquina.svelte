<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { valorTecnico } from './tecnica.ts';

  /** Los datos técnicos que se piden a su clase: los suyos, los que salen del modelo y los que faltan. */
  type Activo = Respuesta<'/api/activos/{id}'>;
  type Tecnica = Respuesta<'/api/activos/{id}/tecnica'>;
  type Estado = Tecnica['campos'][number]['estado'];
  let { activo, puedeEditar, alGuardar }: { activo: Activo; puedeEditar: boolean; alGuardar: () => void } = $props();
  const datos = $derived((void activo.version, api('GET', '/api/activos/{id}/tecnica', { params: { id: activo.id } })));
  let editando = $state<Tecnica | null>(null);
  let valores = $state<Record<string, { estado: Estado; valor: string }>>({});
  const form = new EstadoForm();

  function editar(t: Tecnica) {
    valores = Object.fromEntries(t.campos.map((x) => [x.clave, { estado: x.estado, valor: x.valor ?? '' }]));
    editando = t;
  }
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    const t = editando!;
    void form.run(async () => {
      await api('PUT', '/api/activos/{id}/tecnica', {
        params: { id: activo.id },
        body: {
          version: t.version,
          version_ficha: activo.version,
          valores: t.campos.map(({ clave }) => {
            const v = valores[clave]!;
            const valor = String(v.valor ?? '').trim();
            if (v.estado === 'desconocido' || v.estado === 'no_aplica') return { clave, estado: v.estado };
            return valor ? { clave, estado: 'valor' as const, valor } : { clave, estado: 'pendiente' as const };
          }),
        },
      });
      avisos.ok('Datos técnicos guardados');
      editando = null;
      alGuardar();
    });
  }
</script>

<section>
  <h2>Datos técnicos</h2>
  <Cargando promesa={datos}>
    {#snippet children(t)}
      {#if editando}
        <form class="formulario" onsubmit={guardar}>
          {#each editando.campos as x (x.clave)}
            {@const v = valores[x.clave]!}
            {@const sin = v.estado === 'desconocido' || v.estado === 'no_aplica'}
            <div class="campo">
              <label for="t-{x.clave}">
                <Icono nombre="gauge" tamano={16} />{x.nombre}{x.unidad ? ` (${x.unidad})` : ''}
              </label>
              <div class="dato">
                {#if sin}<span class="muted">{v.estado === 'desconocido' ? 'No se sabe' : 'No tiene'}</span>
                {:else if x.tipo === 'numero'}
                  <input
                    id="t-{x.clave}"
                    type="number"
                    min={x.minimo}
                    max={x.maximo}
                    step={10 ** -x.decimales}
                    placeholder={x.del_modelo ? `${x.del_modelo} según el modelo` : ''}
                    bind:value={v.valor}
                  />
                {:else if x.tipo === 'fecha'}<CampoFecha bind:value={v.valor} />
                {:else if x.tipo === 'texto'}<input id="t-{x.clave}" maxlength="200" bind:value={v.valor} />
                {:else}
                  <select id="t-{x.clave}" bind:value={v.valor}>
                    <option value="">Sin poner</option>
                    {#if x.tipo === 'si_no'}<option value="1">Sí</option><option value="0">No</option>
                    {:else}{#each x.opciones as o (o)}<option value={o}>{o}</option>{/each}{/if}
                  </select>
                {/if}
                <select aria-label="{x.nombre}: situación" bind:value={v.estado}>
                  <option value={x.estado === 'valor' ? 'valor' : 'pendiente'}>Se pone</option>
                  <option value="desconocido">No se sabe</option>
                  <option value="no_aplica">No tiene</option>
                </select>
              </div>
              {#if x.ayuda}<small class="muted">{x.ayuda}</small>{/if}
            </div>
          {/each}
          {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado}>Guardar</button>
            <button class="btn sutil" type="button" onclick={() => (editando = null)}>Cancelar</button>
          </div>
        </form>
      {:else}
        {@const faltan = t.campos.filter((x) => x.estado === 'pendiente' && x.del_modelo === null).length}
        <dl class="rejilla">
          {#each t.campos as x (x.clave)}
            <div>
              <dt>{x.nombre}</dt>
              <dd>
                {#if x.valor !== null}{valorTecnico(x, x.valor)}
                {:else if x.estado === 'desconocido'}No se sabe
                {:else if x.estado === 'no_aplica'}No tiene
                {:else if x.del_modelo !== null}
                  {valorTecnico(x, x.del_modelo)} <span class="muted">según el modelo</span>
                {:else}<span class="muted">Falta</span>{/if}
              </dd>
            </div>
          {/each}
        </dl>
        {#if t.anteriores.length}
          <details>
            <summary>Datos que ya no se piden ({t.anteriores.length})</summary>
            <ul>
              {#each t.anteriores as x (x.nombre + x.tipo + x.unidad)}<li>
                  {x.nombre}: {valorTecnico(x, x.valor)}
                </li>{/each}
            </ul>
          </details>
        {/if}
        {#if faltan}
          <p class="muted">{faltan === 1 ? 'Falta un dato.' : `Faltan ${faltan} datos.`} Se puede trabajar igual.</p>
        {/if}
        <p class="fila">
          {#if puedeEditar}
            <button class="btn" type="button" onclick={() => editar(t)}>Cambiar los datos técnicos</button>
          {/if}
          {#if activo.clase_id}
            <a href="{resolve('/activos/plantillas')}?clase={activo.clase_id}">Qué datos se piden</a>
          {/if}
        </p>
      {/if}
    {/snippet}
  </Cargando>
</section>

<style>
  section {
    margin-top: 32px;
    max-width: 760px;
  }
  dl {
    margin: 0;
  }
  dt {
    font-size: 13px;
    color: var(--muted);
  }
  dd {
    margin: 2px 0 0;
  }
  details {
    margin: 12px 0;
  }
  .dato {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }
  .dato > :first-child {
    flex: 1 1 160px;
    min-width: 0;
  }
  .dato > select:last-child {
    flex: 0 0 120px;
  }
</style>
