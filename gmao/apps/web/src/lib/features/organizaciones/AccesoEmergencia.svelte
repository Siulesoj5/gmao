<script lang="ts">
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { conFicha } from '#lib/features/usuarios/ficha-breve.svelte.ts';
  import { fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Quién puede activar un acceso de emergencia en la organización, y la revisión de los que ha habido. */
  let { id }: { id: number } = $props();
  let datos = $state<Respuesta<'/api/organizaciones/{id}/emergencia'> | null>(null);
  let nueva = $state('');
  let notas = $state<Record<number, string>>({});
  const designadas = $derived(datos?.personas.filter((p) => p.designada) ?? []);
  const ESTADOS = { en_curso: 'En curso', por_revisar: 'Por revisar', revisado: 'Revisado' } as const;

  async function cargar() {
    try {
      datos = await api('GET', '/api/organizaciones/{id}/emergencia', { params: { id } });
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }
  $effect(() => {
    void id;
    void cargar();
  });

  async function hacer(que: () => Promise<unknown>, hecho: string) {
    try {
      await que();
      avisos.ok(hecho);
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
    await cargar();
  }
  const designar = (persona: number, designada: boolean) =>
    hacer(
      () =>
        api('PUT', '/api/organizaciones/{id}/emergencia/personas/{persona}', {
          params: { id, persona },
          body: { designada },
        }),
      designada ? 'Persona designada' : 'Ya no está designada',
    );
  const terminar = (acceso: number) =>
    hacer(() => api('POST', '/api/emergencia/{id}/terminar', { params: { id: acceso } }), 'Acceso terminado');
  const revisar = (acceso: number, justificado: boolean) =>
    hacer(
      () =>
        api('POST', '/api/emergencia/{id}/revisar', {
          params: { id: acceso },
          body: { justificado, nota: (notas[acceso] ?? '').trim() },
        }),
      'Revisión guardada',
    );
</script>

<h2 class="doc-seccion"><Icono nombre="shield-check" tamano={16} />Acceso de emergencia</h2>
<p class="muted">
  Personas que pueden ampliar sus permisos hasta 4 horas si no hay nadie que administre. Necesitan el segundo factor y
  un motivo, y después hay que revisarlo.
</p>
{#if datos}
  <ul class="designadas">
    {#each designadas as p (p.id)}
      <li>
        <span {...conFicha(p.id, p.nombre)}>{p.nombre}</span>
        <button class="btn sutil" type="button" aria-label="Quitar a {p.nombre}" onclick={() => designar(p.id, false)}>
          Quitar
        </button>
      </li>
    {:else}
      <li class="muted">Nadie designado: no se puede activar un acceso de emergencia.</li>
    {/each}
  </ul>
  <div class="fila">
    <select bind:value={nueva} aria-label="Persona para emergencias">
      <option value="">Elegir una persona…</option>
      {#each datos.personas.filter((p) => !p.designada) as p (p.id)}
        <option value={String(p.id)}>{p.nombre}</option>
      {/each}
    </select>
    <button
      class="btn"
      type="button"
      disabled={!nueva}
      onclick={() => {
        void designar(Number(nueva), true);
        nueva = '';
      }}
    >
      <Icono nombre="plus" tamano={15} />Designar
    </button>
  </div>
  {#if datos.accesos.length}
    <div class="tabla-ancha">
      <table>
        <thead><tr><th>Quién</th><th>Cuándo</th><th>Motivo</th><th>Revisión</th></tr></thead>
        <tbody>
          {#each datos.accesos as a (a.id)}
            <tr>
              <td><span {...conFicha(a.usuario_id, a.usuario)}>{a.usuario}</span></td>
              <td>{fechaHora(a.desde)} a {fechaHora(a.hasta)}</td>
              <td>{a.motivo}</td>
              <td>
                {#if a.estado === 'en_curso'}
                  {ESTADOS.en_curso}
                  <button class="btn" type="button" onclick={() => terminar(a.id)}>Terminar</button>
                {:else if a.estado === 'por_revisar'}
                  {#if a.puede_revisar}
                    <div class="revision">
                      <input
                        placeholder="Qué has comprobado"
                        aria-label="Qué has comprobado del acceso de {a.usuario}"
                        maxlength="500"
                        bind:value={notas[a.id]}
                      />
                      <button
                        class="btn"
                        type="button"
                        disabled={!notas[a.id]?.trim()}
                        onclick={() => revisar(a.id, true)}
                      >
                        Justificado
                      </button>
                      <button
                        class="btn"
                        type="button"
                        disabled={!notas[a.id]?.trim()}
                        onclick={() => revisar(a.id, false)}
                      >
                        No justificado
                      </button>
                    </div>
                  {:else}{ESTADOS.por_revisar}{/if}
                {:else}
                  {a.justificado ? 'Justificado' : 'No justificado'}
                  <span class="muted">· {a.revisado_por}: {a.nota}</span>
                {/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
{/if}

<style>
  .designadas {
    list-style: none;
    padding: 0;
    margin: 12px 0;
    display: grid;
    gap: 6px;
  }
  .designadas li {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .revision {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .tabla-ancha {
    margin-top: 16px;
  }
</style>
