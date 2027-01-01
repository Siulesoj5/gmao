<script lang="ts">
  import PaginaFormulario from '#lib/ui/PaginaFormulario.svelte';
  import Interruptor from '#lib/ui/Interruptor.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { untrack } from 'svelte';
  import { api, type Esquema } from '#lib/api/client.ts';
  import CampoCodigo from '#lib/ui/CampoCodigo.svelte';
  import CampoSugerido from '#lib/ui/CampoSugerido.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { TIPOS_PROVEEDOR, type TipoProveedor } from './etiquetas.ts';

  /** Alta o cambio de un proveedor (tabla maestra). Solo administradores. */
  let {
    proveedor = null,
    alGuardar,
    alCancelar,
  }: { proveedor?: Esquema<'Proveedor'> | null; alGuardar: (id: number) => void; alCancelar: () => void } = $props();

  const p = untrack(() => proveedor);
  let codigo = $state(p?.codigo ?? '');
  let nombre = $state(p?.nombre ?? '');
  let nif = $state(p?.nif ?? '');
  let tipo = $state<TipoProveedor>(p?.tipo ?? 'repuestos');
  let contacto = $state(p?.contacto ?? '');
  let telefono = $state(p?.telefono ?? '');
  let email = $state(p?.email ?? '');
  let web = $state(p?.web ?? '');
  let direccion = $state(p?.direccion ?? '');
  let plazo = $state<number | null>(p?.plazo_entrega_dias ?? null);
  let pedidoMinimo = $state<number | null>(p?.pedido_minimo ?? null);
  let homologado = $state(p ? Boolean(p.homologado) : true);
  let activo = $state(p ? Boolean(p.activo) : true);
  let notas = $state(p?.notas ?? '');
  let homologado_hasta = $state(p?.homologado_hasta ?? '');
  let alcance_homologacion = $state(p?.alcance_homologacion ?? '');
  const form = new EstadoForm();
  let otros = $state.raw<Esquema<'Proveedor'>[]>([]);
  void api('GET', '/api/proveedores')
    .then((l) => (otros = l))
    .catch(() => undefined);
  const alcances = $derived([...new Set(otros.map((x) => x.alcance_homologacion).filter(Boolean))]);

  const cuerpo = () => ({
    codigo: codigo.trim(),
    nombre: nombre.trim(),
    nif,
    tipo,
    contacto,
    telefono,
    email: email.trim(),
    web: web.trim(),
    direccion,
    plazo_entrega_dias: plazo ?? null,
    pedido_minimo: pedidoMinimo || null,
    homologado,
    homologado_hasta: homologado_hasta || null,
    alcance_homologacion,
    activo,
    notas,
  });
  /** Lo que había al abrir el formulario, para poder deshacer. */
  const antes = cuerpo();

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    const recargar = alGuardar;
    void form.run(async () => {
      const body = cuerpo();
      if (p) {
        await api('PUT', '/api/proveedores/{id}', { params: { id: p.id }, body });
        avisos.hecho(
          'Proveedor guardado',
          () => api('PUT', '/api/proveedores/{id}', { params: { id: p.id }, body: antes }),
          () => recargar(p.id),
        );
        alGuardar(p.id);
      } else {
        const { id } = await api('POST', '/api/proveedores', { body });
        avisos.ok('Proveedor dado de alta');
        alGuardar(id);
      }
    });
  }
</script>

<PaginaFormulario
  icono="externos"
  seccion={p ? undefined : 'Servicios externos'}
  titulo={p ? 'Cambiar el proveedor' : 'Nuevo proveedor'}
  accion={p ? 'Guardar' : 'Dar de alta'}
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
      placeholder="Nombre o razón social"
      aria-label="Nombre o razón social"
      bind:value={nombre}
    />
    <CampoCodigo clase="proveedor" existentes={otros} propio={p?.codigo ?? ''} bind:valor={codigo} />
  {/snippet}
  <h2 class="doc-seccion"><Icono nombre="user" tamano={17} />Contacto</h2>
  <label class="campo">
    <span><Icono nombre="user" tamano={16} />Persona de contacto</span><input
      data-solo="nombre"
      placeholder="Añadir"
      maxlength="120"
      bind:value={contacto}
    />
  </label>
  <label class="campo">
    <span><Icono nombre="phone" tamano={16} />Teléfono</span><input
      placeholder="Añadir"
      type="tel"
      maxlength="40"
      bind:value={telefono}
    />
  </label>
  <label class="campo">
    <span><Icono nombre="mail" tamano={16} />Email</span><input
      placeholder="Añadir"
      type="email"
      maxlength="120"
      bind:value={email}
    />
  </label>
  <label class="campo">
    <span><Icono nombre="globe" tamano={16} />Web</span><input
      placeholder="Añadir"
      type="url"
      maxlength="200"
      bind:value={web}
    />
  </label>
  <label class="campo">
    <span><Icono nombre="map-pin" tamano={16} />Dirección</span><input
      placeholder="Añadir"
      maxlength="300"
      bind:value={direccion}
    />
  </label>
  <label class="campo">
    <span><Icono nombre="hash" tamano={16} />NIF</span>
    <input data-solo="nif" maxlength="20" bind:value={nif} placeholder="B12345674" autocomplete="off" />
    <small class="muted">Se comprueba la letra de control (DNI, NIE o empresa).</small>
  </label>
  <label class="campo">
    <span><Icono nombre="file-text" tamano={16} />Notas</span><textarea placeholder="Añadir" bind:value={notas}
    ></textarea><small class="muted">Condiciones, forma de pago…</small>
  </label>
  {#snippet lado()}
    <h2 class="doc-seccion"><Icono nombre="truck" tamano={17} />Qué nos da</h2>
    <div class="hoja-campos">
      <label class="campo">
        <span><Icono nombre="shapes" tamano={16} />Tipo</span>
        <select bind:value={tipo}>
          {#each Object.entries(TIPOS_PROVEEDOR) as [v, n] (v)}<option value={v}>{n}</option>{/each}
        </select>
      </label>
      <label class="campo">
        <span><Icono nombre="timer" tamano={16} />Plazo de entrega (días)</span><input
          placeholder="Añadir"
          type="number"
          min="0"
          max="365"
          bind:value={plazo}
        /><small class="muted">El pactado.</small>
      </label>
      <label class="campo">
        <span><Icono nombre="euro" tamano={16} />Pedido mínimo (€)</span><input
          placeholder="Sin mínimo"
          type="number"
          min="0"
          step="0.01"
          bind:value={pedidoMinimo}
        /><small class="muted">La lista de compra avisa si no se llega.</small>
      </label>
      <div class="campo">
        <span><Icono nombre="circle-play" tamano={16} />Activo</span><Interruptor
          bind:marcado={activo}
          texto={activo ? 'Sí' : 'No'}
          etiqueta="Activo"
        />
      </div>
    </div>
    <h2 class="doc-seccion"><Icono nombre="shield-check" tamano={17} />Homologación</h2>
    <div class="hoja-campos">
      <div class="campo">
        <span><Icono nombre="shield-check" tamano={16} />Homologado</span><Interruptor
          bind:marcado={homologado}
          texto={homologado ? 'Sí' : 'No'}
          etiqueta="Homologado"
        />
      </div>
      {#if homologado}
        <label class="campo">
          <span><Icono nombre="shield-check" tamano={16} />Homologado hasta</span><CampoFecha
            bind:value={homologado_hasta}
          /><small class="muted">Vacío: sin caducidad.</small>
        </label>
        <label class="campo">
          <span><Icono nombre="badge-check" tamano={16} />Para qué trabajos</span><CampoSugerido
            placeholder="Añadir"
            maxlength={300}
            opciones={alcances}
            bind:valor={alcance_homologacion}
          />
        </label>
      {:else}<p class="muted nota">Sin homologar no se le puede comprar ni encargar trabajos.</p>{/if}
    </div>
  {/snippet}
</PaginaFormulario>

<style>
  .nota {
    font-size: 13px;
    margin: 8px 0;
  }
</style>
