<script lang="ts">
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal, numero } from '#lib/ui/formato.ts';
  import Interruptor from '#lib/ui/Interruptor.svelte';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Lo que cuenta la máquina además de sus horas: kilómetros, ciclos, piezas. */
  type Contador = Respuesta<'/api/activos/{id}/contadores'>[number];
  let { activo, puedeEditar }: { activo: number; puedeEditar: boolean } = $props();
  const puedeApuntar = leerSesion().puede('uso.registrar');
  const params = $derived({ id: activo });
  let version = $state(0);
  const datos = $derived((void version, api('GET', '/api/activos/{id}/contadores', { params })));
  const hoy = fechaLocal();
  const form = new EstadoForm();
  let haciendo = $state<{ que: 'nuevo' | 'apuntar' | 'corregir'; contador?: Contador } | null>(null);
  let nombre = $state('');
  let unidad = $state('');
  let marca = $state<number | null>(null);
  let dia = $state('');
  let cambio = $state(false);
  let motivo = $state('');
  const abrir = (que: 'nuevo' | 'apuntar' | 'corregir', contador?: Contador) => {
    haciendo = { que, contador };
    [nombre, unidad, dia, cambio, motivo, form.error] = ['', '', hoy, false, '', ''];
    marca = que === 'corregir' ? contador!.lecturas[0]!.marca : null;
  };
  const terminar = (texto: string) => {
    avisos.ok(texto);
    haciendo = null;
    version++;
  };
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    const { que, contador } = haciendo!;
    void form.run(async () => {
      if (marca === null) throw new Error('Falta lo que marca');
      if (que === 'nuevo') {
        await api('POST', '/api/activos/{id}/contadores', {
          params,
          body: { nombre: nombre.trim(), unidad: unidad.trim(), marca },
        });
        return terminar('Contador añadido');
      }
      const suyos = { ...params, contador: contador!.id };
      if (que === 'corregir')
        await api('PUT', '/api/activos/{id}/contadores/{contador}/lecturas/{lectura}', {
          params: { ...suyos, lectura: contador!.lecturas[0]!.id },
          body: { marca, motivo: motivo.trim() },
        });
      else
        await api('POST', '/api/activos/{id}/contadores/{contador}/lecturas', {
          params: suyos,
          body: { marca, fecha: dia, ...(cambio ? { cambio, motivo: motivo.trim() } : {}) },
        });
      terminar('Apuntado');
    });
  }
  const retirar = (x: Contador) =>
    form.run(async () => {
      await api('POST', '/api/activos/{id}/contadores/{contador}/retirar', { params: { ...params, contador: x.id } });
      terminar(`Ya no se lleva «${x.nombre}»`);
    });
</script>

{#snippet campos()}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>Guardar</button>
    <button class="btn sutil" type="button" onclick={() => (haciendo = null)}>Cancelar</button>
  </div>
{/snippet}

<Cargando promesa={datos}>
  {#snippet children(lista)}
    {#if lista.length || puedeEditar}
      <section>
        <h2>Otros contadores</h2>
        {#each lista as x (x.id)}
          {@const mio = haciendo?.contador?.id === x.id ? haciendo.que : null}
          <div class="contador">
            <div class="fila">
              <strong>{x.nombre}</strong>
              <span>{numero(x.valor)} {x.unidad}</span>
              <span class="muted">
                {x.marca === x.valor ? '' : `ahora marca ${numero(x.marca)}`}
                {x.al_dia ? `unos ${numero(x.al_dia, 1)} ${x.unidad} al día` : ''}
              </span>
            </div>
            {#if mio}
              <form onsubmit={guardar}>
                <div class="fila">
                  <label>
                    {mio === 'corregir' ? 'Lo que marcaba de verdad' : 'Lo que marca'} ({x.unidad})
                    <input type="number" min="0" step="any" required bind:value={marca} />
                  </label>
                  {#if mio === 'apuntar'}
                    <label>Día <CampoFecha max={hoy} required bind:value={dia} /></label>
                  {/if}
                </div>
                {#if mio === 'apuntar' && puedeEditar}
                  <Interruptor texto="Le han puesto otro o ha vuelto a cero" bind:marcado={cambio} />
                {/if}
                {#if mio === 'corregir' || cambio}
                  <label>Por qué <input required maxlength="300" bind:value={motivo} /></label>
                {/if}
                {@render campos()}
              </form>
            {:else if !haciendo}
              <div class="fila">
                {#if puedeApuntar}
                  <button class="btn" type="button" onclick={() => abrir('apuntar', x)}>Apuntar lo que marca</button>
                {/if}
                {#if puedeEditar}
                  {#if x.lecturas[0] && !x.lecturas[0].cambio}
                    <button class="btn sutil" type="button" onclick={() => abrir('corregir', x)}>
                      Corregir la última
                    </button>
                  {/if}
                  <button class="btn sutil" type="button" disabled={form.ocupado} onclick={() => retirar(x)}>
                    Dejar de llevarlo
                  </button>
                {/if}
              </div>
            {/if}
            <details>
              <summary>Lecturas</summary>
              <ul>
                {#each x.lecturas as l (l.id)}
                  <li>
                    {fecha(l.fecha)}: marcaba {numero(l.marca)}
                    {x.unidad}
                    <span class="muted">
                      {[l.cambio ? `contador nuevo: ${l.motivo}` : '', l.usuario].filter(Boolean).join(' · ')}
                    </span>
                  </li>
                {/each}
              </ul>
            </details>
          </div>
        {/each}
        {#if haciendo?.que === 'nuevo'}
          <form onsubmit={guardar}>
            <div class="fila">
              <label>Qué cuenta <input required maxlength="60" placeholder="Kilómetros" bind:value={nombre} /></label>
              <label>Unidad <input class="corto" required maxlength="20" placeholder="km" bind:value={unidad} /></label>
              <label>Lo que marca <input type="number" min="0" step="any" required bind:value={marca} /></label>
            </div>
            {@render campos()}
          </form>
        {:else if !haciendo}
          {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
          {#if puedeEditar}
            {#if !lista.length}
              <p class="muted">Kilómetros, ciclos, piezas: lo que cuente esta máquina además de las horas.</p>
            {/if}
            <p><button class="btn" type="button" onclick={() => abrir('nuevo')}>Añadir un contador</button></p>
          {/if}
        {/if}
      </section>
    {/if}
  {/snippet}
</Cargando>

<style>
  form {
    display: grid;
    gap: 10px;
    margin: 8px 0;
  }
  label {
    display: grid;
    gap: 4px;
  }
  .corto {
    width: 90px;
  }
  .contador {
    display: grid;
    gap: 6px;
    padding: 8px 0;
    border-bottom: 1px solid var(--border);
    margin-bottom: 8px;
  }
  summary {
    cursor: pointer;
  }
  ul {
    padding-left: 18px;
  }
</style>
