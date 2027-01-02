<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaLocal, numero, sumarDias } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { type Articulo, haceFalta } from './protegido.ts';

  /** Cuando algo no sale porque está protegido, pedir permiso sin irse de la orden. */
  let { repuestoId, ordenId, sacar }: { repuestoId: number; ordenId: number; sacar: number } = $props();
  const gestiona = leerSesion().puede('almacen.gestionar');
  const datos = $derived(
    api('GET', '/api/almacen/protegido', { query: { repuesto_id: repuestoId } }).catch(() => null),
  );
  const form = new EstadoForm();
  let motivo = $state('');
  let hasta = $state(sumarDias(fechaLocal(), 7));
  let hecho = $state('');

  const pedir = (x: Articulo) =>
    void form.run(async () => {
      const r = await api('POST', '/api/almacen/protegido/autorizaciones', {
        body: { repuesto_id: repuestoId, orden_id: ordenId, cantidad: haceFalta(x, sacar), hasta, motivo },
      });
      hecho = r.vale ? 'Permiso dado: ya se puede sacar.' : 'Pedido. Te avisará cuando lo decidan.';
      avisos.ok(r.vale ? 'Permiso dado' : 'Permiso pedido');
    });
</script>

{#await datos then d}
  {@const x = d?.articulos[0]}
  {#if hecho}<p class="muted" role="status">{hecho}</p>
  {:else if x && haceFalta(x, sacar) > 0}
    <div class="pedir">
      <p>
        Hay {numero(x.hay)}
        {x.unidad} y {numero(x.protegida)} están protegidos: {x.motivo}. Hace falta permiso para {numero(
          haceFalta(x, sacar),
        )}.
      </p>
      <label>
        <span>Para qué hace falta</span>
        <input maxlength="300" bind:value={motivo} />
      </label>
      <label><span>Hasta cuándo</span><CampoFecha required bind:value={hasta} /></label>
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      <button class="btn" type="button" disabled={form.ocupado || !motivo.trim() || !hasta} onclick={() => pedir(x)}>
        {gestiona && !x.dos_personas ? 'Dar permiso' : 'Pedir permiso'}
      </button>
    </div>
  {/if}
{/await}

<style>
  .pedir {
    display: grid;
    gap: 10px;
    justify-items: start;
    margin: 10px 0;
    padding-left: 12px;
    border-left: 3px solid var(--warn);
  }
  .pedir p {
    margin: 0;
  }
  .pedir label {
    display: grid;
    gap: 4px;
    width: min(100%, 420px);
  }
  label > :global(:not(span)) {
    width: 100%;
    min-width: 0;
  }
</style>
