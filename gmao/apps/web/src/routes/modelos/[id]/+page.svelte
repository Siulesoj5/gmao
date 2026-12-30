<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import EnMaquinas from '#lib/features/modelos/EnMaquinas.svelte';
  import FormModelo from '#lib/features/modelos/FormModelo.svelte';
  import { TECNICOS } from '#lib/features/modelos/tecnicos.ts';
  import { frecuenciaTexto } from '#lib/features/preventivo/planes.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { euros, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Ficha de un modelo de máquina: sus repuestos, sus planes, sus datos técnicos y las máquinas que son de él. */
  const sesion = leerSesion();
  const edita = sesion.puede('activos.editar');
  const id = $derived(Number(page.params.id));
  let version = $state(0);
  let editando = $state(false);
  const modelo = $derived.by(() => {
    void version;
    return api('GET', '/api/modelos/{id}', { params: { id } });
  });
  const maquinas = $derived(api('GET', '/api/activos').then((l) => l.filter((a) => a.modelo_id === id)));

  async function borrar() {
    try {
      await api('DELETE', '/api/modelos/{id}', { params: { id } });
      avisos.ok('Modelo borrado');
      await goto(resolve('/modelos'));
    } catch (e) {
      avisos.error(e instanceof Error ? e.message : 'No se ha podido borrar');
    }
  }
</script>

<Cargando promesa={modelo}>
  {#snippet children(m)}
    <nav class="migas" aria-label="Dónde estás">
      <a href={resolve('/modelos')}><Icono nombre="blocks" tamano={15} />Modelos de máquina</a>
      <Icono nombre="chevron-right" tamano={14} />
      <span>{m.fabricante}</span>
    </nav>
    {#if editando}
      <FormModelo
        modelo={m}
        alGuardar={() => {
          editando = false;
          version++;
        }}
        alCancelar={() => (editando = false)}
      />
    {:else}
      <div class="documento">
        <article>
          <div class="doc-titulo">
            <h1>{m.fabricante} {m.nombre}</h1>
            {#if edita}
              <span class="fila">
                {#if m.maquinas === 0}
                  <button class="btn sutil" type="button" onclick={borrar}>
                    <Icono nombre="trash-2" tamano={15} />Borrar
                  </button>
                {/if}
                <button class="btn" type="button" onclick={() => (editando = true)}>
                  <Icono nombre="pencil" tamano={15} />Editar
                </button>
              </span>
            {/if}
          </div>
          <p class="doc-entradilla">Las máquinas nuevas de este modelo empiezan con estos repuestos y planes.</p>
          {#if !m.activo}<p><span class="chapa gris">De baja</span></p>{/if}

          {#if m.planes}
            <h2 class="doc-seccion">
              <Icono nombre="planes" tamano={17} />Planes de mantenimiento <span class="n">{m.planes.length}</span>
            </h2>
            <ul class="propiedades lista">
              {#each m.planes as p (p.id)}
                <li>
                  {p.titulo}
                  <span class="sub">
                    {frecuenciaTexto(p)}{p.gama ? ` · ${p.gama}` : ''}
                  </span>
                </li>
              {:else}
                <li class="muted">Ninguno todavía.</li>
              {/each}
            </ul>
            <EnMaquinas {id} gestiona={sesion.puede('preventivo.gestionar')} />
          {/if}

          {#if m.repuestos}
            <h2 class="doc-seccion">
              <Icono nombre="package" tamano={17} />Repuestos que lleva <span class="n">{m.repuestos.length}</span>
            </h2>
            <ul class="propiedades lista">
              {#each m.repuestos as r (r.repuesto_id)}
                <li>
                  <a href={resolve('/almacen/[id]', { id: String(r.repuesto_id) })}>{r.codigo} · {r.descripcion}</a>
                  <span class="sub">{numero(r.cantidad)} {r.unidad}</span>
                </li>
              {:else}
                <li class="muted">Ninguno todavía.</li>
              {/each}
            </ul>
          {/if}
        </article>
        <aside>
          <dl class="propiedades">
            <div>
              <dt>Clase</dt>
              <dd>{m.clase}</dd>
            </div>
            {#each TECNICOS as t (t.clave)}
              {@const v = m[t.clave]}
              {#if v !== null}
                <div>
                  <dt>{t.nombre}</dt>
                  <dd>{t.clave === 'valor_reposicion' ? euros(v) : `${numero(v)} ${t.unidad}`}</dd>
                </div>
              {/if}
            {/each}
          </dl>
          {#if m.notas}<p class="muted">{m.notas}</p>{/if}
          <h2 class="doc-seccion">
            <Icono nombre="activos" tamano={17} />Máquinas de este modelo <span class="n">{m.maquinas}</span>
          </h2>
          <ul class="propiedades lista">
            {#await maquinas then lista}
              {#each lista as a (a.id)}
                <li><a href={resolve('/activos/[id]', { id: String(a.id) })}>{a.codigo} · {a.nombre}</a></li>
              {:else}
                <li class="muted">Ninguna todavía.</li>
              {/each}
            {/await}
          </ul>
        </aside>
      </div>
    {/if}
  {/snippet}
</Cargando>

<style>
  .lista {
    list-style: none;
    padding: 4px 18px;
  }
  .lista li {
    padding: 10px 0;
    border-bottom: 1px solid var(--border);
  }
  .lista li:last-child {
    border-bottom: 0;
  }
  .lista a {
    color: var(--text);
  }
  .sub {
    display: block;
    color: var(--muted);
    font-size: 13px;
  }
</style>
