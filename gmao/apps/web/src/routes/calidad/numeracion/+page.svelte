<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaLocal } from '#lib/ui/formato.ts';
  import Interruptor from '#lib/ui/Interruptor.svelte';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Cómo empiezan los números de las no conformidades, las auditorías y los controles. */
  type Fila = Respuesta<'/api/numeracion-calidad'>[number];
  const CLASES = { no_conformidad: 'No conformidades', auditoria: 'Auditorías', control: 'Controles' } as const;
  const puede = leerSesion().puede('maestros.gestionar');
  let vez = $state(0);
  const datos = $derived((void vez, api('GET', '/api/numeracion-calidad')));
  const form = new EstadoForm();
  let clase = $state<Fila['clase'] | null>(null);
  let prefijo = $state('');
  let conAnio = $state(false);
  let cifras = $state(3);
  const ejemplo = $derived(
    `${prefijo.trim().toUpperCase()}${conAnio ? `${fechaLocal().slice(0, 4)}-` : ''}${'1'.padStart(cifras, '0')}`,
  );
  function abrir(x: Fila) {
    [clase, prefijo, conAnio, cifras] = [x.clase, x.prefijo, x.con_anio, x.cifras];
    form.error = '';
  }
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    const c = clase;
    if (!c) return;
    void form.run(async () => {
      await api('PUT', '/api/numeracion-calidad', {
        body: { clase: c, prefijo: prefijo.trim(), con_anio: conAnio, cifras },
      });
      avisos.ok('Guardado. Vale para lo que se apunte desde ahora');
      clase = null;
      vez++;
    });
  }
</script>

<nav class="migas" aria-label="Dónde estás">
  <a href={resolve('/calidad')}><Icono nombre="arrow-left" tamano={15} />Gestión de calidad</a>
</nav>
<h1>Cómo se numera</h1>
<p class="muted">El número lo pone el programa y no cambia. Lo que ya está apuntado conserva el suyo.</p>
{#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
<Cargando promesa={datos}>
  {#snippet children(d)}
    {#each d as x (x.clase)}
      <section>
        <h2>{CLASES[x.clase]}</h2>
        {#if clase === x.clase}
          <form class="formulario" onsubmit={guardar}>
            <label class="campo">
              <span>Empieza por</span>
              <input maxlength="10" placeholder="Vacío, solo el número" bind:value={prefijo} />
            </label>
            <div class="campo">
              <span>Lleva el año</span><Interruptor
                bind:marcado={conAnio}
                texto={conAnio ? 'Sí, y el número empieza de nuevo cada año' : 'No'}
                etiqueta="Lleva el año"
              />
            </div>
            <label class="campo">
              <span>Cifras del número</span>
              <select bind:value={cifras}>
                {#each [1, 2, 3, 4, 5] as n (n)}<option value={n}>{n}</option>{/each}
              </select>
            </label>
            <p>Quedan así: <span class="codigo">{ejemplo}</span></p>
            <div class="fila">
              <button class="btn primario" disabled={form.ocupado}>Guardar</button>
              <button class="btn sutil" type="button" onclick={() => (clase = null)}>Cancelar</button>
            </div>
          </form>
        {:else}
          <p class="fila">
            <span class="muted">El próximo será</span><span class="codigo">{x.siguiente}</span>
            {#if puede}<button class="btn sutil" type="button" onclick={() => abrir(x)}>Cambiar</button>{/if}
          </p>
        {/if}
      </section>
    {/each}
  {/snippet}
</Cargando>

<style>
  section {
    margin: 0 0 24px;
  }
  form {
    max-width: 760px;
  }
  p.fila {
    align-items: center;
  }
</style>
