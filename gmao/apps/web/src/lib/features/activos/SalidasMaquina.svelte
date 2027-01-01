<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { dondeEsta, MOTIVOS_SALIDA, type Salida, tarda } from './salidas.ts';

  /** Si la máquina está fuera de su sitio, dónde y con quién, y las veces que ha salido. */
  let { activo, baja, puedeEditar }: { activo: number; baja: boolean; puedeEditar: boolean } = $props();
  const sesion = leerSesion();
  const params = $derived({ id: activo });
  let version = $state(0);
  const datos = $derived((void version, api('GET', '/api/activos/{id}/salidas', { params })));
  let haciendo = $state<'' | 'sale' | 'vuelve' | 'fecha'>('');
  let motivo = $state<Salida['motivo']>('prestada');
  let donde = $state('');
  let quien = $state('');
  let dia = $state('');
  let vuelve = $state('');
  let como = $state<'bien' | 'mal'>('bien');
  let nota = $state('');
  const form = new EstadoForm();
  const hoy = fechaLocal();
  const gente = $derived(
    haciendo === 'sale'
      ? Promise.all([
          api('GET', '/api/turnos')
            .then((t) => t.personas)
            .catch(() => []),
          sesion.puede('proveedores.ver') ? api('GET', '/api/proveedores').catch(() => []) : Promise.resolve([]),
        ])
      : Promise.resolve([[], []] as const),
  );

  const abrir = (que: typeof haciendo) => {
    [haciendo, donde, quien, dia, vuelve, como, nota, form.error] = [que, '', '', hoy, '', 'bien', '', ''];
  };
  function guardar(e: SubmitEvent, fuera: Salida | undefined) {
    e.preventDefault();
    void form.run(async () => {
      if (haciendo === 'sale') {
        const id = Number(quien.slice(1)) || null;
        await api('POST', '/api/activos/{id}/salidas', {
          params,
          body: {
            ...{ motivo, donde: donde.trim(), salida: dia, vuelve: vuelve || null, nota: nota.trim() },
            ...(quien.startsWith('p') ? { proveedor_id: id } : { persona_id: id }),
          },
        });
      } else if (fuera) {
        const suyos = { ...params, salida: fuera.id };
        if (haciendo === 'vuelve')
          await api('POST', '/api/activos/{id}/salidas/{salida}/vuelta', {
            params: suyos,
            body: { como, vuelta: dia, nota: nota.trim() },
          });
        else
          await api('PUT', '/api/activos/{id}/salidas/{salida}', {
            params: suyos,
            body: { vuelve, motivo: nota.trim() },
          });
      }
      avisos.ok('Apuntado');
      haciendo = '';
      version++;
    });
  }
</script>

<section>
  <h2>Dónde está</h2>
  <Cargando promesa={datos}>
    {#snippet children(lista)}
      {@const fuera = lista.find((x) => !x.vuelta)}
      {@const antes = lista.filter((x) => x.vuelta)}
      {#if fuera}
        <p>
          <span class="chapa {tarda(fuera) ? 'alerta' : 'aviso'}">
            {tarda(fuera) ? 'Tenía que haber vuelto' : 'Fuera de su sitio'}
          </span>
          {dondeEsta(fuera)} <span class="muted">Salió el {fecha(fuera.salida)}.</span>
          {#if fuera.nota}<br /><span class="muted">{fuera.nota}</span>{/if}
        </p>
      {:else}<p class="muted">En su sitio.</p>{/if}
      {#if haciendo}
        <form onsubmit={(e) => guardar(e, fuera)}>
          {#if haciendo === 'sale'}
            <label>
              Por qué sale
              <select bind:value={motivo}>
                {#each Object.entries(MOTIVOS_SALIDA) as [v, n] (v)}<option value={v}>{n}</option>{/each}
              </select>
            </label>
            <label>Dónde va a estar <input required maxlength="160" bind:value={donde} /></label>
            <label>
              Quién responde de ella
              <select required bind:value={quien}>
                <option value="">Elige…</option>
                {#await gente then [personas, proveedores]}
                  <optgroup label="De la casa">
                    {#each personas as p (p.id)}<option value="u{p.id}">{p.nombre}</option>{/each}
                  </optgroup>
                  {#if proveedores.length}
                    <optgroup label="Proveedores">
                      {#each proveedores as p (p.id)}<option value="p{p.id}">{p.nombre}</option>{/each}
                    </optgroup>
                  {/if}
                {/await}
              </select>
            </label>
            <label>Qué día salió <CampoFecha max={hoy} bind:value={dia} /></label>
            <label>Cuándo vuelve, si se sabe <CampoFecha min={dia} bind:value={vuelve} /></label>
          {:else if haciendo === 'vuelve'}
            <label>
              Cómo vuelve
              <select bind:value={como}>
                <option value="bien">Bien</option>
                <option value="mal">Le pasa algo</option>
              </select>
            </label>
            <label>Qué día volvió <CampoFecha max={hoy} bind:value={dia} /></label>
          {:else}<label>Cuándo vuelve <CampoFecha required min={hoy} bind:value={vuelve} /></label>{/if}
          <label>
            {haciendo === 'fecha' ? 'Por qué cambia' : como === 'mal' ? 'Qué le pasa' : 'Nota (opcional)'}
            <input required={haciendo === 'fecha' || como === 'mal'} maxlength="300" bind:value={nota} />
          </label>
          {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado}>Guardar</button>
            <button class="btn sutil" type="button" onclick={() => (haciendo = '')}>Cancelar</button>
          </div>
        </form>
      {:else if puedeEditar}
        <p class="fila">
          {#if fuera}
            <button class="btn" type="button" onclick={() => abrir('vuelve')}>Ha vuelto</button>
            <button class="btn sutil" type="button" onclick={() => abrir('fecha')}>Cambiar cuándo vuelve</button>
          {:else if !baja}
            <button class="btn" type="button" onclick={() => abrir('sale')}>Sale de su sitio</button>
          {/if}
        </p>
      {/if}
      {#if !fuera && antes[0]?.como_vuelve === 'mal' && sesion.puede('ordenes.avisar')}
        <p>
          La última vez volvió mal: {antes[0].nota_vuelta}.
          <a href="{resolve('/ordenes')}?nueva=1&activo_id={activo}">Avisar de una avería</a>
        </p>
      {/if}
      {#if antes.length}
        <details>
          <summary>Otras veces que ha salido ({antes.length})</summary>
          <ul>
            {#each antes as x (x.id)}
              <li>
                {MOTIVOS_SALIDA[x.motivo]}: {x.donde}, del {fecha(x.salida)} al {fecha(x.vuelta)}
                <span class="muted">
                  {[x.quien, x.como_vuelve === 'mal' ? `volvió mal: ${x.nota_vuelta}` : x.nota_vuelta]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </li>
            {/each}
          </ul>
        </details>
      {/if}
    {/snippet}
  </Cargando>
</section>

<style>
  section {
    margin-top: 32px;
  }
  form {
    display: grid;
    gap: 12px;
    max-width: 560px;
  }
  label {
    display: grid;
    gap: 4px;
  }
  ul {
    display: grid;
    gap: 6px;
    padding-left: 18px;
  }
</style>
