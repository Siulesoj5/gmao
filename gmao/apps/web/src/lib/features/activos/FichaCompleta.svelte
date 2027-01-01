<script lang="ts">
  import { api, type Respuesta } from '#lib/api/client.ts';
  import type { Esquema } from '#lib/api/client.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Qué le falta a la ficha de la máquina. Lo que no se sabe o no hace falta se dice, y deja de salir como pendiente. */
  let { activo, puedeEditar }: { activo: Esquema<'Activo'>; puedeEditar: boolean } = $props();
  type Campo = Respuesta<'/api/activos/{id}/completa'>['campos'][number];
  const SIN_DATO = { desconocido: 'No se sabe', no_aplica: 'No hace falta' } as const;
  let vez = $state(0);
  // Depende de la máquina entera: al cambiar su ficha cambia lo que falta.
  const datos = $derived(
    (void vez, void activo.version, api('GET', '/api/activos/{id}/completa', { params: { id: activo.id } })),
  );
  const form = new EstadoForm();
  const poner = (campo: Campo['clave'], estado: 'pendiente' | 'desconocido' | 'no_aplica') =>
    void form.run(async () => {
      await api('PUT', '/api/activos/{id}/completa', { params: { id: activo.id }, body: { campo, estado } });
      vez++;
    });
  const revisar = () =>
    void form.run(async () => {
      await api('POST', '/api/activos/{id}/completa/revisada', { params: { id: activo.id } });
      avisos.ok('Ficha revisada');
      vez++;
    });
</script>

<Cargando promesa={datos} callado>
  {#snippet children(d)}
    {@const faltan = d.campos.filter((x) => x.estado === 'pendiente')}
    {@const sin = d.campos.filter((x) => x.estado === 'desconocido' || x.estado === 'no_aplica')}
    <details>
      <summary>
        {#if faltan.length}
          A la ficha le {faltan.length === 1 ? 'falta 1 dato' : `faltan ${faltan.length} datos`}
        {:else}Ficha completa{/if}
        <span class="muted">{d.revisada ? `Revisada el ${fechaHora(d.revisada)}` : 'Sin revisar'}</span>
      </summary>
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      <ul>
        {#each faltan as x (x.clave)}
          <li>
            <span>{x.nombre}</span>
            {#if puedeEditar}
              <button
                class="btn sutil"
                type="button"
                disabled={form.ocupado}
                onclick={() => poner(x.clave, 'desconocido')}
              >
                No se sabe
              </button>
              <button
                class="btn sutil"
                type="button"
                disabled={form.ocupado}
                onclick={() => poner(x.clave, 'no_aplica')}
              >
                No hace falta
              </button>
            {/if}
          </li>
        {/each}
        {#each sin as x (x.clave)}
          <li>
            <span class="muted">{x.nombre}: {SIN_DATO[x.estado as keyof typeof SIN_DATO].toLowerCase()}</span>
            {#if puedeEditar}
              <button
                class="btn sutil"
                type="button"
                disabled={form.ocupado}
                onclick={() => poner(x.clave, 'pendiente')}
              >
                Ponerlo como pendiente
              </button>
            {/if}
          </li>
        {/each}
      </ul>
      {#if d.revisada_por}<p class="muted">La revisó {d.revisada_por}.</p>{/if}
      {#if puedeEditar}
        <button class="btn" type="button" disabled={form.ocupado} onclick={revisar}>
          La he comprobado y está bien
        </button>
      {/if}
    </details>
  {/snippet}
</Cargando>

<style>
  details {
    margin: 12px 0;
  }
  summary {
    cursor: pointer;
  }
  summary .muted {
    margin-left: 8px;
    font-size: 13px;
  }
  ul {
    display: grid;
    gap: 4px;
    max-width: 620px;
    margin: 10px 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }
  li > span {
    flex: 1 1 200px;
  }
</style>
