<script lang="ts">
  import { api, type Respuesta } from '#lib/api/client.ts';
  import CabeceraMaestros from '#lib/features/maestros/CabeceraMaestros.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaLocal } from '#lib/ui/formato.ts';
  import Interruptor from '#lib/ui/Interruptor.svelte';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** El código que pone el programa a las máquinas, los repuestos y los proveedores si no se escribe. */
  type Fila = Respuesta<'/api/codigos-automaticos'>[number];
  const CLASES = { activo: 'Máquinas', repuesto: 'Repuestos', proveedor: 'Proveedores' } as const;
  const puede = leerSesion().puede('maestros.gestionar');
  let vez = $state(0);
  const datos = $derived((void vez, api('GET', '/api/codigos-automaticos')));
  const form = new EstadoForm();
  let clase = $state<Fila['clase'] | null>(null);
  let activo = $state(true);
  let prefijo = $state('');
  let conAnio = $state(false);
  let cifras = $state(3);
  const ejemplo = $derived(
    `${prefijo.trim().toUpperCase()}${conAnio ? `${fechaLocal().slice(0, 4)}-` : ''}${'1'.padStart(cifras, '0')}`,
  );
  function abrir(x: Fila) {
    [clase, prefijo, conAnio, cifras] = [x.clase, x.prefijo, x.con_anio, x.cifras];
    activo = true;
    form.error = '';
  }
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    const c = clase;
    if (!c) return;
    void form.run(async () => {
      await api('PUT', '/api/codigos-automaticos', {
        body: { clase: c, activo, prefijo: prefijo.trim(), con_anio: conAnio, cifras },
      });
      avisos.ok('Guardado. Vale para lo que se dé de alta desde ahora');
      clase = null;
      vez++;
    });
  }
</script>

<CabeceraMaestros actual="codigos" />
<p class="muted">
  Al dar de alta algo sin escribir su código, lo pone el programa. Siempre se puede escribir otro. Lo que ya tiene
  código no cambia.
</p>
{#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
<Cargando promesa={datos}>
  {#snippet children(d)}
    {#each d as x (x.clase)}
      <section>
        <h2>{CLASES[x.clase]}</h2>
        {#if clase === x.clase}
          <form class="formulario" onsubmit={guardar}>
            <div class="campo">
              <span>Quién lo pone</span><Interruptor
                bind:marcado={activo}
                texto={activo ? 'El programa, si no se escribe' : 'Hay que escribirlo'}
                etiqueta="Lo pone el programa"
              />
            </div>
            {#if activo}
              <label class="campo">
                <span>Empieza por</span>
                <input required maxlength="10" placeholder="MAQ-" bind:value={prefijo} />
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
                  {#each [1, 2, 3, 4, 5, 6] as n (n)}<option value={n}>{n}</option>{/each}
                </select>
              </label>
              <p>Quedan así: <span class="codigo">{ejemplo}</span></p>
            {/if}
            <div class="fila">
              <button class="btn primario" disabled={form.ocupado}>Guardar</button>
              <button class="btn sutil" type="button" onclick={() => (clase = null)}>Cancelar</button>
            </div>
          </form>
        {:else}
          <p class="fila">
            {#if x.siguiente}
              <span class="muted">El próximo será</span><span class="codigo">{x.siguiente}</span>
            {:else}<span class="muted">Hay que escribirlo al dar de alta.</span>{/if}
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
