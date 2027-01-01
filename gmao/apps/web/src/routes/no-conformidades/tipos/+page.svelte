<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import CamposCalidad from '#lib/features/calidad/CamposCalidad.svelte';
  import { GRAVEDADES, plazosDe, type Tipo } from '#lib/features/calidad/vista.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Los tipos de no conformidad: quién lleva las de cada uno, quién autoriza y en cuántos días hay que cerrarlas. */
  type Version = Tipo['versiones'][number];
  const G = Object.keys(GRAVEDADES) as (keyof typeof GRAVEDADES)[];
  const sesion = leerSesion();
  const puede = sesion.puede('maestros.gestionar');
  let vez = $state(0);
  const lista = $derived((void vez, api('GET', '/api/tipos-no-conformidad')));
  const personas = api('GET', '/api/asignables').catch(() => []);
  let editando = $state(false);
  let cual = $state<Tipo | null>(null);
  let nombre = $state('');
  let cuando = $state('');
  let minima = $state<keyof typeof GRAVEDADES | ''>('');
  let responsable = $state(0);
  let autoriza = $state(0);
  let desde = $state('');
  let dias = $state<Record<(typeof G)[number], number | null>>({ menor: null, mayor: null, critica: null });
  const form = new EstadoForm();

  function abrir(t: Tipo | null) {
    const v = t?.versiones[0];
    cual = t;
    [nombre, cuando, minima] = [v?.nombre ?? '', v?.cuando ?? '', v?.gravedad_minima ?? ''];
    [responsable, autoriza, desde] = [v?.responsable_id ?? 0, v?.autoriza_id ?? 0, fechaLocal()];
    dias = { menor: v?.dias_menor ?? null, mayor: v?.dias_mayor ?? null, critica: v?.dias_critica ?? null };
    form.error = '';
    editando = true;
  }
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const body = {
        ...{ nombre: nombre.trim(), cuando: cuando.trim(), gravedad_minima: minima || null },
        ...{ responsable_id: responsable || null, autoriza_id: autoriza || null, desde: desde || null },
        ...{ dias_menor: dias.menor, dias_mayor: dias.mayor, dias_critica: dias.critica },
      };
      if (cual)
        await api('PUT', '/api/tipos-no-conformidad/{id}', {
          params: { id: cual.id },
          body: { ...body, version: cual.versiones[0]!.numero },
        });
      else await api('POST', '/api/tipos-no-conformidad', { body });
      avisos.ok('Guardado');
      editando = false;
      vez++;
    });
  }
  const usar = (t: Tipo, activo: boolean) =>
    form.run(async () => {
      const { nombre, cuando, gravedad_minima, responsable_id, autoriza_id, numero, ...v } = t.versiones[0]!;
      await api('PUT', '/api/tipos-no-conformidad/{id}', {
        params: { id: t.id },
        body: {
          ...{ nombre, cuando, gravedad_minima, responsable_id, autoriza_id, version: numero, activo },
          ...{ dias_menor: v.dias_menor, dias_mayor: v.dias_mayor, dias_critica: v.dias_critica },
          // Si su último cambio todavía no valía, sigue valiendo desde ese día.
          desde: v.desde > fechaLocal() ? v.desde : null,
        },
      });
      avisos.ok(activo ? 'Ya se puede volver a poner' : 'Ya no se puede poner. Las que lo tienen lo conservan');
      vez++;
    });
  const reglas = (v: Version) =>
    [
      v.gravedad_minima ? `Como poco es ${GRAVEDADES[v.gravedad_minima].nombre.toLowerCase()}` : '',
      plazosDe(v) ? `Para cerrarla: ${plazosDe(v)}` : '',
      v.responsable ? `La lleva ${v.responsable}` : '',
      v.autoriza ? `Aceptarlo así lo autoriza ${v.autoriza}` : '',
    ].filter(Boolean);
</script>

<p><a href={resolve('/no-conformidades')}>← No conformidades</a></p>
<Cargando promesa={lista}>
  {#snippet children(l)}
    {#if editando}
      <form onsubmit={guardar}>
        <h1>{cual ? `Cambiar «${cual.versiones[0]!.nombre}»` : 'Nuevo tipo'}</h1>
        <label>Nombre<input required maxlength="80" placeholder="Material defectuoso" bind:value={nombre} /></label>
        <label>
          Cuándo se usa
          <input maxlength="500" placeholder="Lo que llega mal de un proveedor" bind:value={cuando} />
        </label>
        <div class="dos">
          <label>
            Quién las lleva
            <select bind:value={responsable}>
              <option value={0}>Se decide cada vez</option>
              {#await personas then ps}{#each ps as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}{/await}
            </select>
          </label>
          <label>
            Quién autoriza aceptarlo así
            <select bind:value={autoriza}>
              <option value={0}>Cualquiera que planifique</option>
              {#await personas then ps}{#each ps as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}{/await}
            </select>
          </label>
          <label>
            Como poco es
            <select bind:value={minima}>
              <option value="">Lo que se valore</option>
              {#each G as g (g)}<option value={g}>{GRAVEDADES[g].nombre}</option>{/each}
            </select>
          </label>
        </div>
        <fieldset>
          <legend>Días para cerrarla, desde que se vio</legend>
          <div class="tres">
            {#each G as g (g)}
              <label>{GRAVEDADES[g].nombre}<input type="number" min="0" max="730" bind:value={dias[g]} /></label>
            {/each}
          </div>
        </fieldset>
        <label class="corto">Vale desde<CampoFecha bind:value={desde} /></label>
        {#if cual}
          <p class="muted">Las que ya tienen este tipo siguen con las reglas de cuando se les puso.</p>
        {/if}
        {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
        <div class="fila">
          <button class="btn primario" disabled={form.ocupado}>Guardar</button>
          <button class="btn sutil" type="button" onclick={() => (editando = false)}>Cancelar</button>
        </div>
      </form>
    {:else}
      <div class="cabecera">
        <h1>Tipos de no conformidad</h1>
        {#if puede}
          <div class="herramientas">
            <button class="btn primario" type="button" onclick={() => abrir(null)}>
              <Icono nombre="plus" tamano={15} />Nuevo tipo
            </button>
          </div>
        {/if}
      </div>
      <p class="muted">Al apuntar una se elige su tipo, y con él sale quién la lleva y para cuándo tiene que estar.</p>
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      {#each l as t (t.id)}
        {@const v = t.versiones.find((x) => x.numero === t.vigente) ?? t.versiones[0]!}
        {@const ultima = t.versiones[0]!}
        <section>
          <h2>
            {v.nombre}
            {#if !t.activo}<span class="chapa gris">Retirado</span>
            {:else if ultima.desde > fechaLocal()}
              <span class="chapa aviso">{t.vigente === null ? 'Empieza' : 'Cambia'} el {fecha(ultima.desde)}</span>
            {/if}
          </h2>
          {#if v.cuando}<p>{v.cuando}</p>{/if}
          <ul>
            {#each reglas(v) as r (r)}<li>{r}</li>{:else}<li class="muted">
                Sin reglas: solo sirve para ordenar.
              </li>{/each}
          </ul>
          {#if puede}
            <p class="fila">
              <button class="btn" type="button" onclick={() => abrir(t)}>Cambiar</button>
              <button class="btn sutil" type="button" disabled={form.ocupado} onclick={() => void usar(t, !t.activo)}>
                {t.activo ? 'Dejar de usarlo' : 'Volver a usarlo'}
              </button>
            </p>
          {/if}
          {#if t.versiones.length > 1}
            <details>
              <summary>Cómo ha ido cambiando</summary>
              <ul>
                {#each t.versiones as x (x.numero)}
                  <li>
                    <b>Desde el {fecha(x.desde)}</b>
                    <span class="muted">{x.persona ? ` lo puso ${x.persona}` : ''}</span><br />
                    {[x.nombre, ...reglas(x)].join('. ')}
                  </li>
                {/each}
              </ul>
            </details>
          {/if}
        </section>
      {:else}
        <p class="muted">Todavía no hay ninguno. No hacen falta para apuntar no conformidades.</p>
      {/each}
      <CamposCalidad tipos={l} {puede} />
    {/if}
  {/snippet}
</Cargando>

<style>
  form {
    display: grid;
    gap: 14px;
    max-width: 760px;
  }
  label {
    display: grid;
    gap: 4px;
    align-content: start;
  }
  .corto {
    max-width: 220px;
  }
  .dos {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 14px;
  }
  .tres {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 140px));
    gap: 14px;
  }
  fieldset {
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    padding: 0 0 6px;
  }
  section {
    padding: 6px 0 14px;
    border-bottom: 1px solid var(--border);
  }
  h2 {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }
</style>
