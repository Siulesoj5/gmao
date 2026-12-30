<script lang="ts">
  import { untrack } from 'svelte';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import SelectorProveedor from '#lib/features/proveedores/SelectorProveedor.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaLocal } from '#lib/ui/formato.ts';
  import PaginaFormulario from '#lib/ui/PaginaFormulario.svelte';
  import { normalizar } from '#lib/ui/texto.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { CADA_CUOTA, CLASES } from './vista.ts';

  /** Un contrato o una garantía: quién responde, de qué máquinas, qué entra y hasta cuándo. */
  type Ficha = Respuesta<'/api/coberturas/{id}'>;
  let {
    cobertura = null,
    maquina = 0,
    alGuardar,
    alCancelar,
  }: {
    cobertura?: Ficha | null;
    maquina?: number;
    alGuardar: (id: number) => void;
    alCancelar: () => void;
  } = $props();
  const x = untrack(() => cobertura);
  let clase = $state(x?.clase ?? 'contrato');
  let titulo = $state(x?.titulo ?? '');
  let proveedor_id = $state(x?.proveedor_id ?? 0);
  let referencia = $state(x?.referencia ?? '');
  let desde = $state(x?.desde ?? fechaLocal());
  let hasta = $state(x?.hasta ?? '');
  let renueva_meses = $state<number | null>(x?.renueva_meses ?? null);
  let preaviso_dias = $state<number | null>(x?.preaviso_dias ?? 0);
  let mano_obra = $state(x ? x.mano_obra === 1 : true);
  let repuestos = $state(x?.repuestos === 1);
  let desplazamiento = $state(x?.desplazamiento === 1);
  let incluye = $state(x?.incluye ?? '');
  let excluye = $state(x?.excluye ?? '');
  let max_intervenciones = $state<number | null>(x?.max_intervenciones ?? null);
  let max_horas_uso = $state<number | null>(x?.max_horas_uso ?? null);
  let horas_llegada = $state<number | null>(x?.horas_llegada ?? null);
  let horas_solucion = $state<number | null>(x?.horas_solucion ?? null);
  let cuota = $state<number | null>(x?.cuota ?? null);
  let cuota_cada = $state(x?.cuota_cada ?? 'mes');
  let motivo = $state('');
  let elegidas = $state<number[]>(x ? x.activos.map((a) => a.id) : untrack(() => (maquina ? [maquina] : [])));
  let busca = $state('');
  const maquinas = api('GET', '/api/activos');
  const form = new EstadoForm();
  const garantia = $derived(clase === 'garantia');

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const body = {
        ...{ titulo: titulo.trim(), proveedor_id, referencia, desde, hasta: hasta || null },
        ...{ renueva_meses: garantia || !hasta ? null : renueva_meses, preaviso_dias: preaviso_dias ?? 0 },
        ...{ mano_obra, repuestos, desplazamiento, incluye, excluye, max_intervenciones, max_horas_uso },
        ...{ horas_llegada, horas_solucion },
        ...{ cuota: garantia ? null : cuota, cuota_cada: !garantia && cuota ? cuota_cada : null },
        ...{ responsable_id: x?.responsable_id ?? null, activos: elegidas },
      };
      const id = x
        ? (await api('PUT', '/api/coberturas/{id}', { params: { id: x.id }, body: { ...body, motivo } }), x.id)
        : (await api('POST', '/api/coberturas', { body: { ...body, clase } })).id;
      avisos.ok('Guardado');
      alGuardar(id);
    });
  }
</script>

<PaginaFormulario
  icono="shield-check"
  seccion={x ? undefined : 'Contratos y garantías'}
  titulo={x ? 'Cambiar' : 'Nuevo contrato o garantía'}
  accion="Guardar"
  ocupado={form.ocupado}
  error={form.error}
  onsubmit={enviar}
  {alCancelar}
>
  {#snippet cabeza()}
    <input
      class="nombre-ficha"
      required
      maxlength="160"
      placeholder="Cómo se llama"
      aria-label="Cómo se llama"
      bind:value={titulo}
    />
  {/snippet}
  {#if !x}
    <div class="pestanas" role="group" aria-label="Qué es">
      {#each Object.entries(CLASES) as [v, n] (v)}
        <button type="button" aria-pressed={clase === v} onclick={() => (clase = v as typeof clase)}>{n}</button>
      {/each}
    </div>
  {/if}
  <label class="campo">
    <span><Icono nombre="externos" tamano={16} />Quién responde</span>
    <SelectorProveedor required bind:valor={proveedor_id} />
  </label>
  <label class="campo">
    <span><Icono nombre="hash" tamano={16} />Su número</span>
    <input maxlength="80" placeholder="El que le da el proveedor" bind:value={referencia} />
  </label>
  <fieldset class="cubre">
    <legend>Qué cubre</legend>
    <label><input type="checkbox" bind:checked={mano_obra} />Mano de obra</label>
    <label><input type="checkbox" bind:checked={repuestos} />Repuestos</label>
    <label><input type="checkbox" bind:checked={desplazamiento} />Desplazamiento</label>
  </fieldset>
  <label class="campo">
    <span><Icono nombre="list-checks" tamano={16} />Qué incluye</span>
    <textarea maxlength="2000" placeholder="Añadir" bind:value={incluye}></textarea>
  </label>
  <label class="campo">
    <span><Icono nombre="circle-alert" tamano={16} />Qué no incluye</span>
    <textarea maxlength="2000" placeholder="Añadir" bind:value={excluye}></textarea>
  </label>
  <h2 class="doc-seccion"><Icono nombre="activos" tamano={17} />Máquinas <span class="n">{elegidas.length}</span></h2>
  {#await maquinas then lista}
    {@const q = normalizar(busca)}
    <input type="search" placeholder="Buscar una máquina" aria-label="Buscar una máquina" bind:value={busca} />
    <div class="maquinas">
      {#each lista.filter((a) => elegidas.includes(a.id) || normalizar(`${a.codigo} ${a.nombre}`).includes(q)) as a (a.id)}
        <label><input type="checkbox" value={a.id} bind:group={elegidas} />{a.codigo} · {a.nombre}</label>
      {/each}
    </div>
  {/await}
  {#if x}
    <label class="campo">
      <span><Icono nombre="pencil" tamano={16} />Por qué se cambia</span>
      <input maxlength="300" placeholder="Queda apuntado" bind:value={motivo} />
    </label>
  {/if}
  {#snippet lado()}
    <h2 class="doc-seccion"><Icono nombre="calendar" tamano={17} />Hasta cuándo</h2>
    <div class="hoja-campos">
      <label class="campo">
        <span><Icono nombre="calendar" tamano={16} />Desde</span><CampoFecha required bind:value={desde} />
      </label>
      <label class="campo">
        <span><Icono nombre="calendar" tamano={16} />Hasta</span><CampoFecha bind:value={hasta} />
        <small class="muted">Vacía: sin fecha de fin.</small>
      </label>
      {#if !garantia && hasta}
        <label class="campo">
          <span><Icono nombre="repeat" tamano={16} />Se renueva cada (meses)</span>
          <input type="number" min="1" max="120" step="1" placeholder="No" bind:value={renueva_meses} />
        </label>
        <label class="campo">
          <span><Icono nombre="clock" tamano={16} />Días de preaviso</span>
          <input type="number" min="0" max="365" step="1" bind:value={preaviso_dias} />
          <small class="muted">Lo que hay que avisar antes para no seguir.</small>
        </label>
      {/if}
      <label class="campo">
        <span><Icono nombre="wrench" tamano={16} />Intervenciones</span>
        <input type="number" min="1" max="10000" step="1" placeholder="Sin límite" bind:value={max_intervenciones} />
        <small class="muted">Las que entran{garantia ? '' : ' cada periodo'}.</small>
      </label>
      <label class="campo">
        <span><Icono nombre="gauge" tamano={16} />Horas de uso</span>
        <input type="number" min="1" step="any" placeholder="Sin límite" bind:value={max_horas_uso} />
        <small class="muted">Cubre hasta que la máquina llegue a ellas.</small>
      </label>
      <label class="campo">
        <span><Icono nombre="clock" tamano={16} />Llega en (horas)</span>
        <input type="number" min="0.25" max="8760" step="any" placeholder="Sin pactar" bind:value={horas_llegada} />
        <small class="muted">Horas seguidas desde que se le avisa.</small>
      </label>
      <label class="campo">
        <span><Icono nombre="clock" tamano={16} />Lo resuelve en (horas)</span>
        <input type="number" min="0.25" max="8760" step="any" placeholder="Sin pactar" bind:value={horas_solucion} />
      </label>
      {#if !garantia}
        <div class="campo">
          <span><Icono nombre="euro" tamano={16} />Cuota (€)</span>
          <span class="fila">
            <input aria-label="Cuota en euros" type="number" min="0" step="0.01" placeholder="No" bind:value={cuota} />
            <select aria-label="Cada cuánto se paga" bind:value={cuota_cada}>
              {#each Object.entries(CADA_CUOTA) as [v, n] (v)}<option value={v}>{n}</option>{/each}
            </select>
          </span>
        </div>
      {/if}
    </div>
  {/snippet}
</PaginaFormulario>

<style>
  .cubre {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 20px;
    border: 0;
    margin: 12px 0;
    padding: 0;
  }
  .cubre label,
  .maquinas label {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .maquinas {
    display: grid;
    gap: 6px;
    max-height: 260px;
    margin: 10px 0 16px;
    overflow: auto;
  }
</style>
