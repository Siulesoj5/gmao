<script lang="ts">
  import { untrack } from 'svelte';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaLocal, sumarDias } from '#lib/ui/formato.ts';
  import PaginaFormulario from '#lib/ui/PaginaFormulario.svelte';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import CifrasExternalizacion from './CifrasExternalizacion.svelte';
  import { type Cifras, DECISIONES } from './externalizacion.ts';
  import SelectorProveedor from './SelectorProveedor.svelte';

  /** Mirar si compensa seguir con un proveedor: primero las cifras, luego qué se propone. */
  let {
    proveedor = 0,
    alGuardar,
    alCancelar,
  }: { proveedor?: number; alGuardar: (id: number) => void; alCancelar: () => void } = $props();
  const hoy = fechaLocal();
  let proveedor_id = $state(untrack(() => proveedor));
  let cobertura_id = $state(0);
  let desde = $state(sumarDias(hoy, -364));
  let hasta = $state(hoy);
  let decision = $state<keyof typeof DECISIONES>('seguir');
  let motivo = $state('');
  let riesgos = $state('');
  let proxima = $state(sumarDias(hoy, 365));
  let contratos = $state.raw<Respuesta<'/api/coberturas'>>([]);
  let cifras = $state.raw<Cifras | null>(null);
  let fallo = $state('');
  const form = new EstadoForm();
  $effect(() => {
    const id = proveedor_id;
    [cobertura_id, contratos] = [0, []];
    if (id)
      void api('GET', '/api/coberturas', { query: { proveedor_id: id } })
        .then((l) => id === proveedor_id && (contratos = l.filter((x) => x.clase === 'contrato')))
        .catch(() => {});
  });
  $effect(() => {
    const query = { proveedor_id, cobertura_id: cobertura_id || undefined, desde, hasta };
    [cifras, fallo] = [null, ''];
    if (!proveedor_id || !desde || !hasta) return;
    let vale = true;
    api('GET', '/api/externalizacion/cifras', { query })
      .then((r) => vale && (cifras = r.resultado))
      .catch((e: Error) => vale && (fallo = e.message));
    return () => (vale = false);
  });
  function enviar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      if (!proveedor_id) return void (form.error = 'Elige el proveedor');
      const { id } = await api('POST', '/api/externalizacion', {
        body: {
          ...{ proveedor_id, cobertura_id: cobertura_id || null, desde, hasta, decision },
          ...{ motivo: motivo.trim(), riesgos: riesgos.trim(), proxima: proxima || null },
        },
      });
      avisos.ok('Guardada, falta aprobarla');
      alGuardar(id);
    });
  }
</script>

<PaginaFormulario
  icono="externos"
  seccion="Si compensa encargar fuera"
  titulo="Mirar un proveedor"
  accion="Guardar"
  ocupado={form.ocupado}
  error={form.error}
  onsubmit={enviar}
  {alCancelar}
>
  <h2 class="doc-seccion"><Icono nombre="indicadores" tamano={17} />Cómo ha ido</h2>
  {#if fallo}<p class="error" role="alert">{fallo}</p>
  {:else if !proveedor_id}<p class="muted">Elige un proveedor para ver sus cifras.</p>
  {:else if !cifras}<p class="muted">Calculando…</p>
  {:else if !cifras.suyo.trabajos}<p class="muted">No ha terminado ningún trabajo en esas fechas.</p>
  {:else}<CifrasExternalizacion {cifras} />{/if}
  <h2 class="doc-seccion"><Icono nombre="list-checks" tamano={17} />Qué se propone</h2>
  <div class="texto">
    <select aria-label="Qué se propone" bind:value={decision}>
      {#each Object.entries(DECISIONES) as [k, n] (k)}<option value={k}>{n}</option>{/each}
    </select>
    <label>Por qué<textarea required rows="3" maxlength="2000" bind:value={motivo}></textarea></label>
    <label>
      Qué puede salir mal
      <textarea rows="2" maxlength="2000" placeholder="No hace falta" bind:value={riesgos}></textarea>
    </label>
  </div>
  {#snippet lado()}
    <h2 class="doc-seccion"><Icono nombre="sliders-horizontal" tamano={17} />Datos</h2>
    <div class="hoja-campos">
      <label class="campo">
        <span><Icono nombre="externos" tamano={16} />Proveedor</span>
        <SelectorProveedor required bind:valor={proveedor_id} />
      </label>
      {#if contratos.length}
        <label class="campo">
          <span><Icono nombre="file-text" tamano={16} />Contrato</span>
          <select bind:value={cobertura_id}>
            <option value={0}>Todo lo que hace</option>
            {#each contratos as x (x.id)}<option value={x.id}>{x.titulo}</option>{/each}
          </select>
        </label>
      {/if}
      <label class="campo">
        <span><Icono nombre="calendar" tamano={16} />Desde</span><CampoFecha required bind:value={desde} />
      </label>
      <label class="campo">
        <span><Icono nombre="calendar" tamano={16} />Hasta</span><CampoFecha required bind:value={hasta} />
      </label>
      <label class="campo">
        <span><Icono nombre="clock" tamano={16} />Volver a mirarlo</span><CampoFecha bind:value={proxima} />
      </label>
    </div>
  {/snippet}
</PaginaFormulario>

<style>
  .texto {
    display: grid;
    gap: 12px;
  }
  .texto label {
    display: grid;
    gap: 4px;
  }
</style>
