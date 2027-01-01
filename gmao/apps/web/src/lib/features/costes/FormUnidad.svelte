<script lang="ts">
  import { untrack } from 'svelte';
  import { api, type Esquema, type Respuesta } from '#lib/api/client.ts';
  import SelectorRepuesto from '#lib/features/almacen/SelectorRepuesto.svelte';
  import SelectorMaestro from '#lib/features/maestros/SelectorMaestro.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import CampoCodigo from '#lib/ui/CampoCodigo.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import PaginaFormulario from '#lib/ui/PaginaFormulario.svelte';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { CLASES, type Recurso, type Unidad } from './unidades.ts';

  /** Una unidad de obra nueva, o lo que lleva su versión siguiente. */
  let {
    unidad = null,
    alGuardar,
    alCancelar,
  }: { unidad?: Unidad | null; alGuardar: (id: number) => void; alCancelar: () => void } = $props();
  const u = untrack(() => unidad);
  const sesion = leerSesion();
  const v = u?.versiones[0];
  const hayVigente = u?.versiones.some((x) => x.estado === 'vigente') ?? false;

  type Linea = {
    clase: Recurso['clase'];
    concepto: string;
    especialidad: string;
    repuesto_id: number;
    componente_id: number;
    cantidad: number | null;
    unidad: string;
    merma: number | null;
    precio: number | null;
  };
  const nueva = (clase: Linea['clase']): Linea => ({
    ...{ clase, concepto: '', especialidad: '', repuesto_id: 0, componente_id: 0, cantidad: null },
    ...{ unidad: clase === 'mano_obra' ? 'h' : 'ud', merma: null, precio: null },
  });
  let codigo = $state('');
  let nombre = $state(u?.nombre ?? '');
  let medida = $state(u?.unidad ?? '');
  let alcance = $state(u?.alcance ?? '');
  let gama_id = $state(u?.gama_id ?? 0);
  let lineas = $state<Linea[]>(
    v?.recursos.map((r) => ({
      ...r,
      ...{ repuesto_id: r.repuesto_id ?? 0, componente_id: r.componente_id ?? 0, merma: r.merma || null },
    })) ?? [nueva('mano_obra')],
  );
  let aMano = $state(v ? v.precio_manual !== null : false);
  let precio_manual = $state<number | null>(v?.precio_manual ?? null);
  let motivo_precio = $state(v?.motivo_precio ?? '');
  let motivo = $state(v?.estado === 'borrador' ? v.motivo : '');
  let mas = $state('');
  let repuestos = $state.raw<Esquema<'Repuesto'>[]>([]);
  let gamas = $state.raw<Respuesta<'/api/gamas'>>([]);
  let otras = $state.raw<Respuesta<'/api/costes/unidades'>>([]);
  const form = new EstadoForm();
  if (sesion.puede('almacen.ver'))
    void api('GET', '/api/almacen/repuestos')
      .then((l) => (repuestos = l))
      .catch(() => {});
  if (sesion.puede('preventivo.ver'))
    void api('GET', '/api/gamas')
      .then((l) => (gamas = l.filter((g) => g.activo || g.id === u?.gama_id)))
      .catch(() => {});
  void api('GET', '/api/costes/unidades')
    .then((l) => (otras = l))
    .catch(() => {});

  /** Con un repuesto elegido, se mide como en el almacén hasta que se diga otra cosa. */
  function elegido(l: Linea) {
    l.unidad = repuestos.find((r) => r.id === l.repuesto_id)?.unidad ?? l.unidad;
  }
  function enviar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const version = {
        recursos: lineas.map((l) => ({
          ...{ clase: l.clase, concepto: l.concepto.trim(), especialidad: l.especialidad, unidad: l.unidad },
          ...{ repuesto_id: l.repuesto_id || null, componente_id: l.componente_id || null, merma: l.merma ?? 0 },
          ...{ cantidad: l.cantidad ?? 0, precio: l.precio },
        })),
        precio_manual: aMano ? precio_manual : null,
        motivo_precio: aMano ? motivo_precio.trim() : '',
        motivo: motivo.trim(),
      };
      const datos = { nombre: nombre.trim(), alcance, gama_id: gama_id || null };
      if (u) {
        const params = { id: u.id };
        await api('PUT', '/api/costes/unidades/{id}/borrador', { params, body: version });
        await api('PUT', '/api/costes/unidades/{id}', { params, body: { ...datos, activo: u.activo } });
        avisos.ok('Guardado. Falta aprobarlo');
        return alGuardar(u.id);
      }
      const body = { ...version, ...datos, codigo: codigo.trim(), unidad: medida };
      const { id } = await api('POST', '/api/costes/unidades', { body });
      avisos.ok('Creada. Falta aprobarla');
      alGuardar(id);
    });
  }
</script>

{#snippet medidas(l: Linea)}
  <SelectorMaestro
    lista="unidades"
    guarda="detalle"
    etiqueta="Unidad"
    vacio="Unidad…"
    texto={(x) => `${x.detalle} · ${x.nombre}`}
    bind:valor={l.unidad}
  />
{/snippet}

<PaginaFormulario
  icono="costes"
  seccion={u ? undefined : 'Unidades de obra'}
  titulo={u ? `Cambiar ${u.codigo}` : 'Nueva unidad de obra'}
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
      placeholder="Qué trabajo es"
      aria-label="Qué trabajo es"
      bind:value={nombre}
    />
    {#if !u}<CampoCodigo existentes={otras} bind:valor={codigo} />{/if}
  {/snippet}
  <h2 class="doc-seccion"><Icono nombre="list-checks" tamano={17} />Lo que lleva cada {medida || 'unidad'}</h2>
  {#each lineas as l, i (l)}
    <fieldset>
      <legend>{CLASES[l.clase]}</legend>
      <div class="fila">
        {#if l.clase === 'mano_obra'}
          <SelectorMaestro
            lista="especialidades"
            etiqueta="Especialidad"
            vacio="Cualquiera"
            bind:valor={l.especialidad}
          />
        {:else if l.clase === 'unidad'}
          <select aria-label="Unidad de obra" required bind:value={l.componente_id}>
            <option value={0} disabled>Elige…</option>
            {#each otras.filter((x) => x.id !== u?.id && (x.activo || x.id === l.componente_id)) as x (x.id)}
              <option value={x.id}>{x.codigo} · {x.nombre}</option>
            {/each}
          </select>
        {:else}
          {#if l.clase === 'material' && repuestos.length}
            <span class="largo" onchange={() => elegido(l)}>
              <SelectorRepuesto bind:valor={l.repuesto_id} bind:lista={repuestos} vacio="No está en el almacén" />
            </span>
          {/if}
          {#if !l.repuesto_id}
            <input
              class="largo"
              required
              maxlength="200"
              placeholder="Qué es"
              aria-label="Qué es"
              bind:value={l.concepto}
            />
          {/if}
        {/if}
      </div>
      <div class="fila">
        <label>
          {l.clase === 'mano_obra' ? 'Horas' : 'Cantidad'}
          <input class="corto" type="number" required min="0" step="any" bind:value={l.cantidad} />
        </label>
        {#if l.clase !== 'mano_obra' && l.clase !== 'unidad'}
          <label>Unidad{@render medidas(l)}</label>
          {#if l.clase === 'material'}
            <label>
              Se pierde (%)
              <input class="corto" type="number" min="0" max="1000" step="any" placeholder="0" bind:value={l.merma} />
            </label>
          {/if}
          {#if !l.repuesto_id}
            <label>
              Precio (€)
              <input class="corto" type="number" min="0" step="any" placeholder="No se sabe" bind:value={l.precio} />
            </label>
          {/if}
        {/if}
        <button class="btn sutil" type="button" onclick={() => lineas.splice(i, 1)}>Quitar</button>
      </div>
    </fieldset>
  {/each}
  <select
    class="mas"
    aria-label="Añadir algo que lleva"
    bind:value={mas}
    onchange={() => {
      if (mas) lineas.push(nueva(mas as Linea['clase']));
      mas = '';
    }}
  >
    <option value="">Añadir…</option>
    {#each Object.entries(CLASES) as [k, n] (k)}<option value={k}>{n}</option>{/each}
  </select>
  {#snippet lado()}
    <h2 class="doc-seccion"><Icono nombre="sliders-horizontal" tamano={17} />Datos</h2>
    <div class="hoja-campos">
      <div class="campo">
        <span><Icono nombre="gauge" tamano={16} />Se mide en</span>
        {#if u}<span>{u.unidad}</span>{:else}
          <SelectorMaestro
            lista="unidades"
            guarda="detalle"
            etiqueta="Se mide en"
            vacio="Elige…"
            texto={(x) => `${x.detalle} · ${x.nombre}`}
            bind:valor={medida}
          />
        {/if}
      </div>
      {#if gamas.length}
        <label class="campo">
          <span><Icono nombre="list-checks" tamano={16} />Cómo se hace</span>
          <select bind:value={gama_id}>
            <option value={0}>Sin gama</option>
            {#each gamas as g (g.id)}<option value={g.id}>{g.codigo} · {g.nombre}</option>{/each}
          </select>
        </label>
      {/if}
      <label class="campo">
        <span><Icono nombre="wallet" tamano={16} />Precio</span>
        <select bind:value={aMano}>
          <option value={false}>La suma de lo que lleva</option>
          <option value={true}>Lo pongo yo</option>
        </select>
      </label>
      {#if aMano}
        <label class="campo">
          <span><Icono nombre="wallet" tamano={16} />Cuánto (€)</span>
          <input type="number" required min="0" step="any" bind:value={precio_manual} />
        </label>
        <label class="campo">
          <span><Icono nombre="pencil" tamano={16} />Por qué ese precio</span>
          <input required maxlength="300" bind:value={motivo_precio} />
        </label>
      {/if}
      {#if hayVigente}
        <label class="campo">
          <span><Icono nombre="pencil" tamano={16} />Por qué se cambia</span>
          <input required maxlength="300" bind:value={motivo} />
        </label>
      {/if}
    </div>
    <h2 class="doc-seccion"><Icono nombre="file-text" tamano={17} />Qué entra y qué no</h2>
    <textarea aria-label="Qué entra y qué no" rows="4" maxlength="2000" placeholder="Añadir" bind:value={alcance}
    ></textarea>
  {/snippet}
</PaginaFormulario>

<style>
  fieldset {
    display: grid;
    gap: 8px;
    min-width: 0;
    margin: 0 0 12px;
    padding: 8px 12px 12px;
    border: 1px solid var(--border);
    border-radius: 8px;
  }
  legend {
    padding: 0 4px;
    font-weight: 600;
  }
  .fila {
    flex-wrap: wrap;
    align-items: flex-end;
  }
  .fila label {
    display: grid;
    gap: 4px;
  }
  .largo {
    flex: 1 1 240px;
    min-width: 0;
  }
  .corto {
    width: 120px;
  }
  .mas {
    width: auto;
    justify-self: start;
  }
</style>
