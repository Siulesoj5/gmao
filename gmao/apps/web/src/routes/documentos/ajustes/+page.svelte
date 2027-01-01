<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { type EnLista, TIPOS } from '#lib/features/documentos/etiquetas.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaLocal } from '#lib/ui/formato.ts';
  import Interruptor from '#lib/ui/Interruptor.svelte';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Cómo son los códigos de cada tipo de documento y qué datos de más se apuntan en su ficha. */
  type Campo = Respuesta<'/api/documentos/ajustes'>['campos'][number];
  const decide = leerSesion().puede('documentos.aprobar');
  let vez = $state(0);
  const datos = $derived((void vez, api('GET', '/api/documentos/ajustes')));
  const form = new EstadoForm();

  const CLASES = {
    texto: 'Un texto',
    numero: 'Un número',
    fecha: 'Una fecha',
    lista: 'Una opción de una lista',
    si_no: 'Sí o no',
    documento: 'Otro documento',
  } as const;
  const CUANDO = {
    nunca: 'Puede faltar',
    ficha: 'No puede faltar en la ficha',
    aprobar: 'No puede faltar al enviarlo a aprobar',
  } as const;

  let panel = $state<'' | 'codigo' | 'dato'>('');
  // Códigos.
  let tipo = $state<EnLista['tipo']>('manual');
  let prefijo = $state('');
  let conAnio = $state(false);
  let cifras = $state(3);
  const ejemplo = $derived(
    `${prefijo.trim().toUpperCase()}${conAnio ? `${fechaLocal().slice(0, 4)}-` : ''}${'1'.padStart(cifras, '0')}`,
  );
  // Datos.
  let campo = $state.raw<Campo | null>(null);
  let nombre = $state('');
  let clase = $state<Campo['clase']>('texto');
  let opciones = $state('');
  let deTipo = $state('');
  let cuando = $state<Campo['cuando']>('nunca');

  function abrirCodigo(c?: Respuesta<'/api/documentos/ajustes'>['codigos'][number]) {
    [tipo, prefijo, conAnio, cifras] = [c?.tipo ?? 'manual', c?.prefijo ?? '', c?.con_anio ?? false, c?.cifras ?? 3];
    panel = 'codigo';
    form.error = '';
  }
  function abrirDato(k: Campo | null) {
    campo = k;
    [nombre, clase, cuando] = [k?.nombre ?? '', k?.clase ?? 'texto', k?.cuando ?? 'nunca'];
    [opciones, deTipo] = [k?.opciones.join('\n') ?? '', k?.tipo ?? ''];
    panel = 'dato';
    form.error = '';
  }
  const guardar = (que: () => Promise<unknown>, dicho: string) =>
    form.run(async () => {
      await que();
      avisos.ok(dicho);
      panel = '';
      vez++;
    });
  const enviarCodigo = (e: SubmitEvent) => {
    e.preventDefault();
    void guardar(
      () =>
        api('PUT', '/api/documentos/ajustes/codigos', {
          body: { tipo, prefijo: prefijo.trim(), con_anio: conAnio, cifras },
        }),
      'Guardado. Vale para los documentos nuevos',
    );
  };
  const aMano = (t: EnLista['tipo']) =>
    guardar(
      () => api('PUT', '/api/documentos/ajustes/codigos', { body: { tipo: t } }),
      'Esos códigos se escriben otra vez a mano',
    );
  const lista = () =>
    opciones
      .split('\n')
      .map((x) => x.trim())
      .filter(Boolean);
  const enviarDato = (e: SubmitEvent) => {
    e.preventDefault();
    const k = campo;
    const body = { nombre: nombre.trim(), cuando, ...(clase === 'lista' ? { opciones: lista() } : {}) };
    void guardar(
      () =>
        k
          ? api('PUT', '/api/documentos/ajustes/campos/{id}', { params: { id: k.id }, body })
          : api('POST', '/api/documentos/ajustes/campos', { body: { ...body, clase, tipo: deTipo || null } }),
      'Guardado',
    );
  };
  const pedir = (k: Campo, retirado: boolean) =>
    guardar(
      () =>
        api('PUT', '/api/documentos/ajustes/campos/{id}', {
          params: { id: k.id },
          body: { nombre: k.nombre, opciones: k.opciones, cuando: k.cuando, retirado },
        }),
      retirado ? 'Ya no se pide. Lo que había apuntado se sigue viendo' : 'Se vuelve a pedir',
    );
</script>

<nav class="migas" aria-label="Dónde estás">
  <a href={resolve('/documentos')}><Icono nombre="file-text" tamano={15} />Documentos</a>
</nav>
<h1>Códigos y datos propios</h1>
{#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
<Cargando promesa={datos}>
  {#snippet children(d)}
    <section>
      <h2>Códigos que se ponen solos</h2>
      {#if d.codigos.length}
        <ul>
          {#each d.codigos as c (c.tipo)}
            <li>
              <b>{TIPOS[c.tipo]}</b>
              <span class="muted">El próximo será</span>
              <span class="codigo">{c.siguiente}</span>
              {#if decide}
                <button class="btn sutil" type="button" onclick={() => abrirCodigo(c)}>Cambiar</button>
                <button class="btn sutil" type="button" disabled={form.ocupado} onclick={() => void aMano(c.tipo)}>
                  Escribirlos a mano
                </button>
              {/if}
            </li>
          {/each}
        </ul>
      {:else}
        <p class="muted">Ahora el código de cada documento se escribe a mano.</p>
      {/if}
      {#if panel === 'codigo'}
        <form class="formulario" onsubmit={enviarCodigo}>
          <label class="campo">
            <span><Icono nombre="file-text" tamano={16} />Tipo de documento</span>
            <select bind:value={tipo}>
              {#each Object.entries(TIPOS) as [v, n] (v)}<option value={v}>{n}</option>{/each}
            </select>
          </label>
          <label class="campo">
            <span><Icono nombre="hash" tamano={16} />Empieza por</span>
            <input required maxlength="10" placeholder="MAN-" bind:value={prefijo} />
          </label>
          <div class="campo">
            <span><Icono nombre="calendar-check" tamano={16} />Lleva el año</span><Interruptor
              bind:marcado={conAnio}
              texto={conAnio ? 'Sí, y el número empieza de nuevo cada año' : 'No'}
              etiqueta="Lleva el año"
            />
          </div>
          <label class="campo">
            <span><Icono nombre="hash" tamano={16} />Cifras del número</span>
            <select bind:value={cifras}>
              {#each [2, 3, 4, 5] as n (n)}<option value={n}>{n}</option>{/each}
            </select>
          </label>
          {#if prefijo.trim()}<p>Quedan así: <span class="codigo">{ejemplo}</span></p>{/if}
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado}>Guardar</button>
            <button class="btn sutil" type="button" onclick={() => (panel = '')}>Cancelar</button>
          </div>
        </form>
      {:else if decide}
        <button class="btn" type="button" onclick={() => abrirCodigo()}>
          <Icono nombre="plus" tamano={15} />Poner los de un tipo
        </button>
      {/if}
    </section>

    <section>
      <h2>Datos propios de la ficha</h2>
      {#if d.campos.length}
        <ul>
          {#each d.campos as k (k.id)}
            <li>
              <b>{k.nombre}</b>
              {#if k.retirado}<span class="chapa gris">Ya no se pide</span>{/if}
              <span class="muted">
                {CLASES[k.clase]}{k.clase === 'lista' ? ` (${k.opciones.join(', ')})` : ''}. {k.tipo
                  ? `Solo en: ${TIPOS[k.tipo as EnLista['tipo']].toLowerCase()}`
                  : 'En todos los documentos'}. {CUANDO[k.cuando]}.
              </span>
              {#if decide}
                {#if !k.retirado}
                  <button class="btn sutil" type="button" onclick={() => abrirDato(k)}>Cambiar</button>
                {/if}
                <button
                  class="btn sutil"
                  type="button"
                  disabled={form.ocupado}
                  onclick={() => void pedir(k, !k.retirado)}
                >
                  {k.retirado ? 'Volver a pedirlo' : 'Dejar de pedirlo'}
                </button>
              {/if}
            </li>
          {/each}
        </ul>
      {:else}
        <p class="muted">
          Añade aquí lo que quieras apuntar de tus documentos y no esté en la ficha, por ejemplo la estantería donde se
          guarda el original.
        </p>
      {/if}
      {#if panel === 'dato'}
        <form class="formulario" onsubmit={enviarDato}>
          <label class="campo">
            <span><Icono nombre="pencil" tamano={16} />Cómo se llama</span>
            <input required maxlength="60" bind:value={nombre} />
          </label>
          {#if !campo}
            <label class="campo">
              <span><Icono nombre="shapes" tamano={16} />Qué es</span>
              <select bind:value={clase}>
                {#each Object.entries(CLASES) as [v, n] (v)}<option value={v}>{n}</option>{/each}
              </select>
              <small class="muted">Después no se puede cambiar.</small>
            </label>
            <label class="campo">
              <span><Icono nombre="file-text" tamano={16} />En qué documentos</span>
              <select bind:value={deTipo}>
                <option value="">En todos</option>
                {#each Object.entries(TIPOS) as [v, n] (v)}<option value={v}>{n}</option>{/each}
              </select>
            </label>
          {/if}
          {#if clase === 'lista'}
            <label class="campo">
              <span><Icono nombre="list" tamano={16} />Opciones, una en cada línea</span>
              <textarea required rows="4" bind:value={opciones}></textarea>
            </label>
          {/if}
          <label class="campo">
            <span><Icono nombre="shield-check" tamano={16} />¿Puede faltar?</span>
            <select bind:value={cuando}>
              {#each Object.entries(CUANDO) as [v, n] (v)}<option value={v}>{n}</option>{/each}
            </select>
          </label>
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado}>Guardar</button>
            <button class="btn sutil" type="button" onclick={() => (panel = '')}>Cancelar</button>
          </div>
        </form>
      {:else if decide}
        <button class="btn" type="button" onclick={() => abrirDato(null)}>
          <Icono nombre="plus" tamano={15} />Añadir un dato
        </button>
      {/if}
    </section>
  {/snippet}
</Cargando>

<style>
  section {
    margin-bottom: 28px;
  }
  form {
    max-width: 760px;
    margin: 12px 0;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 0 0 12px;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 10px;
    padding: 8px 0;
    border-bottom: 1px solid var(--border);
  }
</style>
