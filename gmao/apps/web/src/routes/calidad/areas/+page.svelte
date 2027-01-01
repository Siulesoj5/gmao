<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import SelectorUbicacion from '#lib/features/maestros/SelectorUbicacion.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Las áreas de calidad: qué sitio o qué proceso abarca cada una y quién responde de ella. */
  type Area = Respuesta<'/api/areas-calidad'>[number];
  const puede = leerSesion().puede('maestros.gestionar');
  let vez = $state(0);
  const lista = $derived((void vez, api('GET', '/api/areas-calidad')));
  const personas = api('GET', '/api/asignables').catch(() => []);
  const procesos = api('GET', '/api/sistema-calidad').then(
    (s) => s.procesos.filter((p) => !p.retirado),
    () => [],
  );
  const form = new EstadoForm();
  let editando = $state(false);
  let cual = $state<Area | null>(null);
  let nombre = $state('');
  let ubicacion = $state(0);
  let proceso = $state(0);
  let responsable = $state(0);
  let desde = $state('');
  let hasta = $state('');
  function abrir(x: Area | null) {
    cual = x;
    [nombre, desde, hasta] = [x?.nombre ?? '', x?.desde ?? fechaLocal(), x?.hasta ?? ''];
    [ubicacion, proceso, responsable] = [x?.ubicacion_id ?? 0, x?.proceso_id ?? 0, x?.responsable_id ?? 0];
    form.error = '';
    editando = true;
  }
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const body = {
        ...{ nombre: nombre.trim(), ubicacion_id: ubicacion || null, proceso_id: proceso || null },
        ...{ responsable_id: responsable || null, desde: desde || null, hasta: hasta || null },
      };
      if (cual) await api('PUT', '/api/areas-calidad/{id}', { params: { id: cual.id }, body });
      else await api('POST', '/api/areas-calidad', { body });
      avisos.ok('Guardado');
      editando = false;
      vez++;
    });
  }
</script>

<nav class="migas" aria-label="Dónde estás">
  <a href={resolve('/calidad')}><Icono nombre="arrow-left" tamano={15} />Gestión de calidad</a>
</nav>
{#if editando}
  <h1>{cual ? `Cambiar «${cual.nombre}»` : 'Nueva área'}</h1>
  <form class="formulario" onsubmit={guardar}>
    <label class="campo">
      <span><Icono nombre="tag" tamano={16} />Nombre</span>
      <input required maxlength="80" placeholder="Mecanizado" bind:value={nombre} />
    </label>
    <SelectorUbicacion bind:valor={ubicacion} etiqueta="Sitio" vacio="Ninguno en concreto" fijo />
    <label class="campo">
      <span><Icono nombre="blocks" tamano={16} />Proceso</span>
      <select bind:value={proceso}>
        <option value={0}>Ninguno en concreto</option>
        {#await procesos then l}{#each l as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}{/await}
      </select>
    </label>
    <label class="campo">
      <span><Icono nombre="user" tamano={16} />Quién responde</span>
      <select bind:value={responsable}>
        <option value={0}>Nadie todavía</option>
        {#await personas then l}{#each l as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}{/await}
      </select>
    </label>
    <label class="campo">
      <span><Icono nombre="calendar" tamano={16} />Desde</span><CampoFecha required bind:value={desde} />
    </label>
    <label class="campo">
      <span><Icono nombre="calendar" tamano={16} />Hasta</span><CampoFecha bind:value={hasta} />
    </label>
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <div class="fila">
      <button class="btn primario" disabled={form.ocupado}>Guardar</button>
      <button class="btn sutil" type="button" onclick={() => (editando = false)}>Cancelar</button>
    </div>
  </form>
{:else}
  <div class="cabecera">
    <h1>Áreas de calidad</h1>
    {#if puede}
      <div class="herramientas">
        <button class="btn primario" type="button" onclick={() => abrir(null)}>
          <Icono nombre="plus" tamano={15} />Nueva área
        </button>
      </div>
    {/if}
  </div>
  <p class="muted">
    Lo que falla en una máquina va al área del sitio en que está, y le llega a quien responde de ella.
  </p>
  <Cargando promesa={lista}>
    {#snippet children(l)}
      {#if l.length}
        <div class="tabla-ancha">
          <table>
            <thead><tr><th>Área</th><th>Quién responde</th><th>Desde</th><th>Sin cerrar</th><th></th></tr></thead>
            <tbody>
              {#each l as x (x.id)}
                <tr>
                  <td>
                    {x.nombre}
                    {#if !x.vigente}
                      <span class="chapa gris">{x.desde > fechaLocal() ? 'Todavía no' : 'Ya no se usa'}</span>
                    {/if}
                    {#if x.ubicacion || x.proceso}
                      <span class="sub">{[x.ubicacion, x.proceso].filter(Boolean).join(' · ')}</span>
                    {/if}
                  </td>
                  <td>{x.responsable ?? '—'}</td>
                  <td>{fecha(x.desde)}{x.hasta ? ` a ${fecha(x.hasta)}` : ''}</td>
                  <td>
                    {#if x.abiertas}
                      <a href="{resolve('/no-conformidades')}?area={x.id}">{x.abiertas}</a>
                    {:else}0{/if}
                  </td>
                  <td>
                    {#if puede}
                      <button class="btn sutil" type="button" onclick={() => abrir(x)}>Cambiar</button>
                    {/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}
        <p class="muted">Todavía no hay ninguna. No hacen falta para apuntar no conformidades.</p>
      {/if}
    {/snippet}
  </Cargando>
{/if}

<style>
  form {
    max-width: 760px;
  }
  .sub {
    display: block;
    color: var(--muted);
    font-size: 13px;
  }
</style>
