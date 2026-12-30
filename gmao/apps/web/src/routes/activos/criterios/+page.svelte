<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Los criterios con los que se decide la criticidad de las máquinas de la organización. */
  type Metodo = Respuesta<'/api/criticidad/metodo'>;
  let metodo = $state<Metodo | null>(null);
  let motivo = $state('');
  let nuevo = $state('');
  const form = new EstadoForm();
  const leer = async () => {
    metodo = await api('GET', '/api/criticidad/metodo');
    motivo = '';
  };
  const carga = leer();
  const total = $derived(metodo?.criterios.reduce((n, x) => n + (x.peso || 0), 0) ?? 0);
  const LIMITES = [
    ['media', 'Media'],
    ['alta', 'Alta'],
    ['critica', 'Crítica'],
  ] as const;

  function anadir() {
    const nombre = nuevo.trim();
    if (!nombre || !metodo) return;
    const usadas = new Set(metodo.criterios.map((x) => x.clave));
    let n = 1;
    while (usadas.has(`propio_${n}`)) n++;
    metodo.criterios.push({ clave: `propio_${n}`, nombre, peso: 10, veto: null });
    nuevo = '';
  }
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    const { version, criterios, limites } = $state.snapshot(metodo!) as Metodo;
    void form.run(async () => {
      await api('PUT', '/api/criticidad/metodo', { body: { version, criterios, limites, motivo: motivo.trim() } });
      avisos.ok('Criterios guardados. Valen para las evaluaciones que se hagan desde ahora');
      await leer();
    });
  }
</script>

<p><a href={resolve('/activos')}>← Máquinas</a></p>
<h1>Criterios de criticidad</h1>
<p>
  Cada criterio se puntúa de 1 a 5 y se hace la media según su peso. Los que tienen «crítica desde» hacen crítica la
  máquina por sí solos, aunque la media sea baja.
</p>
<Cargando promesa={carga}>
  {#if metodo}
    <form onsubmit={guardar}>
      <fieldset class="limpio" disabled={!metodo.puede_cambiar || form.ocupado}>
        <table>
          <thead>
            <tr><th>Criterio</th><th class="num">Peso</th><th class="num">Cuenta</th><th>Crítica desde</th></tr>
          </thead>
          <tbody>
            {#each metodo.criterios as x (x.clave)}
              <tr>
                <td>{x.nombre}</td>
                <td class="num">
                  <input
                    type="number"
                    required
                    min="0"
                    max="100"
                    step="1"
                    aria-label="Peso de {x.nombre}"
                    bind:value={x.peso}
                  />
                </td>
                <td class="num">{total ? Math.round((100 * (x.peso || 0)) / total) : 0} %</td>
                <td>
                  <select aria-label="{x.nombre}: crítica desde" bind:value={x.veto}>
                    {#if x.clave !== 'seguridad'}<option value={null}>Nunca</option>{/if}
                    {#each [2, 3, 4, 5] as n (n)}<option value={n}>{n} puntos</option>{/each}
                  </select>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
        <h2>Desde qué media</h2>
        <div class="fila">
          {#each LIMITES as [k, n] (k)}
            <label>
              {n} <input type="number" required min="1" max="5" step="0.1" bind:value={metodo.limites[k]} />
            </label>
          {/each}
        </div>
        {#if metodo.puede_cambiar}
          <h2>Cambiar los criterios</h2>
          <div class="fila">
            <input placeholder="Otro criterio" aria-label="Otro criterio" maxlength="80" bind:value={nuevo} />
            <button class="btn" type="button" disabled={!nuevo.trim()} onclick={anadir}>Añadir</button>
          </div>
          <label class="motivo">
            Por qué se cambian <input required maxlength="300" bind:value={motivo} />
          </label>
          {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
          <button class="btn primario">Guardar</button>
        {/if}
      </fieldset>
    </form>
    {#if !metodo.puede_cambiar}<p class="muted">Los cambia quien administra la organización.</p>{/if}
  {/if}
</Cargando>

<style>
  .limpio {
    border: 0;
    padding: 0;
    margin: 0;
    min-width: 0;
  }
  input[type='number'] {
    width: 80px;
  }
  .motivo {
    display: grid;
    gap: 4px;
    max-width: 520px;
    margin: 16px 0;
  }
</style>
