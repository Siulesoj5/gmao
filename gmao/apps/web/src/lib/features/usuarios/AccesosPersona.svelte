<script lang="ts">
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import type { Permiso } from '#lib/features/sesion/sesion.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Lo que puede hacer una persona además de su rol: habilitaciones (con caducidad), permisos propios (por ejemplo,
   * el económico de aprobar gastos sin más permisos técnicos) y las máquinas a las que está limitada.
   */
  let { id }: { id: number } = $props();
  type Accesos = Respuesta<'/api/usuarios/{id}/accesos'>;
  let acc = $state<Accesos | null>(null);
  const tipos = api('GET', '/api/maestros/{lista}', { params: { lista: 'habilitaciones' } })
    .then((m) => m.filas.filter((f) => f.activo))
    .catch(() => []);
  const maquinas = api('GET', '/api/activos').catch(() => []);
  const cargar = async () => {
    acc = await api('GET', '/api/usuarios/{id}/accesos', { params: { id } }).catch(() => null);
  };
  void cargar();

  /** Los permisos que se suelen dar o quitar a una persona concreta. */
  const PERMISOS: [Permiso, string][] = [
    ['compras.aprobar', 'Aprobar gastos de proveedores'],
    ['costes.ver', 'Ver costes'],
    ['ordenes.planificar', 'Planificar órdenes'],
    ['almacen.gestionar', 'Gestionar el almacén'],
    ['sugerencias.gestionar', 'Gestionar el buzón de sugerencias'],
    ['panel.ver', 'Ver el panel de control'],
  ];

  async function hacer(accion: () => Promise<unknown>) {
    try {
      await accion();
      avisos.ok('Guardado');
      await cargar();
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }

  let nuevaTipo = $state('');
  let nuevaCaduca = $state('');
  const habs = () => acc?.habilitaciones.map((h) => ({ tipo: h.tipo, caduca: h.caduca })) ?? [];
  const guardarHabs = (lista: { tipo: string; caduca: string | null }[]) =>
    hacer(() => api('PUT', '/api/usuarios/{id}/habilitaciones', { params: { id }, body: { habilitaciones: lista } }));

  function ponerPermiso(permiso: Permiso, valor: string) {
    const otros = (acc?.permisos ?? []).filter((p) => p.permiso !== permiso);
    const lista = valor === '' ? otros : [...otros, { permiso, concedido: valor === 'si' }];
    void hacer(() => api('PUT', '/api/usuarios/{id}/permisos', { params: { id }, body: { permisos: lista } }));
  }

  function ponerMaquina(activo: number, si: boolean) {
    const ids = (acc?.activos ?? []).map((a) => a.id).filter((x) => x !== activo);
    if (si) ids.push(activo);
    void hacer(() => api('PUT', '/api/usuarios/{id}/activos', { params: { id }, body: { activos: ids } }));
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
        <select bind:value={nuevaTipo} aria-label="Habilitación">
          <option value="">Añadir…</option>
          {#await tipos then ts}
            {#each ts as t (t.codigo)}<option value={t.codigo}>{t.nombre}</option>{/each}
          {/await}
        </select>
        <input type="date" aria-label="Caduca" bind:value={nuevaCaduca} />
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
      <p class="muted">Además de los de su rol, o quitados de él. Solo puedes dar los que tienes tú.</p>
      {#each PERMISOS as [p, n] (p)}
        {@const propio = acc.permisos.find((x) => x.permiso === p)}
        <label class="fila">
          <span>{n}</span>
          <select
            value={propio ? (propio.concedido ? 'si' : 'no') : ''}
            onchange={(e) => ponerPermiso(p, e.currentTarget.value)}
          >
            <option value="">Según su rol</option>
            <option value="si">Concedido</option>
            <option value="no">Quitado</option>
          </select>
        </label>
      {/each}
    </section>

    <section>
      <h3>Máquinas</h3>
      <p class="muted">Si marcas alguna, solo verá esas. Sin ninguna marcada, ve todas las de la organización.</p>
      {#await maquinas then ms}
        <div class="maquinas">
          {#each ms as m (m.id)}
            <label class="fila">
              <input
                type="checkbox"
                checked={acc.activos.some((a) => a.id === m.id)}
                onchange={(e) => ponerMaquina(m.id, e.currentTarget.checked)}
              />
              <span>{m.codigo} · {m.nombre}</span>
            </label>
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
  .maquinas {
    max-height: 240px;
    overflow: auto;
  }
</style>
