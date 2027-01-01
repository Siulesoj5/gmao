<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Contar el almacén por partes: cada cuánto se cuenta cada grupo de repuestos, qué toca y qué tal coincide. */
  type Ciclo = Respuesta<'/api/almacen/recuentos/ciclo'>;
  type Regla = keyof Ciclo['reglas'];
  const sesion = leerSesion();
  const gestiona = sesion.puede('almacen.gestionar');
  const NOMBRES: Record<Regla, string> = {
    dias_criticos: 'Críticos',
    dias_a: 'Clase A',
    dias_b: 'Clase B',
    dias_c: 'Clase C',
    dias_resto: 'Los demás',
  };
  const CLAVES = Object.keys(NOMBRES) as Regla[];
  let carga = $state.raw(api('GET', '/api/almacen/recuentos/ciclo'));
  let reglas = $state<Ciclo['reglas'] | null>(null);
  let almacen = $state(0);
  let cuantos = $state(20);
  const form = new EstadoForm();
  const empezar = new EstadoForm();
  const enUso = (x: Ciclo) => CLAVES.some((k) => x.reglas[k] !== null);

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      if (!reglas) return;
      await api('PUT', '/api/almacen/recuentos/ciclo', { body: $state.snapshot(reglas) });
      avisos.ok('Guardado');
      reglas = null;
      carga = api('GET', '/api/almacen/recuentos/ciclo');
    });
  }
  function contar(e: SubmitEvent, x: Ciclo) {
    e.preventDefault();
    void empezar.run(async () => {
      const almacen_id = almacen || (x.almacenes[0]?.almacen_id ?? 0);
      const { id } = await api('POST', '/api/almacen/recuentos/ciclo', { body: { almacen_id, cuantos } });
      await goto(resolve('/almacen/recuentos/[id]', { id: String(id) }));
    });
  }
</script>

<section>
  <h2>Contar por partes</h2>
  <p class="muted">Unos pocos repuestos cada vez, y más a menudo los que más importan.</p>
  <Cargando promesa={carga}>
    {#snippet children(x)}
      {#if reglas}
        <form class="formulario" onsubmit={guardar}>
          <p class="muted">
            Cada cuántos días se cuenta cada uno. Vacío: no se cuenta por partes. Las clases son las de la última
            <a href={resolve('/almacen/analisis')}>clasificación guardada</a>.
          </p>
          <div class="dias">
            {#each CLAVES as k (k)}
              <label>
                {NOMBRES[k]}
                <input type="number" min="1" max="1825" step="1" placeholder="No" bind:value={reglas[k]} />
              </label>
            {/each}
          </div>
          {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado}>Guardar</button>
            <button class="btn" type="button" onclick={() => (reglas = null)}>Cancelar</button>
          </div>
        </form>
      {:else}
        {#if enUso(x)}
          <div class="tabla-ancha">
            <table>
              <thead>
                <tr>
                  <th>Repuestos</th><th>Se cuentan</th><th class="num">Toca contar</th><th class="num">
                    Coincidían este año
                  </th>
                </tr>
              </thead>
              <tbody>
                {#each x.grupos.filter((g) => g.articulos || x.reglas[g.grupo] !== null) as g (g.grupo)}
                  {@const dias = x.reglas[g.grupo]}
                  <tr>
                    <td>{NOMBRES[g.grupo]}</td>
                    <td>{dias === null ? 'No' : dias === 1 ? 'Cada día' : `Cada ${dias} días`}</td>
                    <td class="num">{g.tocan} de {g.articulos}</td>
                    <td class="num">
                      {g.contados ? `${numero(Math.round((g.bien / g.contados) * 1000) / 10)}\u00a0%` : 'Sin contar'}
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
          {#if !x.almacenes.length}
            <p><span class="chapa bien">Al día</span> Ahora no toca contar nada.</p>
          {:else if gestiona}
            <form class="empezar" onsubmit={(e) => contar(e, x)}>
              <label>
                Almacén
                <select
                  value={almacen || x.almacenes[0]?.almacen_id}
                  onchange={(e) => (almacen = Number(e.currentTarget.value))}
                >
                  {#each x.almacenes as a (a.almacen_id)}
                    <option value={a.almacen_id}>{a.almacen} (toca {a.tocan})</option>
                  {/each}
                </select>
              </label>
              <label>Cuántos <input type="number" min="1" max="500" step="1" required bind:value={cuantos} /></label>
              <button class="btn primario" disabled={empezar.ocupado}>Contar lo que toca</button>
            </form>
            {#if empezar.error}<p class="error" role="alert">{empezar.error}</p>{/if}
          {/if}
        {/if}
        {#if gestiona}
          <button class="btn" type="button" onclick={() => (reglas = { ...x.reglas })}>
            {enUso(x) ? 'Cambiar cada cuánto' : 'Elegir cada cuánto se cuentan'}
          </button>
        {/if}
      {/if}
    {/snippet}
  </Cargando>
</section>

<style>
  section {
    margin: 8px 0 28px;
  }
  .dias {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
    gap: 12px;
  }
  .dias label,
  .empezar label {
    min-width: 0;
  }
  .empezar {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: 12px;
    margin: 12px 0;
  }
  .empezar input {
    width: 90px;
  }
</style>
