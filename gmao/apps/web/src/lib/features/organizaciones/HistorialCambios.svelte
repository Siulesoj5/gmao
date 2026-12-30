<script lang="ts">
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';

  /**
   * El historial de cambios de una cosa (una máquina, una persona, una organización, un código) con lo de antes y lo
   * de después, y la comparación de dos versiones: se marcan dos y se ve cómo estaba cada campo después de cada una.
   * Lo restringido sale sin valores.
   */
  let { id, objeto, cerrar }: { id: number; objeto: string; cerrar: () => void } = $props();
  type Historial = Respuesta<'/api/organizaciones/{id}/auditoria/historial'>;
  let datos = $state<Historial | null>(null);
  let error = $state('');
  let elegidas = $state<number[]>([]);

  async function cargar() {
    error = '';
    try {
      const [a, b] = [...elegidas].sort((x, y) => x - y);
      datos = await api('GET', '/api/organizaciones/{id}/auditoria/historial', {
        params: { id },
        query: { objeto, ...(a !== undefined && b !== undefined ? { a, b } : {}) },
      });
    } catch (e) {
      error = mensajeDeError(e);
    }
  }
  $effect(() => {
    void objeto;
    void elegidas.length;
    void cargar();
  });
  function elegir(v: number) {
    elegidas = elegidas.includes(v) ? elegidas.filter((x) => x !== v) : [...elegidas.slice(-1), v];
  }
  const local = (s: string) =>
    new Date(`${s.replace(' ', 'T')}Z`).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' });
  const valor = (v: string | null, oculto: boolean) => (oculto ? 'restringido' : (v ?? '—'));
  const QUE: Record<string, string> = {
    activo: 'la máquina',
    usuario: 'la persona',
    organizacion: 'la organización',
  };
  const titulo = $derived.by(() => {
    const [tipo = '', clave = ''] = objeto.split(':');
    return QUE[tipo] ? `${QUE[tipo]} ${clave}` : `el código ${clave} (${tipo})`;
  });
</script>

<section class="historial" aria-label="Historial de cambios">
  <div class="cabeza">
    <h3>Historial de {titulo}</h3>
    <button class="btn sutil peq" type="button" onclick={cerrar}>Cerrar</button>
  </div>
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  {#if datos}
    {#if datos.versiones.length > 1}
      <p class="muted pequeno">Marca dos versiones para compararlas.</p>
    {/if}
    {#if datos.comparacion}
      {@const [a, b] = [...elegidas].sort((x, y) => x - y)}
      <table class="comparacion">
        <thead>
          <tr><th>Campo</th><th>Después de la versión {a}</th><th>Después de la versión {b}</th></tr>
        </thead>
        <tbody>
          {#each datos.comparacion as c (c.campo)}
            <tr class:distinto={c.distinto}>
              <td>{c.nombre}</td><td>{valor(c.en_a, c.oculto)}</td><td>{valor(c.en_b, c.oculto)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
    <ul>
      {#each datos.versiones as v (v.id)}
        <li>
          <label>
            {#if datos.versiones.length > 1}
              <input type="checkbox" checked={elegidas.includes(v.id)} onchange={() => elegir(v.id)} />
            {/if}
            <strong>Versión {v.id}</strong>
            <span class="muted pequeno">
              · {local(v.creado)} · {v.usuario ?? 'Sistema'}{v.motivo ? ` · ${v.motivo}` : ''}
            </span>
          </label>
          <ul class="cambios">
            {#each v.cambios as c (c.campo)}
              <li>
                {c.nombre}:
                {#if c.oculto}<span class="muted">restringido</span>{:else}<span class="antes">{c.antes ?? '—'}</span> →
                  <span>{c.despues ?? '—'}</span>{/if}
              </li>
            {/each}
          </ul>
        </li>
      {:else}
        <li class="muted">Sin cambios apuntados con antes y después.</li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .historial {
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 10px 14px;
    margin: 10px 0 16px;
  }
  .cabeza {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  h3 {
    margin: 0;
    font-size: 15px;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 8px 0 0;
  }
  li + li {
    margin-top: 8px;
  }
  .cambios {
    margin: 4px 0 0 26px;
    font-size: 13px;
  }
  .cambios li + li {
    margin-top: 2px;
  }
  .antes {
    text-decoration: line-through;
    color: var(--muted);
  }
  .comparacion {
    width: 100%;
    margin: 8px 0;
    font-size: 13px;
  }
  .distinto td {
    font-weight: 600;
  }
  .pequeno {
    font-size: 13px;
  }
</style>
