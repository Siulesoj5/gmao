<script lang="ts">
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  type Activo = Respuesta<'/api/activos/{id}'>;

  /**
   * Riesgos de la máquina, cómo se consigna (dejarla sin energía, bloqueada y señalizada) y los EPI. Lo que se
   * apunta aquí sale en cada orden de la máquina y hay que confirmarlo antes de empezar a trabajar. La evaluación de
   * riesgos es obligación de la empresa (Ley 31/1995, art. 16) y los equipos de trabajo deben poder separarse de cada
   * una de sus fuentes de energía (RD 1215/1997, anexo I; procedimiento de consignación en la NTP 1117 del INSST, 2018).
   */
  let { activo, puedeEditar, alGuardar }: { activo: Activo; puedeEditar: boolean; alGuardar: () => void } = $props();
  let editando = $state(false);
  let riesgos = $state<string[]>([]);
  let consignacion = $state('');
  let epis = $state('');
  const catalogo = api('GET', '/api/maestros/{lista}', { params: { lista: 'riesgos' } }).then((m) =>
    m.filas.filter((f) => f.activo),
  );
  const form = new EstadoForm();
  const EJEMPLO = [
    '1. Parar desde el pupitre',
    '2. Seccionador general en 0 y candado',
    '3. Purgar el aire',
    '4. Comprobar ausencia de tensión',
  ].join('\n');

  function editar() {
    riesgos = activo.riesgos.map((r) => r.codigo);
    consignacion = activo.consignacion;
    epis = activo.epis;
    editando = true;
  }
  function cambiar(codigo: string, marcado: boolean) {
    riesgos = marcado ? [...riesgos, codigo] : riesgos.filter((r) => r !== codigo);
  }
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const params = { id: activo.id };
      const antes = {
        riesgos: activo.riesgos.map((r) => r.codigo),
        consignacion: activo.consignacion,
        epis: activo.epis,
      };
      const recargar = alGuardar;
      await api('PUT', '/api/activos/{id}/seguridad', {
        params,
        body: { riesgos, consignacion: consignacion.trim(), epis: epis.trim() },
      });
      avisos.hecho(
        'Seguridad de la máquina guardada',
        () => api('PUT', '/api/activos/{id}/seguridad', { params, body: antes }),
        recargar,
      );
      editando = false;
      recargar();
    });
  }
  const vacia = $derived(!activo.riesgos.length && !activo.consignacion && !activo.epis);
</script>

<section>
  <h2>Seguridad</h2>
  {#if editando}
    <form class="formulario" onsubmit={guardar}>
      <fieldset>
        <legend>Riesgos</legend>
        {#await catalogo then lista}
          <div class="opciones">
            {#each lista as r (r.codigo)}
              <label class="fila">
                <input
                  type="checkbox"
                  checked={riesgos.includes(r.codigo)}
                  onchange={(e) => cambiar(r.codigo, e.currentTarget.checked)}
                />
                {r.nombre}
              </label>
            {/each}
          </div>
        {/await}
      </fieldset>
      <label class="campo">
        <span>Cómo se consigna (pasos para dejarla sin energía, bloqueada y señalizada)</span>
        <textarea rows="5" maxlength="4000" bind:value={consignacion} placeholder={EJEMPLO}></textarea>
      </label>
      <label class="campo">
        <span>EPI obligatorios</span>
        <input maxlength="1000" bind:value={epis} placeholder="Gafas, guantes anticorte, calzado de seguridad" />
      </label>
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      <div class="fila">
        <button class="btn primario" disabled={form.ocupado}>Guardar</button>
        <button class="btn" type="button" onclick={() => (editando = false)}>Cancelar</button>
      </div>
    </form>
  {:else}
    {#if vacia}
      <p class="muted">
        No hay riesgos ni pasos de consignación apuntados. Si los pones, cada orden de esta máquina los enseñará y
        pedirá confirmarlos antes de empezar.
      </p>
    {:else}
      {#if activo.riesgos.length}
        <div class="fila riesgos">
          {#each activo.riesgos as r (r.codigo)}<span class="chapa aviso">{r.nombre}</span>{/each}
        </div>
      {/if}
      <dl class="datos">
        {#if activo.consignacion}
          <dt>Consignación</dt>
          <dd class="texto">{activo.consignacion}</dd>
        {/if}
        {#if activo.epis}
          <dt>EPI</dt>
          <dd>{activo.epis}</dd>
        {/if}
      </dl>
    {/if}
    {#if puedeEditar}
      <p><button class="btn" type="button" onclick={editar}>{vacia ? 'Apuntar la seguridad' : 'Cambiar'}</button></p>
    {/if}
  {/if}
</section>

<style>
  section {
    margin-top: 32px;
    max-width: 760px;
  }
  fieldset {
    border: 0;
    padding: 0;
    margin: 0;
  }
  legend {
    font-size: 13px;
    color: var(--muted);
    margin-bottom: 6px;
  }
  .opciones {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    gap: 6px 16px;
  }
  .riesgos {
    flex-wrap: wrap;
    margin-bottom: 8px;
  }
  .texto {
    white-space: pre-line;
  }
</style>
