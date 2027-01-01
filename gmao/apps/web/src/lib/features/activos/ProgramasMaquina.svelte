<script lang="ts">
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Qué programa lleva cada autómata, pantalla o variador de la máquina, qué versión y dónde está su copia. */
  let { activo, puedeEditar }: { activo: number; puedeEditar: boolean } = $props();
  type Programa = Respuesta<'/api/activos/{id}/programas'>[number];
  const TIPOS: Record<Programa['tipo'], string> = {
    automata: 'Autómata',
    pantalla: 'Pantalla',
    variador: 'Variador',
    robot: 'Robot',
    control_numerico: 'Control numérico',
    otro: 'Otro',
  };
  const nuevo = () => ({
    tipo: 'automata' as Programa['tipo'],
    nombre: '',
    referencia: '',
    herramienta: '',
    acceso: '',
  });
  const sinVersion = () => ({ version: '', firmware: '', fecha: '', motivo: '', adjunto_id: null as number | null });

  let vez = $state(0);
  /** Qué se está escribiendo: un programa nuevo, los datos de uno o su versión nueva. */
  let abierto = $state<{ que: 'nuevo' | 'datos' | 'version'; p?: Programa } | null>(null);
  let p = $state(nuevo());
  let v = $state(sinVersion());
  let archivos = $state<Respuesta<'/api/adjuntos'>>([]);
  const form = new EstadoForm();
  const params = $derived({ id: activo });
  const datos = $derived((void vez, api('GET', '/api/activos/{id}/programas', { params })));

  async function abrir(que: 'nuevo' | 'datos' | 'version', x?: Programa) {
    form.error = '';
    p = x
      ? { tipo: x.tipo, nombre: x.nombre, referencia: x.referencia, herramienta: x.herramienta, acceso: x.acceso }
      : nuevo();
    v = sinVersion();
    abierto = { que, p: x };
    if (que !== 'datos') archivos = await api('GET', '/api/adjuntos', { query: { entidad: 'activo', id: activo } });
  }
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    const { que, p: x } = abierto!;
    const version = { ...v, fecha: v.fecha || null };
    void form.run(async () => {
      if (que === 'nuevo') await api('POST', '/api/activos/{id}/programas', { params, body: { ...p, ...version } });
      else {
        const suyo = { id: activo, programa: x!.id };
        if (que === 'datos')
          await api('PUT', '/api/activos/{id}/programas/{programa}', {
            params: suyo,
            body: { ...p, retirado: !!x!.retirado },
          });
        else await api('POST', '/api/activos/{id}/programas/{programa}/versiones', { params: suyo, body: version });
      }
      avisos.ok('Guardado');
      abierto = null;
      vez++;
    });
  }
  const retirar = (x: Programa, retirado: boolean) =>
    void form.run(async () => {
      const { tipo, nombre, referencia, herramienta, acceso } = x;
      await api('PUT', '/api/activos/{id}/programas/{programa}', {
        params: { id: activo, programa: x.id },
        body: { ...{ tipo, nombre, referencia, herramienta, acceso }, retirado },
      });
      vez++;
    });
</script>

{#snippet formulario()}
  <form class="formulario" onsubmit={guardar}>
    {#if abierto!.que !== 'version'}
      <label class="campo">
        <span><Icono nombre="cpu" tamano={16} />Qué es</span>
        <select bind:value={p.tipo}>
          {#each Object.entries(TIPOS) as [k, t] (k)}<option value={k}>{t}</option>{/each}
        </select>
      </label>
      <label class="campo">
        <span><Icono nombre="tag" tamano={16} />Qué equipo</span>
        <input required maxlength="100" placeholder="El del cuadro principal" bind:value={p.nombre} />
      </label>
      <label class="campo">
        <span><Icono nombre="hash" tamano={16} />Modelo o referencia</span>
        <input maxlength="100" bind:value={p.referencia} />
      </label>
      <label class="campo">
        <span><Icono nombre="wrench" tamano={16} />Con qué se abre</span>
        <input maxlength="200" placeholder="El programa del fabricante y su versión" bind:value={p.herramienta} />
      </label>
      <label class="campo">
        <span><Icono nombre="lock" tamano={16} />Quién tiene acceso</span>
        <input maxlength="200" placeholder="Quién guarda la clave, nunca la clave" bind:value={p.acceso} />
      </label>
    {/if}
    {#if abierto!.que !== 'datos'}
      <label class="campo">
        <span><Icono nombre="copy" tamano={16} />Versión del programa</span>
        <input required maxlength="60" bind:value={v.version} />
      </label>
      <label class="campo">
        <span><Icono nombre="cpu" tamano={16} />Versión del equipo (firmware)</span>
        <input maxlength="60" bind:value={v.firmware} />
      </label>
      <label class="campo">
        <span><Icono nombre="calendar" tamano={16} />Desde cuándo</span><CampoFecha bind:value={v.fecha} />
      </label>
      <label class="campo">
        <span><Icono nombre="pencil" tamano={16} />Por qué se ha cambiado</span>
        <input maxlength="300" required={abierto!.que === 'version'} bind:value={v.motivo} />
      </label>
      <label class="campo">
        <span><Icono nombre="archive" tamano={16} />La copia</span>
        <select bind:value={v.adjunto_id}>
          <option value={null}>Sin copia</option>
          {#each archivos as x (x.id)}<option value={x.id}>{x.nombre}</option>{/each}
        </select>
        <small class="muted">Súbela antes en «Fotos y documentos».</small>
      </label>
    {/if}
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <div class="fila">
      <button class="btn primario" disabled={form.ocupado}>Guardar</button>
      <button class="btn sutil" type="button" onclick={() => (abierto = null)}>Cancelar</button>
    </div>
  </form>
{/snippet}

<section>
  <h2>Programas <span class="muted">· autómatas, pantallas y variadores</span></h2>
  <Cargando promesa={datos}>
    {#snippet children(lista)}
      {#each lista as x (x.id)}
        {@const ultima = x.versiones[0]}
        <article>
          <h3>
            {x.nombre} <span class="muted">{TIPOS[x.tipo]}{x.referencia ? ` · ${x.referencia}` : ''}</span>
            {#if x.retirado}<span class="chapa gris">Ya no está, desde el {fecha(x.retirado)}</span>{/if}
          </h3>
          {#if x.herramienta}<p class="muted">Se abre con {x.herramienta}.</p>{/if}
          {#if x.acceso}<p class="muted">Acceso: {x.acceso}.</p>{/if}
          <ul>
            {#each x.versiones as y (y.id)}
              <li>
                <span>
                  <strong>Versión {y.version}</strong>
                  {y.firmware ? `, firmware ${y.firmware}` : ''}
                  <span class="muted">desde el {fecha(y.fecha)}{y.motivo ? `. ${y.motivo}` : ''}</span>
                </span>
                {#if y.adjunto_id}
                  <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- es un archivo de la API -->
                  <a href="/api/adjuntos/{y.adjunto_id}" title="Huella SHA-256: {y.huella ?? '—'}">{y.archivo}</a>
                {:else if y === ultima && !x.retirado}<span class="chapa aviso">Sin copia</span>{/if}
              </li>
            {/each}
          </ul>
          {#if abierto?.p?.id === x.id}{@render formulario()}
          {:else if puedeEditar}
            <div class="fila">
              {#if !x.retirado}
                <button class="btn" type="button" onclick={() => abrir('version', x)}>
                  Se ha cargado otra versión
                </button>
                <button class="btn sutil" type="button" onclick={() => abrir('datos', x)}>Cambiar</button>
              {/if}
              <button class="btn sutil" type="button" disabled={form.ocupado} onclick={() => retirar(x, !x.retirado)}>
                {x.retirado ? 'Vuelve a estar' : 'Ya no está'}
              </button>
            </div>
          {/if}
        </article>
      {:else}<p class="muted">Ninguno apuntado. Con la copia a mano, un autómata averiado se cambia antes.</p>
      {/each}
      {#if abierto?.que === 'nuevo'}{@render formulario()}
      {:else if puedeEditar}
        <p><button class="btn" type="button" onclick={() => abrir('nuevo')}>Apuntar un programa</button></p>
      {/if}
    {/snippet}
  </Cargando>
</section>

<style>
  section {
    margin-top: 32px;
    max-width: 760px;
  }
  article {
    margin-bottom: 16px;
  }
  h3 {
    margin: 0 0 4px;
  }
  article p {
    margin: 2px 0;
  }
  ul {
    display: grid;
    gap: 6px;
    margin: 8px 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 12px;
    align-items: baseline;
    justify-content: space-between;
    overflow-wrap: anywhere;
  }
</style>
