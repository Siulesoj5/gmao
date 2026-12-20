<script lang="ts">
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';

  /**
   * Simulación de permisos: qué puede hacer una persona en esta organización y de dónde sale cada permiso (rol,
   * permiso propio, alcance de administración o acceso de soporte), y qué se le descarta y por qué. Usa el mismo
   * cálculo que el servidor en cada petición.
   */
  let { id }: { id: number } = $props();
  type Simulacion = Respuesta<'/api/organizaciones/{id}/permisos'>;
  const personas = api('GET', '/api/usuarios').catch(() => []);
  let usuario = $state('');
  let resultado = $state<Simulacion | null>(null);
  let error = $state('');

  async function simular() {
    error = '';
    resultado = null;
    if (!usuario) return;
    try {
      resultado = await api('GET', '/api/organizaciones/{id}/permisos', {
        params: { id },
        query: { usuario_id: Number(usuario) },
      });
    } catch (e) {
      error = mensajeDeError(e);
    }
  }
  $effect(() => {
    void id;
    void simular();
  });
</script>

<p class="muted">
  Elige una persona para ver qué podría hacer si trabajara en esta organización y de dónde sale cada permiso.
</p>
<label class="campo">
  <span>Persona</span>
  <select bind:value={usuario} onchange={simular}>
    <option value="">Elige…</option>
    {#await personas then lista}
      {#each lista.filter((p) => p.activo) as p (p.id)}<option value={String(p.id)}>{p.nombre}</option>{/each}
    {/await}
  </select>
</label>
{#if error}<p class="error" role="alert">{error}</p>{/if}
{#if resultado}
  {#if !resultado.acceso}
    <p class="chapa alerta">No puede entrar en esta organización: no tiene ningún permiso aquí.</p>
  {:else}
    {#if resultado.soporte}<p class="muted">Entra por un acceso de soporte: solo consulta y queda auditado.</p>{/if}
    {#if resultado.activos_limitados !== null}
      <p class="muted">Limitada a {resultado.activos_limitados} máquinas.</p>
    {/if}
    <table>
      <thead><tr><th>Permiso</th><th>De dónde sale</th></tr></thead>
      <tbody>
        {#each resultado.permisos as p (p.permiso)}
          <tr>
            <td><code>{p.permiso}</code></td>
            <td>{p.origenes.map((o) => o.texto).join(' · ')}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
  {#if resultado.descartados.length}
    <h4>Descartados</h4>
    <ul>
      {#each resultado.descartados as d (d.permiso)}<li><code>{d.permiso}</code>: {d.texto}</li>{/each}
    </ul>
  {/if}
{/if}
