<script lang="ts">
  import { api, type Respuesta } from '#lib/api/client.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaLocal, sumarDias } from '#lib/ui/formato.ts';

  /** Preparar un inventario, copiar otro o cambiar sus fechas. */
  type Datos = Pick<Respuesta<'/api/almacen/inventarios/{id}'>, 'id' | 'nombre' | 'desde' | 'hasta' | 'corte'> & {
    tolerancia: number | null;
  };
  let {
    de,
    copiar = false,
    alGuardar,
    alCancelar,
  }: { de?: Datos; copiar?: boolean; alGuardar: (id: number) => void; alCancelar: () => void } = $props();

  const masUno = (d: string) => `${Number(d.slice(0, 4)) + 1}${d.slice(4).replace('-02-29', '-02-28')}`;
  // svelte-ignore state_referenced_locally
  const inicial = de
    ? copiar
      ? { ...de, nombre: '', desde: masUno(de.desde), hasta: masUno(de.hasta), corte: masUno(de.corte) }
      : de
    : {
        nombre: '',
        desde: fechaLocal(),
        hasta: sumarDias(fechaLocal(), 3),
        corte: sumarDias(fechaLocal(), 3),
        tolerancia: null,
      };
  let nombre = $state(inicial.nombre);
  let desde = $state(inicial.desde);
  let hasta = $state(inicial.hasta);
  let corte = $state(inicial.corte);
  let tolerancia = $state<number | null>(inicial.tolerancia);
  const form = new EstadoForm();

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const body = { nombre: nombre.trim(), desde, hasta, corte, tolerancia: tolerancia ?? null };
      if (de && !copiar) {
        await api('PUT', '/api/almacen/inventarios/{id}', { params: { id: de.id }, body });
        return alGuardar(de.id);
      }
      const r = await api('POST', '/api/almacen/inventarios', { body: { ...body, copia_de: de?.id ?? null } });
      alGuardar(r.id);
    });
  }
</script>

<form class="formulario" onsubmit={guardar}>
  <label>Nombre <input required maxlength="90" placeholder="Fin de año" bind:value={nombre} /></label>
  <div class="fila">
    <label>Se empieza a contar <CampoFecha required bind:value={desde} /></label>
    <label>Se acaba de contar <CampoFecha required bind:value={hasta} /></label>
  </div>
  <label>Día del inventario <CampoFecha required bind:value={corte} /></label>
  <p class="muted">
    El informe dice lo que había al acabar ese día, aunque se cuente antes o después. Mientras se cuenta, se puede
    seguir sacando material.
  </p>
  <label>
    Explicar las diferencias de más de (€)
    <input type="number" min="0" step="0.01" placeholder="Ninguna" bind:value={tolerancia} />
  </label>
  {#if copiar}
    <p class="muted">Se copia qué se cuenta cada día y quién. Lo contado no se copia.</p>
  {/if}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>Guardar</button>
    <button class="btn sutil" type="button" onclick={alCancelar}>Cancelar</button>
  </div>
</form>

<style>
  form {
    display: grid;
    gap: 12px;
    max-width: 560px;
    margin: 12px 0 24px;
  }
  label {
    display: grid;
    gap: 4px;
    min-width: 0;
  }
  p {
    margin: 0;
  }
  .fila {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
  }
</style>
