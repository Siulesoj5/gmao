<script lang="ts">
  import { cantidadDe } from '#lib/ui/valores-campo.ts';
  import PaginaFormulario from '#lib/ui/PaginaFormulario.svelte';
  import Interruptor from '#lib/ui/Interruptor.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { untrack } from 'svelte';
  import { resolve } from '$app/paths';
  import { api, type Esquema, type Respuesta } from '#lib/api/client.ts';
  import SelectorMaestro from '#lib/features/maestros/SelectorMaestro.svelte';
  import SelectorProveedor from '#lib/features/proveedores/SelectorProveedor.svelte';
  import CampoCodigo from '#lib/ui/CampoCodigo.svelte';
  import CampoMarca from '#lib/features/maestros/CampoMarca.svelte';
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
  let revisar_al_recibir = $state(Boolean(r?.revisar_al_recibir));
  let activo = $state(r ? Boolean(r.activo) : true);
  let notas = $state(r?.notas ?? '');
  let clase = $state(r?.clase ?? 'repuesto');
  let epi = $state(r?.epi ?? '');
  let talla = $state(r?.talla ?? '');
  let vida_meses = $state<number | null>(r?.vida_meses ?? null);
  let stock_critico = $state<number | null>(r?.stock_critico ?? 0);
  let proxima_calibracion = $state(r?.proxima_calibracion ?? '');
  const CLASES = {
    repuesto: 'Repuesto',
    consumible: 'Consumible',
    herramienta: 'Herramienta',
    instrumento: 'Instrumento de medida',
    epi: 'Equipo de protección (EPI)',
  };
  const form = new EstadoForm();
  let otros = $state.raw<Esquema<'Repuesto'>[]>([]);
  void api('GET', '/api/almacen/repuestos')
    .then((l) => (otros = l))
    .catch(() => undefined);
  const fabricantes = $derived(
    [...new Set(otros.map((x) => x.fabricante).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'es')),
  );

  // Antes de dar otro de alta, los que se le parecen: si es el mismo, se usa ese.
  let parecidos = $state.raw<Respuesta<'/api/almacen/repuestos/parecidos'>>([]);
  let parecido_motivo = $state('');
  const PORQUE = { codigo: 'mismo código', referencia: 'misma referencia', descripcion: 'misma descripción' };
  $effect(() => {
    if (r) return;
    const query = { codigo, descripcion, fabricante, referencia_fabricante, talla: clase === 'epi' ? talla : '' };
    const espera = setTimeout(() => {
      if (!`${codigo}${descripcion}${referencia_fabricante}`.trim()) return void (parecidos = []);
      api('GET', '/api/almacen/repuestos/parecidos', { query })
        .then((l) => (parecidos = l))
        .catch(() => undefined);
    }, 400);
    return () => clearTimeout(espera);
  });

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
    revisar_al_recibir,
    activo,
    notas,
    clase,
    ...(clase === 'epi' ? { epi: epi || null, talla: talla.trim(), vida_meses: vida_meses ?? null } : {}),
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
        const { id } = await api('POST', '/api/almacen/repuestos', {
          body: { ...body, precio: precio ?? 0, parecido_motivo: parecido_motivo.trim() },
        });
        avisos.ok('Repuesto dado de alta');
        alGuardar(id);
      }
    });
  }
</script>

<PaginaFormulario
  icono="package"
  seccion={r ? undefined : 'Repuestos'}
  titulo={r ? 'Cambiar el repuesto' : 'Nuevo repuesto'}
  accion={r ? 'Guardar' : 'Dar de alta'}
  ocupado={form.ocupado}
  error={form.error}
  onsubmit={enviar}
  {alCancelar}
>
  {#snippet cabeza()}
    <input
      class="nombre-ficha"
      required
      maxlength="200"
      placeholder="Descripción del repuesto"
      aria-label="Descripción del repuesto"
      bind:value={descripcion}
    />
    <CampoCodigo
      clase="repuesto"
      max={40}
      existentes={otros.map((x) => ({ codigo: x.codigo, nombre: x.descripcion }))}
      propio={r?.codigo ?? ''}
      bind:valor={codigo}
    />
  {/snippet}
  {#if parecidos.length || parecido_motivo || form.error.startsWith('Se parece a')}
    <div class="parecidos" role="status">
      <p><strong>Puede que ya esté.</strong> Si es uno de estos, no hace falta darlo de alta otra vez.</p>
      <ul>
        {#each parecidos as x (x.id)}
          <li>
            <a href={resolve('/almacen/[id]', { id: String(x.id) })} target="_blank">{x.codigo}</a>
            {x.descripcion}{x.fabricante ? ` · ${x.fabricante}` : ''}{x.referencia_fabricante
              ? ` ${x.referencia_fabricante}`
              : ''}
            <span class="muted">({PORQUE[x.porque]}{x.activo ? '' : ', de baja'})</span>
          </li>
        {/each}
      </ul>
    </div>
    <label class="campo">
      <span><Icono nombre="info" tamano={16} />Si es otro, en qué se diferencia</span><input
        placeholder="Obligatorio si es otro"
        required={parecidos.length > 0}
        maxlength="300"
        bind:value={parecido_motivo}
      />
    </label>
  {/if}
  <h2 class="doc-seccion"><Icono nombre="tag" tamano={17} />Qué es</h2>
  <label class="campo">
    <span><Icono nombre="shapes" tamano={16} />Clase</span>
    <select bind:value={clase}>
      {#each Object.entries(CLASES) as [v, n] (v)}<option value={v}>{n}</option>{/each}
    </select>
  </label>
  <label class="campo">
    <span><Icono nombre="shapes" tamano={16} />Familia</span>
    <SelectorMaestro lista="familias" vacio="Sin familia" bind:valor={familia} />
  </label>
  <label class="campo">
    <span><Icono nombre="ruler" tamano={16} />Unidad</span>
    <SelectorMaestro
      lista="unidades"
      guarda="detalle"
      texto={(u) => `${u.detalle} · ${u.nombre}`}
      required
      bind:valor={unidad}
    />
  </label>
  <label class="campo">
    <span><Icono nombre="factory" tamano={16} />Fabricante</span><CampoMarca
      placeholder="Añadir"
      maxlength={120}
      opciones={fabricantes}
      bind:valor={fabricante}
    />
  </label>
  <label class="campo">
    <span><Icono nombre="hash" tamano={16} />Referencia del fabricante</span><input
      placeholder="Añadir"
      maxlength="80"
      bind:value={referencia_fabricante}
    />
  </label>
  {#if clase === 'instrumento'}
    <label class="campo">
      <span><Icono nombre="calendar" tamano={16} />Próxima calibración</span><CampoFecha
        bind:value={proxima_calibracion}
      />
    </label>
  {/if}
  {#if clase === 'epi'}
    <label class="campo">
      <span><Icono nombre="shield-check" tamano={16} />Qué EPI es</span>
      <SelectorMaestro lista="epis" required bind:valor={epi} />
    </label>
    <label class="campo">
      <span><Icono nombre="ruler" tamano={16} />Talla</span>
      <input placeholder="42, M…" maxlength="20" bind:value={talla} />
      <small class="muted">Cada talla es un artículo distinto, con sus existencias.</small>
    </label>
    <label class="campo">
      <span><Icono nombre="calendar" tamano={16} />Se cambia cada (meses)</span>
      <input placeholder="Lo que diga el fabricante" type="number" min="1" max="240" step="1" bind:value={vida_meses} />
    </label>
  {/if}
  <h2 class="doc-seccion"><Icono nombre="shopping-cart" tamano={17} />Compra</h2>
  <label class="campo">
    <span><Icono nombre="truck" tamano={16} />Proveedor habitual</span>
    <SelectorProveedor vacio="Ninguno" bind:valor={proveedor_id} />
  </label>
  <label class="campo">
    <span><Icono nombre="hash" tamano={16} />Referencia del proveedor</span><input
      placeholder="Añadir"
      maxlength="80"
      bind:value={referencia_proveedor}
    />
  </label>
  {#if !r}
    <label class="campo">
      <span><Icono nombre="euro" tamano={16} />Precio de compra (€)</span><input
        placeholder="Añadir"
        type="number"
        max="1000000"
        min="0"
        step="0.0001"
        bind:value={precio}
      />
    </label>
  {/if}
  <label class="campo">
    <span><Icono nombre="file-text" tamano={16} />Notas</span><textarea placeholder="Añadir" bind:value={notas}
    ></textarea>
  </label>
  {#snippet lado()}
    <h2 class="doc-seccion"><Icono nombre="boxes" tamano={17} />Existencias</h2>
    <div class="hoja-campos">
      <label class="campo">
        <span><Icono nombre="arrow-down" tamano={16} />Stock mínimo</span><input
          placeholder="Añadir"
          type="number"
          {...cantidadDe(unidad, true)}
          max="1000000"
          bind:value={stock_minimo}
        /><small class="muted">El de seguridad.</small>
      </label>
      <label class="campo">
        <span><Icono nombre="shopping-cart" tamano={16} />Punto de pedido</span><input
          placeholder="Añadir"
          type="number"
          {...cantidadDe(unidad, true)}
          max="1000000"
          bind:value={punto_pedido}
        />
      </label>
      <label class="campo">
        <span><Icono nombre="arrow-up" tamano={16} />Stock máximo</span><input
          placeholder="Añadir"
          type="number"
          {...cantidadDe(unidad, true)}
          max="1000000"
          bind:value={stock_maximo}
        />
      </label>
      <label class="campo">
        <span><Icono nombre="averias" tamano={16} />Stock crítico</span>
        <input
          placeholder="Añadir"
          type="number"
          {...cantidadDe(unidad, true)}
          max="1000000"
          bind:value={stock_critico}
        /><small class="muted"> Por debajo salta la alarma. </small>
      </label>
    </div>
    <h2 class="doc-seccion"><Icono nombre="gauge" tamano={17} />Importancia</h2>
    <div class="hoja-campos">
      <div class="campo">
        <span><Icono nombre="averias" tamano={16} />Crítico</span><Interruptor
          bind:marcado={critico}
          texto={critico ? 'Sí' : 'No'}
          etiqueta="Crítico"
        /><small class="muted">Su falta para una máquina crítica.</small>
      </div>
      <div class="campo">
        <span><Icono nombre="clipboard-check" tamano={16} />Se revisa al llegar</span><Interruptor
          bind:marcado={revisar_al_recibir}
          texto={revisar_al_recibir ? 'Sí' : 'No'}
          etiqueta="Se revisa al llegar"
        /><small class="muted">No se puede usar hasta que alguien diga que está bien.</small>
      </div>
      {#if r}
        <div class="campo">
          <span><Icono nombre="circle-play" tamano={16} />En uso</span><Interruptor
            bind:marcado={activo}
            texto={activo ? 'Sí' : 'No'}
            etiqueta="En uso"
          />
        </div>
      {/if}
    </div>
  {/snippet}
</PaginaFormulario>

<style>
  .parecidos {
    border: 1px solid var(--border);
    border-left: 3px solid var(--warning, #d97706);
    border-radius: 8px;
    padding: 10px 14px;
    margin: 0 0 10px;
  }
  .parecidos p {
    margin: 0;
  }
  .parecidos ul {
    margin: 6px 0 0;
    padding-left: 18px;
  }
</style>
