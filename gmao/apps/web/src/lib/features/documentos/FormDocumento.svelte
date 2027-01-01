<script lang="ts">
  import { untrack } from 'svelte';
  import { api } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CampoCodigo from '#lib/ui/CampoCodigo.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import Interruptor from '#lib/ui/Interruptor.svelte';
  import PaginaFormulario from '#lib/ui/PaginaFormulario.svelte';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { type Documento, IDIOMAS, PROCEDENCIAS, TIPOS } from './etiquetas.ts';

  /** Alta o cambio de la ficha de un documento. El archivo se pone después, en su revisión. */
  let {
    documento = null,
    activoId = null,
    alGuardar,
    alCancelar,
  }: {
    documento?: Documento | null;
    /** La máquina desde la que se da de alta. */
    activoId?: number | null;
    alGuardar: (id: number) => void;
    alCancelar: () => void;
  } = $props();

  const d = untrack(() => documento);
  let codigo = $state(d?.codigo ?? '');
  let titulo = $state(d?.titulo ?? '');
  let tipo = $state<Documento['tipo']>(d?.tipo ?? 'manual');
  let procedencia = $state<Documento['procedencia']>(d?.procedencia ?? 'fabricante');
  let idioma = $state<Documento['idioma']>(d?.idioma ?? 'es');
  let fabricante = $state(d?.fabricante ?? '');
  let referencia = $state(d?.referencia ?? '');
  let palabras = $state(d?.palabras ?? '');
  let general = $state(d?.general ?? false);
  let critico = $state(d?.critico ?? false);
  let responsable = $state(d?.responsable_id ?? 0);
  let activos = $state<number[]>(d?.activos.map((a) => a.id) ?? untrack(() => (activoId ? [activoId] : [])));
  let clases = $state<number[]>(d?.clases.map((c) => c.id) ?? []);
  let excluidas = $state<number[]>(d?.excluidas.map((a) => a.id) ?? []);
  let modelos = $state(
    d?.modelos.map(({ modelo_id, serie_desde, serie_hasta }) => ({ modelo_id, serie_desde, serie_hasta })) ?? [],
  );
  const form = new EstadoForm();

  let otros = $state.raw<{ codigo: string; nombre: string }[]>([]);
  void api('GET', '/api/documentos').then(
    (l) => (otros = l.map((x) => ({ codigo: x.codigo, nombre: x.titulo }))),
    () => undefined,
  );
  let maquinas = $state.raw<{ id: number; nombre: string }[]>([]);
  void api('GET', '/api/activos').then(
    (l) => (maquinas = l.map((a) => ({ id: a.id, nombre: `${a.codigo} · ${a.nombre}` }))),
    () => undefined,
  );
  let todasClases = $state.raw<{ id: number; nombre: string }[]>([]);
  void api('GET', '/api/taxonomia').then(
    (t) => (todasClases = t.clases),
    () => undefined,
  );
  let todosModelos = $state.raw<{ id: number; nombre: string }[]>([]);
  void api('GET', '/api/modelos').then(
    (l) => (todosModelos = l.map((m) => ({ id: m.id, nombre: `${m.fabricante} ${m.nombre}` }))),
    () => undefined,
  );
  let personas = $state.raw<{ id: number; nombre: string }[]>([]);
  void api('GET', '/api/asignables').then(
    (l) => (personas = l),
    () => undefined,
  );

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const body = {
        ...{
          codigo: codigo.trim(),
          titulo: titulo.trim(),
          tipo,
          procedencia,
          idioma,
          fabricante,
          referencia,
          palabras,
        },
        ...{ general, critico, responsable_id: responsable || null, activos, clases, modelos, excluidas },
      };
      if (d) {
        await api('PUT', '/api/documentos/{id}', { params: { id: d.id }, body: { ...body, version: d.version } });
        avisos.ok('Documento guardado');
        alGuardar(d.id);
      } else {
        const { id } = await api('POST', '/api/documentos', { body });
        avisos.ok('Creado. Ahora añade el archivo y envíalo a aprobar');
        alGuardar(id);
      }
    });
  }
</script>

{#snippet elegidos(
  que: string,
  titulo: string,
  lista: number[],
  opciones: readonly { id: number; nombre: string }[],
  poner: (l: number[]) => void,
)}
  <div class="campo">
    <span>
      <Icono nombre={que === 'clase' ? 'shapes' : 'activos'} tamano={16} />{titulo}
    </span>
    <div class="elegidos">
      {#each lista as id (id)}
        <button
          class="etiqueta"
          type="button"
          aria-label="Quitar {opciones.find((o) => o.id === id)?.nombre ?? id}"
          onclick={() => poner(lista.filter((x) => x !== id))}
        >
          {opciones.find((o) => o.id === id)?.nombre ?? '…'}
          <Icono nombre="x" tamano={13} />
        </button>
      {/each}
      <select
        aria-label="{titulo}, añadir {que}"
        value=""
        onchange={(e) => {
          const id = Number(e.currentTarget.value);
          e.currentTarget.value = '';
          if (id) poner([...lista, id]);
        }}
      >
        <option value="">Añadir {que}</option>
        {#each opciones.filter((o) => !lista.includes(o.id)) as o (o.id)}<option value={o.id}>{o.nombre}</option>{/each}
      </select>
    </div>
  </div>
{/snippet}

<PaginaFormulario
  icono="file-text"
  seccion={d ? undefined : 'Documentos'}
  titulo={d ? 'Cambiar la ficha' : 'Nuevo documento'}
  accion={d ? 'Guardar' : 'Crear'}
  ocupado={form.ocupado}
  error={form.error}
  onsubmit={enviar}
  {alCancelar}
>
  {#snippet cabeza()}
    <input class="nombre-ficha" required maxlength="200" placeholder="Título" aria-label="Título" bind:value={titulo} />
    <CampoCodigo existentes={otros} propio={d?.codigo ?? ''} bind:valor={codigo} />
  {/snippet}
  <h2 class="doc-seccion"><Icono nombre="activos" tamano={17} />Para qué vale</h2>
  <div class="campo">
    <span><Icono nombre="globe" tamano={16} />Para todo</span><Interruptor
      bind:marcado={general}
      texto={general ? 'Sí, para toda la organización' : 'No, solo para lo de abajo'}
      etiqueta="Para todo"
    />
  </div>
  {#if !general}
    {@render elegidos('máquina', 'Máquinas', activos, maquinas, (l) => (activos = l))}
    {@render elegidos('clase', 'Clases', clases, todasClases, (l) => (clases = l))}
    <div class="campo">
      <span><Icono nombre="copy" tamano={16} />Modelos</span>
      <div class="modelos">
        {#each modelos as m (m)}
          <div class="modelo">
            <select aria-label="Modelo" required bind:value={m.modelo_id}>
              <option value={0} disabled>Elige uno</option>
              {#each todosModelos as o (o.id)}<option value={o.id}>{o.nombre}</option>{/each}
            </select>
            <input aria-label="Desde el número de serie" placeholder="Desde la serie" bind:value={m.serie_desde} />
            <input aria-label="Hasta el número de serie" placeholder="Hasta la serie" bind:value={m.serie_hasta} />
            <button
              class="btn sutil"
              type="button"
              aria-label="Quitar el modelo"
              onclick={() => (modelos = modelos.filter((x) => x !== m))}
            >
              <Icono nombre="x" tamano={14} />
            </button>
          </div>
        {/each}
        <button
          class="btn"
          type="button"
          onclick={() => modelos.push({ modelo_id: 0, serie_desde: '', serie_hasta: '' })}
        >
          Añadir modelo
        </button>
        {#if modelos.length}<small class="muted">Sin números de serie vale para todas las de ese modelo.</small>{/if}
      </div>
    </div>
  {/if}
  {@render elegidos(
    'máquina',
    'No vale para',
    excluidas,
    maquinas.filter((m) => !activos.includes(m.id)),
    (l) => (excluidas = l),
  )}
  <h2 class="doc-seccion"><Icono nombre="file-text" tamano={17} />De dónde sale</h2>
  <label class="campo">
    <span><Icono nombre="externos" tamano={16} />Procedencia</span>
    <select bind:value={procedencia}>
      {#each Object.entries(PROCEDENCIAS) as [v, n] (v)}<option value={v}>{n}</option>{/each}
    </select>
  </label>
  <label class="campo">
    <span><Icono nombre="user" tamano={16} />Fabricante o editor</span><input
      placeholder="Añadir"
      maxlength="100"
      bind:value={fabricante}
    />
  </label>
  <label class="campo">
    <span><Icono nombre="hash" tamano={16} />Su referencia</span><input
      placeholder="Añadir"
      maxlength="100"
      bind:value={referencia}
    /><small class="muted">La que pone el fabricante en la portada.</small>
  </label>
  <label class="campo">
    <span><Icono nombre="search" tamano={16} />Palabras para buscarlo</span><input
      placeholder="Añadir"
      maxlength="300"
      bind:value={palabras}
    />
  </label>
  {#snippet lado()}
    <h2 class="doc-seccion"><Icono nombre="shapes" tamano={17} />Clasificación</h2>
    <div class="hoja-campos">
      <label class="campo">
        <span><Icono nombre="shapes" tamano={16} />Tipo</span>
        <select bind:value={tipo}>
          {#each Object.entries(TIPOS) as [v, n] (v)}<option value={v}>{n}</option>{/each}
        </select>
      </label>
      <label class="campo">
        <span><Icono nombre="globe" tamano={16} />Idioma</span>
        <select bind:value={idioma}>
          {#each Object.entries(IDIOMAS) as [v, n] (v)}<option value={v}>{n}</option>{/each}
        </select>
      </label>
      <label class="campo">
        <span><Icono nombre="user" tamano={16} />Responsable</span>
        <select bind:value={responsable}>
          <option value={0}>Nadie en concreto</option>
          {#each personas as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
          {#if d?.responsable_id && !personas.some((p) => p.id === d.responsable_id)}
            <option value={d.responsable_id}>{d.responsable}</option>
          {/if}
        </select>
        <small class="muted">Se le avisa cuando toca revisarlo.</small>
      </label>
      <div class="campo">
        <span><Icono nombre="shield-check" tamano={16} />De seguridad</span><Interruptor
          bind:marcado={critico}
          texto={critico ? 'Sí' : 'No'}
          etiqueta="De seguridad"
        /><small class="muted">Entonces no lo puede aprobar quien lo prepara.</small>
      </div>
    </div>
  {/snippet}
</PaginaFormulario>

<style>
  .modelos {
    display: grid;
    gap: 8px;
    min-width: 0;
    justify-items: start;
  }
  .modelo {
    display: grid;
    grid-template-columns: 1fr 1fr auto;
    gap: 6px;
    width: 100%;
  }
  .modelo select {
    grid-column: 1 / 3;
  }
  .modelo button {
    grid-area: 1 / 3;
  }
  .modelo select,
  .modelo input {
    min-width: 0;
    width: 100%;
  }
  .elegidos {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }
  .etiqueta {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    border: 0;
    font: inherit;
    cursor: pointer;
  }
</style>
