<script lang="ts">
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import { fechaHora } from '#lib/ui/formato.ts';

  /**
   * La auditoría de una organización, de lo más nuevo a lo más viejo, con filtros y por páginas. Los apuntes no se
   * pueden cambiar ni borrar.
   */
  let { id }: { id: number } = $props();
  type Apunte = Respuesta<'/api/organizaciones/{id}/auditoria'>[number];
  const POR_PAGINA = 100;
  let filas = $state<Apunte[]>([]);
  let hayMas = $state(false);
  let error = $state('');
  let filtro = $state({ accion: '', resultado: '', desde: '', hasta: '' });

  async function cargar(mas = false) {
    error = '';
    try {
      const pagina = await api('GET', '/api/organizaciones/{id}/auditoria', {
        params: { id },
        query: {
          accion: filtro.accion || undefined,
          resultado: (filtro.resultado || undefined) as Apunte['resultado'] | undefined,
          desde: filtro.desde || undefined,
          hasta: filtro.hasta || undefined,
          antes_de: mas ? filas.at(-1)?.id : undefined,
          limite: POR_PAGINA,
        },
      });
      filas = mas ? [...filas, ...pagina] : pagina;
      hayMas = pagina.length === POR_PAGINA;
    } catch (e) {
      error = mensajeDeError(e);
    }
  }
  $effect(() => {
    void id;
    void cargar();
  });
  function filtrar(e: SubmitEvent) {
    e.preventDefault();
    void cargar();
  }
</script>

<form class="fila" onsubmit={filtrar}>
  <label class="campo">
    <span>Acción (o su comienzo, como «sesion.»)</span><input bind:value={filtro.accion} maxlength="60" />
  </label>
  <label class="campo">
    <span>Resultado</span>
    <select bind:value={filtro.resultado}>
      <option value="">Todos</option>
      <option value="ok">Correcto</option>
      <option value="denegado">Denegado</option>
      <option value="error">Error</option>
    </select>
  </label>
  <label class="campo"><span>Desde</span><input type="date" bind:value={filtro.desde} /></label>
  <label class="campo"><span>Hasta</span><input type="date" bind:value={filtro.hasta} /></label>
  <button class="btn">Filtrar</button>
</form>
{#if error}<p class="error" role="alert">{error}</p>{/if}
<div class="tabla-ancha">
  <table>
    <thead><tr><th>Cuándo (UTC)</th><th>Quién</th><th>Qué</th><th>Resultado</th><th>Detalle</th></tr></thead>
    <tbody>
      {#each filas as f (f.id)}
        <tr>
          <td>{fechaHora(f.creado)}</td>
          <td>
            {f.usuario ?? '—'}
            {#if f.actuando_por}<div class="muted">por {f.actuando_por}</div>{/if}
            {#if f.iniciador !== 'persona'}<div class="muted">{f.iniciador}</div>{/if}
          </td>
          <td>
            {f.accion}{#if f.entorno === 'prueba'}<span class="muted"> · prueba</span>{/if}
          </td>
          <td><span class="chapa" class:alerta={f.resultado !== 'ok'}>{f.resultado}</span></td>
          <td>
            {f.detalle}{#if f.motivo}<div class="muted">Motivo: {f.motivo}</div>{/if}
          </td>
        </tr>
      {:else}
        <tr><td colspan="5" class="muted">Sin apuntes.</td></tr>
      {/each}
    </tbody>
  </table>
</div>
{#if hayMas}<button class="btn" type="button" onclick={() => cargar(true)}>Ver más antiguos</button>{/if}
