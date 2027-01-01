<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Si el trabajo es una inversión: se propone aquí y lo decide quien lleva los costes. */
  let { orden }: { orden: number } = $props();
  const sesion = leerSesion();
  const ve = sesion.puede('costes.ver') && sesion.tieneModulo('costes');
  let version = $state(0);
  const params = $derived({ id: orden });
  const datos = $derived.by(() => {
    void version;
    return ve ? api('GET', '/api/costes/ordenes/{id}/inversion', { params }) : null;
  });
  let proponiendo = $state(false);
  let motivo = $state('');
  let respuesta = $state('');
  const form = new EstadoForm();
  const proponer = () =>
    form.run(async () => {
      await api('POST', '/api/costes/ordenes/{id}/inversion', { params, body: { motivo: motivo.trim() } });
      avisos.ok('Propuesto a quien lleva los costes');
      proponiendo = false;
      version++;
    });
  const decidir = (si: boolean) =>
    form.run(async () => {
      if (!si && !respuesta.trim()) throw new Error('Di por qué no es una inversión');
      await api('POST', '/api/costes/ordenes/{id}/inversion/decidir', {
        params,
        body: { si, respuesta: respuesta.trim() },
      });
      avisos.ok(si ? 'Cuenta como inversión' : 'Cuenta como gasto');
      version++;
    });
</script>

{#if datos}
  <Cargando promesa={datos} callado>
    {#snippet children(d)}
      {@const x = d.inversion}
      {#if x}
        <p>
          <span class="chapa {x.estado === 'propuesta' ? 'aviso' : x.estado === 'si' ? 'violeta' : 'gris'}">
            {x.estado === 'propuesta'
              ? 'Propuesta como inversión'
              : x.estado === 'si'
                ? 'Cuenta como inversión'
                : 'Cuenta como gasto'}
          </span>
          {x.motivo}
          <span class="muted">({x.propuesta_por ?? 'alguien que ya no está'}, {fecha(x.propuesta)})</span>
          {#if x.decidida && x.respuesta}<br />{x.decidida_por ?? 'Se'}: {x.respuesta}{/if}
        </p>
      {/if}
      {#if d.puede_decidir}
        <form
          onsubmit={(e) => {
            e.preventDefault();
            void decidir(true);
          }}
        >
          <label>Comentario <input maxlength="500" bind:value={respuesta} /></label>
          <button class="btn primario" disabled={form.ocupado}>Es una inversión</button>
          <button class="btn" type="button" disabled={form.ocupado} onclick={() => decidir(false)}>
            No, es un gasto
          </button>
        </form>
      {:else if proponiendo}
        <form
          onsubmit={(e) => {
            e.preventDefault();
            void proponer();
          }}
        >
          <label>
            Por qué es una inversión
            <input required maxlength="500" placeholder="Alarga la vida del torno diez años" bind:value={motivo} />
          </label>
          <button class="btn primario" disabled={form.ocupado}>Proponer</button>
          <button class="btn sutil" type="button" onclick={() => (proponiendo = false)}>Cancelar</button>
        </form>
      {:else if d.puede_proponer}
        <p>
          <button class="btn sutil" type="button" onclick={() => (proponiendo = true)}>
            Proponer que cuente como inversión
          </button>
        </p>
      {/if}
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    {/snippet}
  </Cargando>
{/if}

<style>
  p {
    margin: 8px 0;
  }
  form {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: 8px;
    max-width: 680px;
    margin: 8px 0;
  }
  label {
    display: grid;
    gap: 4px;
    flex: 1 1 260px;
  }
</style>
