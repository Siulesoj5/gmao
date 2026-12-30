<script lang="ts">
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Ampliar un entorno de prueba con lo que se ha dado de alta en la organización real después de crearlo. Primero se
   * simula y se ve el manifiesto (cuánto de cada cosa se copiaría); la aprueba otra persona que administre la
   * organización; al hacerla se concilia. Se puede deshacer mientras nadie haya trabajado con lo copiado.
   */
  type Lista = Respuesta<'/api/organizaciones/{id}/transferencias'>;
  type Copia = Lista[number]['manifiesto'];
  let {
    id,
    entornos,
    yo,
    alCambiar,
  }: { id: number; entornos: { id: number; nombre: string }[]; yo: string; alCambiar: () => Promise<void> } = $props();

  const NOMBRES: Record<keyof Copia, string> = {
    ubicaciones: 'ubicaciones',
    activos: 'máquinas',
    almacenes: 'almacenes',
    existencias: 'existencias',
    planes: 'planes',
    puntos: 'puntos de medida',
  };
  const ESTADOS = { propuesta: 'Esperando aprobación', hecha: 'Hecha', rechazada: 'Rechazada', deshecha: 'Deshecha' };
  const resumen = (m: Copia) =>
    (Object.keys(NOMBRES) as (keyof Copia)[])
      .filter((k) => m[k])
      .map((k) => `${m[k]} ${NOMBRES[k]}`)
      .join(', ') || 'nada';

  let version = $state(0);
  const lista = $derived.by(() => {
    void version;
    void id;
    return api('GET', '/api/organizaciones/{id}/transferencias', { params: { id } }).catch(() => [] as Lista);
  });
  let destino = $state<number | null>(null);
  let motivo = $state('');
  let motivoCierre = $state('');
  let ocupado = $state(false);

  async function hacer(paso: () => Promise<unknown>, ok: string) {
    ocupado = true;
    try {
      await paso();
      avisos.ok(ok);
      motivo = motivoCierre = '';
      version++;
      await alCambiar();
    } catch (e) {
      avisos.error(mensajeDeError(e));
    } finally {
      ocupado = false;
    }
  }
  const simular = () =>
    hacer(
      () =>
        api('POST', '/api/organizaciones/{id}/transferencias', {
          params: { id },
          body: { destino_id: destino ?? entornos[0]!.id, motivo: motivo.trim() },
        }),
      'Simulada: falta que la apruebe otra persona',
    );
  const resolver = (tid: number, que: 'aprobar' | 'rechazar' | 'deshacer') =>
    hacer(
      () =>
        que === 'aprobar'
          ? api('POST', '/api/organizaciones/{id}/transferencias/{tid}/aprobar', { params: { id, tid } })
          : que === 'rechazar'
            ? api('POST', '/api/organizaciones/{id}/transferencias/{tid}/rechazar', {
                params: { id, tid },
                body: { motivo: motivoCierre.trim() },
              })
            : api('POST', '/api/organizaciones/{id}/transferencias/{tid}/deshacer', {
                params: { id, tid },
                body: { motivo: motivoCierre.trim() },
              }),
      que === 'aprobar' ? 'Copiado y conciliado' : que === 'rechazar' ? 'Rechazada' : 'Deshecha',
    );
</script>

<h3 class="doc-seccion"><Icono nombre="refresh-cw" tamano={16} />Ampliar un entorno de prueba</h3>
<p class="muted">
  Copia a la prueba lo que se ha dado de alta aquí después de crearla. Primero se simula; la aprueba otra persona que
  administre esta organización. Lo que ya tiene la prueba no se toca.
</p>
<form
  class="fila"
  onsubmit={(e) => {
    e.preventDefault();
    void simular();
  }}
>
  {#if entornos.length > 1}
    <select bind:value={destino} aria-label="Entorno de prueba">
      {#each entornos as en (en.id)}<option value={en.id}>{en.nombre}</option>{/each}
    </select>
  {/if}
  <input placeholder="Motivo (obligatorio)" required maxlength="300" bind:value={motivo} aria-label="Motivo" />
  <button class="btn" disabled={ocupado || !motivo.trim()}>Simular</button>
</form>

{#await lista then l}
  {#if l.length}
    <ul class="transferencias">
      {#each l as t (t.id)}
        <li>
          <div>
            <strong>{ESTADOS[t.estado]}</strong> · a {t.destino} · {t.motivo}
            <span class="muted">
              Propuesta {fechaHora(t.propuesta)}{t.propuesta_por ? ` por ${t.propuesta_por}` : ''}{t.resuelta_por
                ? ` · resuelta por ${t.resuelta_por}`
                : ''}
            </span>
          </div>
          <div>Copiaría: {resumen(t.manifiesto)}</div>
          {#if t.resultado}
            <div class:error={!t.resultado.conciliacion.coincide}>
              {t.resultado.conciliacion.coincide
                ? 'Conciliada: lo copiado coincide con lo simulado y la organización real no ha cambiado.'
                : `No concilia: en la prueba hay ${resumen(t.resultado.conciliacion.encontrado)}.`}
            </div>
          {/if}
          {#if t.motivo_cierre}<div class="muted">{t.motivo_cierre}</div>{/if}
          {#if t.estado === 'propuesta' || t.estado === 'hecha'}
            <div class="fila">
              {#if t.estado === 'propuesta' && t.propuesta_por !== yo}
                <button class="btn primario" type="button" disabled={ocupado} onclick={() => resolver(t.id, 'aprobar')}>
                  Aprobar y copiar
                </button>
              {/if}
              <input placeholder="Motivo" maxlength="300" bind:value={motivoCierre} aria-label="Motivo para cerrarla" />
              <button
                class="btn sutil"
                type="button"
                disabled={ocupado || !motivoCierre.trim()}
                onclick={() => resolver(t.id, t.estado === 'propuesta' ? 'rechazar' : 'deshacer')}
              >
                {t.estado === 'propuesta' ? 'Rechazar' : 'Deshacer'}
              </button>
            </div>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
{/await}

<style>
  .transferencias {
    list-style: none;
    padding: 0;
    display: grid;
    gap: 12px;
  }
  .transferencias li {
    display: grid;
    gap: 6px;
    padding: 10px 12px;
    border: 1px solid var(--border);
    border-radius: 8px;
  }
  .muted {
    display: block;
  }
</style>
