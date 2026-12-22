<script lang="ts">
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { untrack } from 'svelte';
  import { api, type Esquema } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Alta o cambio de un repuesto (artículo del almacén). El precio medio solo se pone al darlo de alta: luego lo
   * recalculan las entradas. El punto de pedido es opcional: si no se pone, se usa el stock mínimo. En el mismo
   * catálogo van consumibles, herramientas e instrumentos (estos, con su próxima calibración). El stock crítico es lo
   * que tiene que haber siempre; el de seguridad, el colchón frente a la variación del consumo y del plazo.
   */
  let {
    repuesto = null,
    alGuardar,
    alCancelar,
  }: { repuesto?: Esquema<'Repuesto'> | null; alGuardar: (id: number) => void; alCancelar: () => void } = $props();

  const r = untrack(() => repuesto);
  let codigo = $state(r?.codigo ?? '');
  let descripcion = $state(r?.descripcion ?? '');
  let familia = $state(r?.familia ?? '');
  let unidad = $state(r?.unidad ?? 'ud');
  let fabricante = $state(r?.fabricante ?? '');
  let referencia_fabricante = $state(r?.referencia_fabricante ?? '');
  let proveedor_id = $state(r?.proveedor_id ?? 0);
  let referencia_proveedor = $state(r?.referencia_proveedor ?? '');
  let precio = $state<number | null>(null);
  let stock_minimo = $state<number | null>(r?.stock_minimo ?? 0);
  let stock_maximo = $state<number | null>(r?.stock_maximo ?? null);
  let punto_pedido = $state<number | null>(r?.punto_pedido ?? null);
  let critico = $state(Boolean(r?.critico));
  let activo = $state(r ? Boolean(r.activo) : true);
  let notas = $state(r?.notas ?? '');
  let clase = $state(r?.clase ?? 'repuesto');
  let stock_critico = $state<number | null>(r?.stock_critico ?? 0);
  let proxima_calibracion = $state(r?.proxima_calibracion ?? '');
  const CLASES = {
    repuesto: 'Repuesto',
    consumible: 'Consumible',
    herramienta: 'Herramienta',
    instrumento: 'Instrumento de medida',
  };
  const form = new EstadoForm();
  const familias = api('GET', '/api/maestros/{lista}', { params: { lista: 'familias' } });
  const proveedores = api('GET', '/api/proveedores').catch(() => []);
  const UNIDADES = ['ud', 'juego', 'm', 'kg', 'l', 'caja', 'rollo'];

  const cuerpo = () => ({
    codigo: codigo.trim(),
    descripcion: descripcion.trim(),
    familia: familia || null,
    unidad,
    fabricante,
    referencia_fabricante,
    proveedor_id: proveedor_id || null,
    referencia_proveedor,
    stock_minimo: stock_minimo ?? 0,
    stock_maximo: stock_maximo ?? null,
    punto_pedido: punto_pedido ?? null,
    critico,
    activo,
    notas,
    clase,
    stock_critico: stock_critico ?? 0,
    proxima_calibracion: clase === 'instrumento' ? proxima_calibracion || null : null,
  });
  /** Lo que había al abrir el formulario, para poder deshacer. */
  const antes = cuerpo();

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    const recargar = alGuardar;
    void form.run(async () => {
      const body = cuerpo();
      if (r) {
        await api('PUT', '/api/almacen/repuestos/{id}', { params: { id: r.id }, body });
        avisos.hecho(
          'Repuesto guardado',
          () => api('PUT', '/api/almacen/repuestos/{id}', { params: { id: r.id }, body: antes }),
          () => recargar(r.id),
        );
        alGuardar(r.id);
      } else {
        const { id } = await api('POST', '/api/almacen/repuestos', { body: { ...body, precio: precio ?? 0 } });
        avisos.ok('Repuesto dado de alta');
        alGuardar(id);
      }
    });
  }
</script>

<form class="formulario" onsubmit={enviar}>
  <h2>{r ? 'Cambiar el repuesto' : 'Nuevo repuesto'}</h2>
  <div class="rejilla">
    <label class="campo">
      <span>Clase</span>
      <select bind:value={clase}>
        {#each Object.entries(CLASES) as [v, n] (v)}<option value={v}>{n}</option>{/each}
      </select>
    </label>
    <label class="campo"><span>Código</span><input required maxlength="40" bind:value={codigo} /></label>
    <label class="campo"><span>Descripción</span><input required maxlength="200" bind:value={descripcion} /></label>
    <label class="campo">
      <span>Familia</span>
      <select bind:value={familia}>
        <option value="">Sin familia</option>
        {#await familias then f}
          {#each f.filas.filter((x) => x.activo || x.codigo === familia) as x (x.codigo)}
            <option value={x.codigo}>{x.nombre}</option>
          {/each}
        {/await}
      </select>
    </label>
    <label class="campo">
      <span>Unidad</span>
      <select bind:value={unidad}>
        {#each UNIDADES.includes(unidad) ? UNIDADES : [unidad, ...UNIDADES] as u (u)}<option value={u}>
            {u}
          </option>{/each}
      </select>
    </label>
    <label class="campo"><span>Fabricante</span><input maxlength="120" bind:value={fabricante} /></label>
    <label class="campo">
      <span>Referencia del fabricante</span><input maxlength="80" bind:value={referencia_fabricante} />
    </label>
    <label class="campo">
      <span>Proveedor habitual</span>
      <select bind:value={proveedor_id}>
        <option value={0}>Ninguno</option>
        {#await proveedores then lista}
          {#each lista.filter((p) => p.activo || p.id === proveedor_id) as p (p.id)}
            <option value={p.id}>{p.nombre}</option>
          {/each}
        {/await}
      </select>
    </label>
    <label class="campo">
      <span>Referencia del proveedor</span><input maxlength="80" bind:value={referencia_proveedor} />
    </label>
    {#if !r}
      <label class="campo">
        <span>Precio de compra (€)</span><input type="number" min="0" step="0.0001" bind:value={precio} />
      </label>
    {/if}
    <label class="campo">
      <span>Stock crítico (alarma por debajo)</span>
      <input type="number" min="0" step="any" bind:value={stock_critico} />
    </label>
    {#if clase === 'instrumento'}
      <label class="campo">
        <span>Próxima calibración</span><CampoFecha bind:value={proxima_calibracion} />
      </label>
    {/if}
    <label class="campo">
      <span>Stock mínimo (de seguridad)</span><input type="number" min="0" step="any" bind:value={stock_minimo} />
    </label>
    <label class="campo">
      <span>Punto de pedido</span><input type="number" min="0" step="any" bind:value={punto_pedido} />
    </label>
    <label class="campo">
      <span>Stock máximo</span><input type="number" min="0" step="any" bind:value={stock_maximo} />
    </label>
  </div>
  <label class="campo"><span>Notas</span><textarea bind:value={notas}></textarea></label>
  <div class="fila">
    <label class="fila">
      <input type="checkbox" bind:checked={critico} /> Crítico (su falta para una máquina crítica)
    </label>
    {#if r}<label class="fila"><input type="checkbox" bind:checked={activo} /> En uso</label>{/if}
  </div>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>{r ? 'Guardar' : 'Dar de alta'}</button>
    <button class="btn sutil" type="button" onclick={alCancelar}>Cancelar</button>
  </div>
</form>
