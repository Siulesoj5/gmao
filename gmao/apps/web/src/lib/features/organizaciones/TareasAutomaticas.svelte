<script lang="ts">
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Lo que el programa hace solo cada hora: cómo fue la última vez y volver a hacerlo si ha fallado. */
  type Tarea = Respuesta<'/api/tareas-automaticas'>[number];
  let lista = $state(api('GET', '/api/tareas-automaticas'));
  let ocupada = $state('');
  const ESTADOS: Record<Tarea['estado'], { nombre: string; tono: string }> = {
    sin_ejecutar: { nombre: 'Sin ejecutar', tono: 'gris' },
    en_curso: { nombre: 'En curso', tono: 'gris' },
    bien: { nombre: 'Bien', tono: 'bien' },
    error: { nombre: 'Error', tono: 'alerta' },
    interrumpida: { nombre: 'Interrumpida', tono: 'alerta' },
    retrasada: { nombre: 'Retrasada', tono: 'aviso' },
  };

  async function ejecutar(t: Tarea) {
    ocupada = t.id;
    try {
      const r = await api('POST', '/api/tareas-automaticas/{tarea}/ejecutar', { params: { tarea: t.id } });
      if (r.ok) avisos.ok(`${t.nombre}: hecho`);
      else avisos.error(`${t.nombre}: ha vuelto a fallar`);
    } catch (e) {
      avisos.error(mensajeDeError(e));
    } finally {
      ocupada = '';
      lista = api('GET', '/api/tareas-automaticas');
    }
  }
</script>

<h2 class="doc-seccion"><Icono nombre="timer" tamano={16} />Tareas automáticas</h2>
<p class="muted">
  Lo que el programa hace solo cada hora. Si algo falla, lo intenta otra vez a la hora siguiente y, a los tres fallos
  seguidos, avisa.
</p>
<Cargando promesa={lista}>
  {#snippet children(tareas)}
    <div class="tabla-ancha">
      <table>
        <thead><tr><th>Tarea</th><th>Estado</th><th>Última vez</th><th></th></tr></thead>
        <tbody>
          {#each tareas as t (t.id)}
            <tr>
              <td>{t.nombre}</td>
              <td>
                <span class="chapa {ESTADOS[t.estado].tono}">{ESTADOS[t.estado].nombre}</span>
                {#if t.error}
                  <div class="muted">
                    {t.error}{#if t.fallos_seguidos > 1}
                      ({t.fallos_seguidos} fallos seguidos){/if}
                  </div>
                {/if}
              </td>
              <td>
                {t.ultima ? fechaHora(t.ultima) : '—'}
                {#if t.estado !== 'bien' && t.ultima_buena}
                  <div class="muted">Bien por última vez: {fechaHora(t.ultima_buena)}</div>
                {/if}
              </td>
              <td>
                <button
                  class="btn sutil"
                  type="button"
                  disabled={ocupada !== ''}
                  aria-label="Ejecutar ahora: {t.nombre}"
                  onclick={() => ejecutar(t)}
                >
                  {ocupada === t.id ? 'Ejecutando…' : 'Ejecutar ahora'}
                </button>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/snippet}
</Cargando>
