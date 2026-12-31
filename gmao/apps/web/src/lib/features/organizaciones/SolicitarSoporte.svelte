<script lang="ts">
  import Icono from '#lib/features/marco/Icono.svelte';
  import { api, type Esquema } from '#lib/api/client.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { ESTADOS_SOPORTE, PERMISOS_SOPORTE_ESCRITURA } from './etiquetas.ts';
  import { PERMISOS } from './vista.ts';

  /**
   * Para el personal de soporte: pedir acceso a una organización por su código. Hasta que alguien que la administra
   * lo autoriza no se ve nada; después, solo se consulta, durante las horas autorizadas. Si hace falta cambiar algo,
   * se pide aquí qué, y la organización decide si lo autoriza.
   */
  let { alCambiar }: { alCambiar: () => void } = $props();
  let codigo = $state('');
  let motivo = $state('');
  let horas = $state(4);
  type Permiso = Esquema<'Permiso'>;
  let cambiar = $state(false);
  let escritura = $state<string[]>([]);
  let lista = $state(api('GET', '/api/soporte/solicitudes'));
  const form = new EstadoForm();

  function pedir(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const pide = cambiar && escritura.length ? { escritura: escritura as Permiso[] } : {};
      await api('POST', '/api/soporte/solicitudes', {
        body: { codigo: codigo.trim(), motivo: motivo.trim(), horas, ...pide },
      });
      avisos.ok('Solicitud enviada a quien administra la organización');
      codigo = '';
      motivo = '';
      cambiar = false;
      escritura = [];
      lista = api('GET', '/api/soporte/solicitudes');
    });
  }
</script>

<section class="formulario">
  <h2>Acceso de soporte</h2>
  <form class="fila" onsubmit={pedir}>
    <label class="campo">
      <span><Icono nombre="hash" tamano={16} />Código de la organización</span><input
        data-solo="codigo"
        placeholder="Obligatorio"
        required
        bind:value={codigo}
      />
    </label>
    <label class="campo">
      <span><Icono nombre="message-square" tamano={16} />Motivo</span><input
        placeholder="Obligatorio"
        required
        maxlength="500"
        bind:value={motivo}
      />
    </label>
    <label class="campo">
      <span><Icono nombre="timer" tamano={16} />Horas</span><input
        placeholder="Añadir"
        type="number"
        min="1"
        max="72"
        bind:value={horas}
      />
    </label>
    <label class="casilla"><input type="checkbox" bind:checked={cambiar} /> Necesito cambiar datos</label>
    <button class="btn primario" disabled={form.ocupado || (cambiar && !escritura.length)}>Pedir acceso</button>
  </form>
  {#if cambiar}
    <fieldset class="cambios">
      <legend>Qué necesitas poder cambiar (di por qué en el motivo)</legend>
      {#each PERMISOS_SOPORTE_ESCRITURA as p (p)}
        <label class="casilla">
          <input type="checkbox" value={p} bind:group={escritura} />
          {PERMISOS[p]?.nombre ?? p}
        </label>
      {/each}
    </fieldset>
  {/if}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <Cargando promesa={lista}>
    {#snippet children(sols)}
      <ul>
        {#each sols as s (s.id)}
          <li>
            {s.organizacion}: {ESTADOS_SOPORTE[s.estado]}
            {#if s.vigente && s.hasta}
              hasta {fechaHora(s.hasta)}
              <button class="btn sutil" type="button" onclick={alCambiar}>Entrar</button>
            {/if}
            <span class="muted">· {s.motivo}</span>
            {#if s.escritura.length}
              <span class="muted">· puedes cambiar: {s.escritura.map((p) => PERMISOS[p]?.nombre ?? p).join(', ')}</span>
            {:else if s.escritura_pedida.length && s.estado !== 'solicitado'}
              <span class="muted">· solo mirar</span>
            {/if}
          </li>
        {:else}
          <li class="muted">Todavía no has pedido ningún acceso.</li>
        {/each}
      </ul>
    {/snippet}
  </Cargando>
</section>

<style>
  .cambios {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 16px;
    margin: 8px 0 12px;
  }
</style>
