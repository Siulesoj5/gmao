<script lang="ts">
  import { type Snippet, untrack } from 'svelte';
  import { api } from '#lib/api/client.ts';
  import type { NombreIcono } from '#lib/features/marco/iconos.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import PaginaFormulario from '#lib/ui/PaginaFormulario.svelte';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { type FichaProyecto, METODOS, NIVELES } from './proyectos.ts';

  /** Un proyecto de mejora: el problema, el número que lo mide y quién lo lleva. */
  let {
    inicial = null,
    de = {},
    alGuardar,
    alCancelar,
  }: {
    inicial?: FichaProyecto | null;
    /** De dónde sale, si se empieza desde una sugerencia. */
    de?: { sugerencia_id?: number; problema?: string };
    alGuardar: (id: number) => void;
    alCancelar: () => void;
  } = $props();
  const x = untrack(() => inicial);
  const origen = untrack(() => de);
  let titulo = $state(x?.titulo ?? '');
  let problema = $state(x?.problema ?? origen.problema ?? '');
  let metodo = $state(x?.metodo ?? 'pdca');
  let medida = $state(x?.medida ?? '');
  let unidad = $state(x?.unidad ?? '');
  let partida = $state<number | null>(x?.partida ?? null);
  let partida_fuente = $state(x?.partida_fuente ?? '');
  let objetivo = $state<number | null>(x?.objetivo ?? null);
  let fecha_limite = $state(x?.fecha_limite ?? '');
  let responsable_id = $state(x?.responsable_id ?? 0);
  let analisis_id = $state(x?.analisis_id ?? 0);
  let impacto = $state(x?.impacto ?? 3);
  let esfuerzo = $state(x?.esfuerzo ?? 3);
  let riesgo = $state(x?.riesgo ?? 3);
  const fijado = x?.fijado ?? false;
  const personas = api('GET', '/api/asignables').catch(() => []);
  const analisis = api('GET', '/api/analisis').catch(() => []);
  const form = new EstadoForm();

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const body = {
        ...{ titulo: titulo.trim(), problema: problema.trim(), metodo, medida: medida.trim(), unidad: unidad.trim() },
        ...{ partida, partida_fuente, objetivo, fecha_limite: fecha_limite || null, impacto, esfuerzo, riesgo },
        ...{ responsable_id: responsable_id || null, analisis_id: analisis_id || null },
        sugerencia_id: x?.sugerencia_id ?? origen.sugerencia_id ?? null,
      };
      if (x) await api('PUT', '/api/proyectos/{id}', { params: { id: x.id }, body });
      const id = x ? x.id : (await api('POST', '/api/proyectos', { body })).id;
      avisos.ok(x ? 'Guardado' : 'Proyecto empezado');
      alGuardar(id);
    });
  }
</script>

<PaginaFormulario
  icono="target"
  seccion="Proyectos de mejora"
  titulo={x ? x.titulo : 'Nuevo proyecto'}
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
      placeholder="Menos paradas en la línea 2"
      aria-label="Título"
      bind:value={titulo}
    />
  {/snippet}
  {@render campo('Qué problema hay', 'circle-alert', problemaCampo)}
  {@render campo('Qué se mide para saber si mejora', 'gauge', medidaCampo)}
  {#if fijado}
    <p class="muted">Lo que se mide y el objetivo ya están fijados. Para cambiarlos, vuelve atrás de fase.</p>
  {/if}
  <div class="numeros">
    <label>Unidad <input maxlength="30" placeholder="horas" disabled={fijado} bind:value={unidad} /></label>
    <label>Cuánto da ahora <input type="number" step="any" disabled={fijado} bind:value={partida} /></label>
    <label>A cuánto se quiere llegar <input type="number" step="any" disabled={fijado} bind:value={objetivo} /></label>
  </div>
  {@render campo('De dónde sale lo que da ahora', 'search-check', fuenteCampo)}
  {#snippet lado()}
    <div class="hoja-campos">
      {@render campo('Quién lo lleva', 'user', responsableCampo)}
      {@render campo('Para cuándo', 'calendar', fechaCampo)}
      {#if !x}{@render campo('Fases', 'list-ordered', metodoCampo)}{/if}
      {@render campo('Análisis de la causa', 'git-fork', analisisCampo)}
      {@render campo('Cuánto se gana', 'target', impactoCampo)}
      {@render campo('Cuánto cuesta', 'wrench', esfuerzoCampo)}
      {@render campo('Cuánto puede salir mal', 'circle-alert', riesgoCampo)}
      <p class="muted">
        Con estas tres cosas se ordena la lista: primero lo que más gana, cuesta menos y arriesga menos.
      </p>
    </div>
  {/snippet}
</PaginaFormulario>

{#snippet campo(texto: string, icono: NombreIcono, dentro: Snippet)}
  <label class="campo"><span><Icono nombre={icono} tamano={16} />{texto}</span>{@render dentro()}</label>
{/snippet}
{#snippet problemaCampo()}<textarea required maxlength="2000" bind:value={problema}></textarea>{/snippet}
{#snippet medidaCampo()}
  <input required maxlength="200" placeholder="Horas paradas al mes" disabled={fijado} bind:value={medida} />
{/snippet}
{#snippet fuenteCampo()}
  <input maxlength="300" placeholder="Indicadores, media de los últimos tres meses" bind:value={partida_fuente} />
{/snippet}
{#snippet responsableCampo()}
  <select bind:value={responsable_id}>
    <option value={0}>Sin decidir</option>
    {#await personas then l}{#each l as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}{/await}
  </select>
{/snippet}
{#snippet fechaCampo()}<CampoFecha bind:value={fecha_limite} />{/snippet}
{#snippet metodoCampo()}
  <select bind:value={metodo}>
    {#each Object.entries(METODOS) as [v, m] (v)}<option value={v}>{m.nombre}</option>{/each}
  </select>
{/snippet}
{#snippet analisisCampo()}
  <select bind:value={analisis_id}>
    <option value={0}>Ninguno</option>
    {#await analisis then l}{#each l as n (n.id)}<option value={n.id}>{n.titulo}</option>{/each}{/await}
  </select>
{/snippet}
{#snippet impactoCampo()}
  <select bind:value={impacto}>
    {#each NIVELES as n, i (n)}<option value={i + 1}>{n}</option>{/each}
  </select>
{/snippet}
{#snippet esfuerzoCampo()}
  <select bind:value={esfuerzo}>
    {#each NIVELES as n, i (n)}<option value={i + 1}>{n}</option>{/each}
  </select>
{/snippet}
{#snippet riesgoCampo()}
  <select bind:value={riesgo}>
    {#each NIVELES as n, i (n)}<option value={i + 1}>{n}</option>{/each}
  </select>
{/snippet}

<style>
  .numeros {
    display: flex;
    flex-wrap: wrap;
    gap: 14px;
  }
  .numeros label {
    display: grid;
    gap: 4px;
  }
</style>
