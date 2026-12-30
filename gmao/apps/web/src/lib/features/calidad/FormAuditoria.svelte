<script lang="ts">
  import { type Snippet, untrack } from 'svelte';
  import { api } from '#lib/api/client.ts';
  import SelectorMaestro from '#lib/features/maestros/SelectorMaestro.svelte';
  import type { NombreIcono } from '#lib/features/marco/iconos.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import SelectorProveedor from '#lib/features/proveedores/SelectorProveedor.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import PaginaFormulario from '#lib/ui/PaginaFormulario.svelte';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { type FichaAuditoria, RIESGOS, TIPOS } from './auditorias.ts';

  /** Preparar una auditoría: qué se revisa, con qué se compara, quién y cuándo. */
  let {
    inicial = null,
    alGuardar,
    alCancelar,
  }: { inicial?: FichaAuditoria | null; alGuardar: (id: number) => void; alCancelar: () => void } = $props();
  const x = untrack(() => inicial);
  let titulo = $state(x?.titulo ?? '');
  let tipo = $state(x?.tipo ?? 'interna');
  let objetivo = $state(x?.objetivo ?? '');
  let alcance = $state(x?.alcance ?? '');
  let criterios = $state(x?.criterios ?? '');
  let riesgo = $state(x?.riesgo ?? 'medio');
  let proveedor_id = $state(x?.proveedor_id ?? 0);
  let entidad = $state(x?.entidad ?? '');
  let informe_externo = $state(x?.informe_externo ?? '');
  let fecha = $state(x?.fecha ?? '');
  let hasta = $state(x?.hasta ?? '');
  let agenda = $state(x?.agenda ?? '');
  let auditor_id = $state(x?.auditor_id ?? 0);
  let responsable_id = $state(x?.responsable_id ?? 0);
  let equipo = $state<number[]>(x?.equipo.map((e) => e.id) ?? []);
  let habilitacion = $state(x?.habilitacion ?? '');
  let lista_id = $state(x?.lista_id ?? 0);
  let repite_meses = $state<number | null>(x?.repite_meses ?? null);
  const personas = api('GET', '/api/asignables').catch(() => []);
  const listas = api('GET', '/api/auditorias-calidad/listas');
  const form = new EstadoForm();

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const body = {
        ...{ titulo: titulo.trim(), tipo, objetivo, alcance: alcance.trim(), criterios: criterios.trim(), riesgo },
        ...{ entidad, informe_externo, fecha, hasta: hasta || null, agenda, repite_meses },
        ...{ equipo: equipo.filter((id) => id !== auditor_id), habilitacion: habilitacion || null },
        proveedor_id: proveedor_id || null,
        auditor_id: auditor_id || null,
        responsable_id: responsable_id || null,
        lista_id: lista_id || null,
      };
      if (x) await api('PUT', '/api/auditorias-calidad/{id}', { params: { id: x.id }, body });
      const id = x ? x.id : (await api('POST', '/api/auditorias-calidad', { body })).id;
      avisos.ok(x ? 'Guardada' : 'Auditoría preparada');
      alGuardar(id);
    });
  }
</script>

<PaginaFormulario
  icono="shield-check"
  seccion="Auditorías"
  titulo={x ? x.titulo : 'Nueva auditoría'}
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
      placeholder="Auditoría del almacén"
      aria-label="Título"
      bind:value={titulo}
    />
  {/snippet}
  {@render campo('Qué se revisa', 'search-check', alcanceCampo)}
  {@render campo('Con qué se compara', 'list-checks', criteriosCampo)}
  {@render campo('Para qué se hace', 'message-square', objetivoCampo)}
  {@render campo('Lista de preguntas', 'list-checks', listaCampo)}
  {@render campo('Agenda y reuniones', 'calendar', agendaCampo)}
  {#snippet lado()}
    <div class="hoja-campos">
      {@render campo('Quién la hace', 'blocks', tipoCampo)}
      {#if tipo === 'proveedor'}{@render campo('Proveedor', 'externos', proveedorCampo)}{/if}
      {#if tipo === 'externa'}{@render campo('Entidad que la hace', 'externos', entidadCampo)}{/if}
      {#if tipo !== 'interna'}{@render campo('Referencia de su informe', 'hash', informeCampo)}{/if}
      {@render campo('Empieza', 'calendar', fechaCampo)}
      {@render campo('Acaba', 'calendar', hastaCampo)}
      {@render campo('Se repite cada (meses)', 'calendar', repiteCampo)}
      {@render campo('Riesgo de lo que se revisa', 'circle-alert', riesgoCampo)}
      {@render campo(tipo === 'externa' ? 'Quién la atiende' : 'Quién la dirige', 'user', auditorCampo)}
      {@render campo('Quién lleva lo que se revisa', 'user', responsableCampo)}
      {#if tipo !== 'externa'}
        {@render campo('Formación que hace falta', 'shield-check', formacionCampo)}
        <fieldset>
          <legend>Quién ayuda</legend>
          {#await personas then l}
            {#each l.filter((p) => p.id !== auditor_id) as p (p.id)}
              <label><input type="checkbox" value={p.id} bind:group={equipo} /> {p.nombre}</label>
            {/each}
          {/await}
        </fieldset>
      {/if}
    </div>
  {/snippet}
</PaginaFormulario>

{#snippet campo(texto: string, icono: NombreIcono, dentro: Snippet)}
  <label class="campo"><span><Icono nombre={icono} tamano={16} />{texto}</span>{@render dentro()}</label>
{/snippet}
{#snippet alcanceCampo()}
  <textarea required maxlength="1000" placeholder="El almacén: entradas, recuentos y caducidades" bind:value={alcance}
  ></textarea>
{/snippet}
{#snippet criteriosCampo()}
  <textarea
    required
    maxlength="1000"
    placeholder="ISO 9001, apartado 8.4, y el procedimiento de compras"
    bind:value={criterios}></textarea>
{/snippet}
{#snippet objetivoCampo()}<textarea maxlength="1000" bind:value={objetivo}></textarea>{/snippet}
{#snippet listaCampo()}
  <select bind:value={lista_id}>
    <option value={0}>Ninguna: se apunta sobre la marcha</option>
    {#await listas then l}
      {#each l.filter((z) => !z.retirada || z.id === x?.lista_id) as z (z.id)}
        <option value={z.id}>{z.nombre} ({z.preguntas.length})</option>
      {/each}
    {/await}
  </select>
{/snippet}
{#snippet agendaCampo()}
  <textarea maxlength="2000" placeholder="9:00 reunión inicial · 9:30 almacén · 12:00 reunión final" bind:value={agenda}
  ></textarea>
{/snippet}
{#snippet tipoCampo()}
  <select bind:value={tipo}>
    {#each Object.entries(TIPOS) as [v, n] (v)}<option value={v}>{n}</option>{/each}
  </select>
{/snippet}
{#snippet proveedorCampo()}<SelectorProveedor bind:valor={proveedor_id} />{/snippet}
{#snippet entidadCampo()}<input required maxlength="160" bind:value={entidad} />{/snippet}
{#snippet informeCampo()}<input maxlength="300" bind:value={informe_externo} />{/snippet}
{#snippet fechaCampo()}<CampoFecha required bind:value={fecha} />{/snippet}
{#snippet hastaCampo()}<CampoFecha bind:value={hasta} />{/snippet}
{#snippet repiteCampo()}
  <input type="number" min="1" max="60" placeholder="No se repite" bind:value={repite_meses} />
{/snippet}
{#snippet riesgoCampo()}
  <select bind:value={riesgo}>
    {#each Object.entries(RIESGOS) as [v, n] (v)}<option value={v}>{n}</option>{/each}
  </select>
{/snippet}
{#snippet auditorCampo()}
  <select bind:value={auditor_id}>
    <option value={0}>Sin decidir</option>
    {#await personas then l}{#each l as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}{/await}
  </select>
{/snippet}
{#snippet responsableCampo()}
  <select bind:value={responsable_id}>
    <option value={0}>Sin decidir</option>
    {#await personas then l}{#each l as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}{/await}
  </select>
{/snippet}
{#snippet formacionCampo()}
  <SelectorMaestro lista="habilitaciones" vacio="Ninguna en concreto" bind:valor={habilitacion} />
{/snippet}

<style>
  fieldset {
    border: 0;
    padding: 0;
    margin: 0;
    display: grid;
    gap: 6px;
  }
</style>
