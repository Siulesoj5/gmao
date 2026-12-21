<script lang="ts">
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

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const body = {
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
        homologado,
        homologado_hasta: homologado_hasta || null,
        alcance_homologacion,
        activo,
        notas,
      };
      if (p) {
        await api('PUT', '/api/proveedores/{id}', { params: { id: p.id }, body });
        avisos.ok('Proveedor guardado');
        alGuardar(p.id);
      } else {
        const { id } = await api('POST', '/api/proveedores', { body });
        avisos.ok('Proveedor dado de alta');
        alGuardar(id);
      }
    });
  }
</script>

<form class="formulario" onsubmit={enviar}>
  <h2>{p ? 'Cambiar el proveedor' : 'Nuevo proveedor'}</h2>
  <div class="rejilla">
    <CampoCodigo existentes={otros} propio={p?.codigo ?? ''} bind:valor={codigo} />
    <label class="campo">
      <span>Nombre o razón social</span><input required maxlength="160" bind:value={nombre} />
    </label>
    <label class="campo">
      <span>NIF</span>
      <input maxlength="20" bind:value={nif} placeholder="B12345674" autocomplete="off" />
      <small class="muted">Se comprueba la letra de control (DNI, NIE o empresa).</small>
    </label>
    <label class="campo">
      <span>Tipo</span>
      <select bind:value={tipo}>
        {#each Object.entries(TIPOS_PROVEEDOR) as [v, n] (v)}<option value={v}>{n}</option>{/each}
      </select>
    </label>
    <label class="campo"><span>Persona de contacto</span><input maxlength="120" bind:value={contacto} /></label>
    <label class="campo"><span>Teléfono</span><input type="tel" maxlength="40" bind:value={telefono} /></label>
    <label class="campo"><span>Email</span><input type="email" maxlength="120" bind:value={email} /></label>
    <label class="campo"><span>Web</span><input type="url" maxlength="200" bind:value={web} /></label>
    <label class="campo">
      <span>Plazo de entrega pactado (días)</span><input type="number" min="0" max="365" bind:value={plazo} />
    </label>
  </div>
  {#if homologado}
    <div class="rejilla">
      <label class="campo">
        <span>Homologado hasta (vacío: sin caducidad)</span><CampoFecha bind:value={homologado_hasta} />
      </label>
      <label class="campo">
        <span>Para qué trabajos está homologado</span><CampoSugerido
          maxlength={300}
          opciones={alcances}
          bind:valor={alcance_homologacion}
        />
      </label>
    </div>
  {/if}
  <label class="campo"><span>Dirección</span><input maxlength="300" bind:value={direccion} /></label>
  <label class="campo"><span>Notas (condiciones, forma de pago…)</span><textarea bind:value={notas}></textarea></label>
  <div class="fila">
    <label class="fila"><input type="checkbox" bind:checked={homologado} /> Homologado (se le puede comprar)</label>
    <label class="fila"><input type="checkbox" bind:checked={activo} /> Activo</label>
  </div>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>{p ? 'Guardar' : 'Dar de alta'}</button>
    <button class="btn sutil" type="button" onclick={alCancelar}>Cancelar</button>
  </div>
</form>
