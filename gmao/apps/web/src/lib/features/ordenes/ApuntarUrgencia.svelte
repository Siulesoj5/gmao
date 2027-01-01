<script lang="ts">
  import { untrack } from 'svelte';
  import { api, type Esquema } from '#lib/api/client.ts';
  import SelectorMaestro from '#lib/features/maestros/SelectorMaestro.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import PaginaFormulario from '#lib/ui/PaginaFormulario.svelte';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Una avería que no podía esperar y se apunta después de atenderla. Lo que se cambió y las horas se ponen luego, al
   * terminar la orden, como en cualquier otra.
   */
  let {
    activos,
    activoInicial = null,
    alCrear,
    alCancelar,
  }: {
    activos: Esquema<'Activo'>[];
    activoInicial?: number | null;
    alCrear: (id: number) => void;
    alCancelar: () => void;
  } = $props();

  let activo_id = $state(untrack(() => activoInicial) ?? 0);
  let titulo = $state('');
  let motivo = $state('');
  let medidas = $state('');
  let segura = $state<'' | 'si' | 'no' | 'no_hacia_falta'>('');
  let sin_seguridad = $state('');
  let empezo = $state('');
  let acabo = $state('');
  let sigue_parada = $state(false);
  let riesgo = $state(false);
  let especialidad = $state('');
  const form = new EstadoForm();
  /** La hora del aparato, con su zona. */
  const conZona = (v: string) => (v ? new Date(v).toISOString() : null);

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const { id } = await api('POST', '/api/urgencias', {
        body: {
          ...{ activo_id, titulo: titulo.trim(), motivo, medidas, especialidad, riesgo, sigue_parada },
          ...(segura === 'si' ? { segura: true } : segura === 'no' ? { segura: false, sin_seguridad } : {}),
          ...{ empezo: conZona(empezo) ?? '', acabo: conZona(acabo) },
        },
      });
      avisos.ok('Apuntada. Termina el parte y otra persona la revisará');
      alCrear(id);
    });
  }
</script>

<PaginaFormulario
  icono="averias"
  seccion="Órdenes de trabajo"
  titulo="Urgencia ya atendida"
  accion="Apuntar"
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
      placeholder="Qué pasaba"
      aria-label="Qué pasaba"
      bind:value={titulo}
    />
  {/snippet}
  <p class="muted">Para una avería que no podía esperar a que se abriera la orden. Otra persona la revisa después.</p>
  <label class="campo">
    <span><Icono nombre="activos" tamano={16} />Máquina</span>
    <select required bind:value={activo_id}>
      <option value={0} disabled>Elige…</option>
      {#each activos as a (a.id)}<option value={a.id}>{a.codigo} · {a.nombre}</option>{/each}
    </select>
  </label>
  <label class="campo">
    <span><Icono nombre="clock" tamano={16} />Por qué no podía esperar</span>
    <textarea required maxlength="1000" rows="2" bind:value={motivo}></textarea>
  </label>
  <h2 class="doc-seccion"><Icono nombre="shield-check" tamano={17} />Seguridad</h2>
  <label class="campo">
    <span><Icono nombre="shield-check" tamano={16} />Qué se hizo para que no hubiera peligro</span>
    <textarea required maxlength="1000" rows="2" bind:value={medidas}></textarea>
  </label>
  <label class="campo">
    <span><Icono nombre="shield-check" tamano={16} />¿Se consignó la máquina y se llevaban los EPI?</span>
    <select required bind:value={segura}>
      <option value="" disabled>Elige…</option>
      <option value="si">Sí</option>
      <option value="no">No</option>
      <option value="no_hacia_falta">En esta máquina no hace falta</option>
    </select>
  </label>
  {#if segura === 'no'}
    <label class="campo">
      <span><Icono nombre="circle-alert" tamano={16} />Por qué no</span>
      <textarea required maxlength="1000" rows="2" bind:value={sin_seguridad}></textarea>
    </label>
  {/if}
  <label class="fila">
    <input type="checkbox" bind:checked={riesgo} /> Había peligro para alguien o para el medio ambiente
  </label>
  {#snippet lado()}
    <h2 class="doc-seccion"><Icono nombre="calendar" tamano={17} />Cuándo fue</h2>
    <div class="hoja-campos">
      <label class="campo">
        <span><Icono nombre="clock" tamano={16} />Empezó</span>
        <input type="datetime-local" required bind:value={empezo} />
      </label>
      <label class="campo">
        <span><Icono nombre="clock" tamano={16} />Acabó</span>
        <input type="datetime-local" bind:value={acabo} />
        <small class="muted">Vacío, si todavía no se ha acabado.</small>
      </label>
      <label class="campo">
        <span><Icono nombre="wrench" tamano={16} />Especialidad</span>
        <SelectorMaestro lista="especialidades" vacio="Cualquiera" bind:valor={especialidad} />
      </label>
      <label class="fila"><input type="checkbox" bind:checked={sigue_parada} /> La máquina sigue parada</label>
    </div>
  {/snippet}
</PaginaFormulario>
