<script lang="ts">
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import SelectorMaestro from '#lib/features/maestros/SelectorMaestro.svelte';
  import type { Permiso } from '#lib/features/sesion/sesion.svelte.ts';
  import { contiene } from '#lib/ui/texto.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Lo que puede hacer una persona además de su rol: habilitaciones (con caducidad), permisos propios (por ejemplo,
   * el económico de aprobar gastos sin más permisos técnicos) y las máquinas a las que está limitada.
   */
  let { id }: { id: number } = $props();
  type Accesos = Respuesta<'/api/usuarios/{id}/accesos'>;
  let acc = $state<Accesos | null>(null);
  let busca = $state('');
  const maquinas = api('GET', '/api/activos').catch(() => []);
  const cargar = async () => {
    acc = await api('GET', '/api/usuarios/{id}/accesos', { params: { id } }).catch(() => null);
  };
  void cargar();

  /** Los permisos que se suelen dar o quitar a una persona concreta. */
  const PERMISOS: [Permiso, string][] = [
    ['ordenes.quitar_peligro', 'Quitar un peligro declarado en una avería'],
    ['compras.aprobar', 'Aprobar gastos de proveedores'],
    ['costes.ver', 'Ver costes'],
    ['ordenes.planificar', 'Planificar órdenes'],
    ['almacen.gestionar', 'Gestionar el almacén'],
    ['documentos.editar', 'Preparar documentos'],
    ['documentos.aprobar', 'Aprobar y retirar documentos'],
    ['sugerencias.gestionar', 'Gestionar el buzón de sugerencias'],
    ['panel.ver', 'Ver el panel de control'],
  ];

  async function hacer(accion: () => Promise<unknown>, revertir: () => Promise<unknown>) {
    try {
      await accion();
      avisos.hecho('Guardado', revertir, cargar);
      await cargar();
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }

  let nuevaTipo = $state('');
  let nuevaCaduca = $state('');
  const habs = () => acc?.habilitaciones.map((h) => ({ tipo: h.tipo, caduca: h.caduca })) ?? [];
  type Habs = { tipo: string; caduca: string | null }[];
  function guardarHabs(lista: Habs) {
    const params = { id };
    const antes = habs();
    const poner = (habilitaciones: Habs) =>
      api('PUT', '/api/usuarios/{id}/habilitaciones', { params, body: { habilitaciones } });
    return hacer(
      () => poner(lista),
      () => poner(antes),
    );
  }

  // Un permiso concedido puede ser temporal: caduca solo, sin tocar el rol, y pide un motivo.
  let caduca = $state('');
  let motivo = $state('');
  function ponerPermiso(permiso: Permiso, valor: string) {
    // Los caducados ya no valen: no se vuelven a mandar.
    const antes = (acc?.permisos ?? [])
      .filter((p) => p.vigente)
      .map((p) => ({ permiso: p.permiso, concedido: p.concedido, hasta: p.hasta, motivo: p.motivo }));
    const otros = antes.filter((p) => p.permiso !== permiso);
    const temporal = valor === 'si' && caduca ? { hasta: caduca, motivo } : {};
    const lista = valor === '' ? otros : [...otros, { permiso, concedido: valor === 'si', ...temporal }];
    const params = { id };
    void hacer(
      () => api('PUT', '/api/usuarios/{id}/permisos', { params, body: { permisos: lista } }),
      () => api('PUT', '/api/usuarios/{id}/permisos', { params, body: { permisos: antes } }),
    );
  }

  function ponerMaquina(activo: number, si: boolean) {
    const antes = (acc?.activos ?? []).map((a) => a.id);
    const ids = antes.filter((x) => x !== activo);
    if (si) ids.push(activo);
    const params = { id };
    void hacer(
      () => api('PUT', '/api/usuarios/{id}/activos', { params, body: { activos: ids } }),
      () => api('PUT', '/api/usuarios/{id}/activos', { params, body: { activos: antes } }),
    );
  }
</script>

{#if acc}
  <div class="accesos">
    <section>
      <h3>Habilitaciones</h3>
      <ul>
        {#each acc.habilitaciones as h (h.tipo)}
          <li>
            {h.nombre}
            <span class="muted">{h.caduca ? `· caduca el ${h.caduca}` : '· sin caducidad'}</span>
            <button
              class="btn sutil"
              type="button"
              onclick={() => guardarHabs(habs().filter((x) => x.tipo !== h.tipo))}
            >
              Quitar
            </button>
          </li>
        {:else}
          <li class="muted">Ninguna.</li>
        {/each}
      </ul>
      <div class="fila">
        <SelectorMaestro
          lista="habilitaciones"
          etiqueta="Habilitación"
          vacio="Añadir…"
          quitar={acc.habilitaciones.map((h) => h.tipo)}
          bind:valor={nuevaTipo}
        />
        <CampoFecha aria-label="Caduca" bind:value={nuevaCaduca} />
        <button
          class="btn"
          type="button"
          disabled={!nuevaTipo}
          onclick={() => {
            void guardarHabs([
              ...habs().filter((x) => x.tipo !== nuevaTipo),
              { tipo: nuevaTipo, caduca: nuevaCaduca || null },
            ]);
            nuevaTipo = '';
            nuevaCaduca = '';
          }}
        >
          Añadir
        </button>
      </div>
    </section>

    <section>
      <h3>Permisos propios</h3>
      <p class="muted">
        Además de los de su rol, o prohibidos (una prohibición vale aunque otra vía lo conceda). Solo puedes dar los que
        tienes tú.
      </p>
      <div class="fila">
        <label class="campo"><span>Concedido hasta (opcional)</span><CampoFecha bind:value={caduca} /></label>
        <label class="campo">
          <span>Motivo (si caduca)</span><input maxlength="300" bind:value={motivo} />
        </label>
      </div>
      {#each PERMISOS as [p, n] (p)}
        {@const propio = acc.permisos.find((x) => x.permiso === p && x.vigente)}
        <label class="fila">
          <span>
            {n}{#if propio?.hasta}<span class="muted"> · hasta {propio.hasta}</span>{/if}
          </span>
          <select
            value={propio ? (propio.concedido ? 'si' : 'no') : ''}
            onchange={(e) => ponerPermiso(p, e.currentTarget.value)}
          >
            <option value="">Según su rol</option>
            <option value="si">Concedido</option>
            <option value="no">Prohibido</option>
          </select>
        </label>
      {/each}
    </section>

    <section>
      <h3>Máquinas</h3>
      <p class="muted">Si marcas alguna, solo verá esas. Sin ninguna marcada, ve todas las de la organización.</p>
      {#await maquinas then ms}
        {@const vistas = ms.filter((m) => contiene(`${m.codigo} ${m.nombre}`, busca))}
        {#if ms.length > 8}
          <input type="search" placeholder="Buscar una máquina…" aria-label="Buscar una máquina" bind:value={busca} />
        {/if}
        <div class="maquinas">
          {#each vistas as m (m.id)}
            <label class="fila">
              <input
                type="checkbox"
                checked={acc.activos.some((a) => a.id === m.id)}
                onchange={(e) => ponerMaquina(m.id, e.currentTarget.checked)}
              />
              <span>{m.codigo} · {m.nombre}</span>
            </label>
          {:else}
            <p class="muted">
              {ms.length ? 'Ninguna máquina se llama así.' : 'Todavía no hay máquinas dadas de alta.'}
            </p>
          {/each}
        </div>
      {/await}
    </section>
  </div>
{/if}

<style>
  .accesos {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: 24px;
    margin-top: 16px;
  }
  section {
    min-width: 0;
  }
  section :global(select) {
    max-width: 100%;
  }
  .maquinas {
    max-height: 240px;
    overflow: auto;
  }
</style>
