<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import type { Respuesta } from '#lib/api/client.ts';
  import EditorPanel from '#lib/features/inicio/EditorPanel.svelte';
  import Pantallas from '#lib/features/inicio/Pantallas.svelte';
  import Panel from '#lib/features/inicio/Panel.svelte';
  import { BLOQUES, type Pieza } from '#lib/features/inicio/panel.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Los paneles que la organización prepara para los suyos: para todos o para cada perfil, con sus versiones. */
  type Datos = Respuesta<'/api/paneles'>;
  type Plantilla = Datos['plantillas'][number];
  const PERFILES: Record<Plantilla['perfil'], string> = {
    '': 'Todos',
    administrador: 'Administración',
    responsable: 'Responsables',
    tecnico: 'Técnicos',
    operador: 'Operadores',
    consulta: 'Solo consulta',
  };
  let vez = $state(0);
  const datos = $derived((void vez, api('GET', '/api/paneles')));
  let editando = $state(false);
  /** La que se cambia; null si es nueva. */
  let cual = $state<Plantilla | null>(null);
  let nombre = $state('');
  let perfil = $state<Plantilla['perfil']>('');
  let piezas = $state<Pieza[]>([]);
  let ver = $state(false);
  const form = new EstadoForm();

  function abrir(p: Plantilla | null, copia?: Plantilla) {
    const de = p ?? copia;
    cual = p;
    nombre = p ? p.nombre : copia ? `${copia.nombre} (copia)` : '';
    perfil = de?.perfil ?? '';
    piezas = (
      de?.versiones[0]?.bloques ??
      (['cifras', 'por_hacer'] as const).map((b) => ({ bloque: b, tamano: BLOQUES[b].tamano, fijo: false }))
    ).map((x) => ({ ...x }));
    [editando, ver] = [true, false];
    form.error = '';
  }
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    const publica = (e.submitter as HTMLButtonElement | null)?.value === 'publicar';
    void form.run(async () => {
      const body = { nombre: nombre.trim(), perfil, bloques: piezas };
      let id = cual?.id ?? 0;
      let version = 1;
      if (cual)
        ({ version } = await api('PUT', '/api/paneles/{id}', {
          params: { id },
          body: { ...body, version: cual.versiones[0]!.numero },
        }));
      else ({ id } = await api('POST', '/api/paneles', { body }));
      if (publica) await api('POST', '/api/paneles/{id}/publicar', { params: { id }, body: { version } });
      avisos.ok(
        publica
          ? 'Guardado. Ya lo ven'
          : cual?.publicada
            ? 'Guardado. Siguen viendo el de antes'
            : 'Guardado. Todavía no lo ve nadie',
      );
      editando = false;
      vez++;
    });
  }
  const publicar = (id: number, version: number | null) =>
    form.run(async () => {
      await api('POST', '/api/paneles/{id}/publicar', { params: { id }, body: { version } });
      avisos.ok(version === null ? 'Ya no lo ve nadie' : 'Ya lo ven');
      vez++;
    });
  /** Las piezas que no le van a salir a ese perfil porque no tiene permiso. */
  const noVe = (d: Datos) => {
    const ve = d.perfiles.find((x) => x.perfil === perfil)?.ve;
    return ve ? piezas.filter((x) => !ve.includes(x.bloque)).map((x) => BLOQUES[x.bloque].nombre) : [];
  };
  const queLleva = (l: readonly Pieza[]) => l.map((x) => BLOQUES[x.bloque].nombre).join(', ');
</script>

<nav class="migas" aria-label="Dónde estás">
  <a href={resolve('/')}><Icono nombre="panel" tamano={15} />Mi resumen</a>
</nav>
<Cargando promesa={datos}>
  {#snippet children(d)}
    {#if editando}
      {@const fuera = noVe(d)}
      <form onsubmit={guardar}>
        <h1>{cual ? `Cambiar «${cual.nombre}»` : 'Nuevo panel'}</h1>
        {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
        <div class="datos">
          <label>Nombre<input required maxlength="60" bind:value={nombre} /></label>
          <label>
            Para quién
            <select bind:value={perfil} disabled={cual !== null && cual.publicada !== null}>
              {#each Object.entries(PERFILES) as [v, n] (v)}<option value={v}>{n}</option>{/each}
            </select>
          </label>
        </div>
        <EditorPanel bind:piezas disponibles={d.bloques} puedeFijar />
        {#if fuera.length}
          <p class="muted">A este perfil no le saldrá, porque no tiene permiso: {fuera.join(', ')}.</p>
        {/if}
        <div class="fila">
          <button class="btn primario" value="publicar" disabled={form.ocupado}>Guardar y enseñarlo</button>
          <button class="btn" value="guardar" disabled={form.ocupado}>Guardar sin enseñarlo</button>
          <button class="btn" type="button" aria-expanded={ver} onclick={() => (ver = !ver)}>
            {ver ? 'Quitar la prueba' : 'Ver cómo queda'}
          </button>
          <button class="btn sutil" type="button" onclick={() => (editando = false)}>Cancelar</button>
        </div>
      </form>
      {#if ver}
        <div class="prueba">
          <p class="muted">Así queda, con los datos que ves tú.</p>
          <Panel {piezas} />
        </div>
      {/if}
    {:else}
      <div class="cabecera">
        <h1>Paneles de la organización</h1>
        <div class="herramientas">
          <button class="btn primario" type="button" onclick={() => abrir(null)}>
            <Icono nombre="plus" tamano={15} />Nuevo panel
          </button>
        </div>
      </div>
      <p class="muted">
        Lo que ve cada uno al entrar. El de su perfil manda sobre el de todos, y quien quiera se puede hacer el suyo.
      </p>
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      {#each d.plantillas as p (p.id)}
        {@const ultima = p.versiones[0]!}
        <section>
          <h2>
            {p.nombre}
            <span class="chapa {p.publicada === null ? 'gris' : 'bien'}">
              {p.publicada === null ? 'No lo ve nadie' : `Lo ven: ${PERFILES[p.perfil].toLowerCase()}`}
            </span>
          </h2>
          <p>
            {queLleva(p.versiones.find((v) => v.numero === p.publicada)?.bloques ?? ultima.bloques)}
          </p>
          <p class="fila">
            <button class="btn" type="button" onclick={() => abrir(p)}>Cambiar</button>
            <button class="btn" type="button" onclick={() => abrir(null, p)}>Copiar</button>
            {#if p.publicada !== ultima.numero}
              <button
                class="btn"
                type="button"
                disabled={form.ocupado}
                onclick={() => void publicar(p.id, ultima.numero)}
              >
                {p.publicada === null ? 'Enseñarlo' : 'Enseñar lo último'}
              </button>
            {/if}
            {#if p.publicada !== null}
              <button class="btn sutil" type="button" disabled={form.ocupado} onclick={() => void publicar(p.id, null)}>
                Dejar de enseñarlo
              </button>
            {/if}
          </p>
          {#if p.versiones.length > 1}
            <details>
              <summary>Versiones de antes</summary>
              <ul>
                {#each p.versiones as v (v.numero)}
                  <li>
                    <span>
                      <b>Versión {v.numero}</b>
                      <span class="muted">{fechaHora(v.creado)}{v.persona ? ` · ${v.persona}` : ''}</span><br />
                      {queLleva(v.bloques)}
                    </span>
                    {#if v.numero === p.publicada}
                      <span class="chapa bien">Es la que se ve</span>
                    {:else}
                      <button
                        class="btn sutil"
                        type="button"
                        disabled={form.ocupado}
                        onclick={() => void publicar(p.id, v.numero)}
                      >
                        Volver a esta
                      </button>
                    {/if}
                  </li>
                {/each}
              </ul>
            </details>
          {/if}
        </section>
      {:else}
        <p class="muted vacio">Todavía no hay ninguno: todos ven el de siempre.</p>
      {/each}
      <Pantallas />
    {/if}
  {/snippet}
</Cargando>

<style>
  .datos {
    display: flex;
    flex-wrap: wrap;
    gap: 12px 20px;
    margin: 12px 0;
  }
  .datos label {
    display: grid;
    gap: 4px;
    min-width: 220px;
  }
  .prueba {
    margin-top: 24px;
    padding: 18px;
    border: 1px dashed var(--border);
    border-radius: 12px;
  }
  h2 {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }
  details ul {
    list-style: none;
    padding: 0;
    max-width: 860px;
  }
  details li {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    padding: 8px 0;
    border-bottom: 1px solid var(--border);
  }
  .vacio {
    padding: 24px 0;
  }
</style>
