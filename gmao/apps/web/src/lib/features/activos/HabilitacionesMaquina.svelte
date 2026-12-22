<script lang="ts">
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { untrack } from 'svelte';
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  type Activo = Respuesta<'/api/activos/{id}'>;

  /**
   * Habilitaciones que pide la máquina (por ejemplo, trabajador cualificado en riesgo eléctrico, RD 614/2001) y las
   * personas habilitadas para ella en concreto, con caducidad. Sus órdenes solo se asignan a quien cumple.
   */
  let { activo, puedeEditar, alGuardar }: { activo: Activo; puedeEditar: boolean; alGuardar: () => void } = $props();
  const tipos = api('GET', '/api/maestros/{lista}', { params: { lista: 'habilitaciones' } })
    .then((m) => m.filas.filter((f) => f.activo))
    .catch(() => []);
  const personas = untrack(() => puedeEditar) ? api('GET', '/api/asignables').catch(() => []) : Promise.resolve([]);
  let nueva = $state('');
  let caduca = $state('');

  async function guardar(tiposMarcados: string[], lista: { usuario_id: number; caduca: string | null }[]) {
    const params = { id: activo.id };
    const antes = { tipos: tiposActuales(), personas: personasActuales() };
    const recargar = alGuardar;
    try {
      await api('PUT', '/api/activos/{id}/habilitaciones', { params, body: { tipos: tiposMarcados, personas: lista } });
      avisos.hecho(
        'Habilitaciones guardadas',
        () => api('PUT', '/api/activos/{id}/habilitaciones', { params, body: antes }),
        recargar,
      );
      recargar();
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }
  const tiposActuales = () => activo.habilitaciones.map((h) => h.codigo);
  const personasActuales = () =>
    activo.personas_habilitadas.map((p) => ({ usuario_id: p.usuario_id, caduca: p.caduca }));
</script>

<section>
  <h2>Habilitaciones para trabajar en ella</h2>
  {#if puedeEditar}
    {#await tipos then ts}
      <div class="fila">
        {#each ts as t (t.codigo)}
          <label class="fila">
            <input
              type="checkbox"
              checked={tiposActuales().includes(t.codigo)}
              onchange={(e) =>
                guardar(
                  e.currentTarget.checked
                    ? [...tiposActuales(), t.codigo]
                    : tiposActuales().filter((x) => x !== t.codigo),
                  personasActuales(),
                )}
            />
            <span title={t.detalle ?? ''}>{t.nombre}</span>
          </label>
        {/each}
      </div>
    {/await}
  {:else if activo.habilitaciones.length}
    <p>{activo.habilitaciones.map((h) => h.nombre).join(' · ')}</p>
  {:else}
    <p class="muted">No pide ninguna.</p>
  {/if}

  <h3>Personas habilitadas en esta máquina</h3>
  <p class="muted">Si hay alguna, solo ellas (sin caducar) pueden recibir sus órdenes.</p>
  <ul>
    {#each activo.personas_habilitadas as p (p.usuario_id)}
      <li>
        {p.nombre} <span class="muted">{p.caduca ? `· hasta el ${p.caduca}` : '· sin caducidad'}</span>
        {#if puedeEditar}
          <button
            class="btn sutil"
            type="button"
            onclick={() =>
              guardar(
                tiposActuales(),
                personasActuales().filter((x) => x.usuario_id !== p.usuario_id),
              )}
          >
            Quitar
          </button>
        {/if}
      </li>
    {:else}
      <li class="muted">Cualquiera que cumpla las habilitaciones de arriba.</li>
    {/each}
  </ul>
  {#if puedeEditar}
    <div class="fila">
      <select bind:value={nueva} aria-label="Persona">
        <option value="">Añadir una persona…</option>
        {#await personas then ps}
          {#each ps as p (p.id)}<option value={String(p.id)}>{p.nombre}</option>{/each}
        {/await}
      </select>
      <CampoFecha aria-label="Hasta" bind:value={caduca} />
      <button
        class="btn"
        type="button"
        disabled={!nueva}
        onclick={() => {
          void guardar(tiposActuales(), [
            ...personasActuales().filter((x) => x.usuario_id !== Number(nueva)),
            { usuario_id: Number(nueva), caduca: caduca || null },
          ]);
          nueva = '';
          caduca = '';
        }}
      >
        Añadir
      </button>
    </div>
  {/if}
</section>
