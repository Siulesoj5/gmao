<script lang="ts">
  import { type Snippet, untrack } from 'svelte';
  import { api } from '#lib/api/client.ts';
  import SelectorMaestro from '#lib/features/maestros/SelectorMaestro.svelte';
  import SelectorUbicacion from '#lib/features/maestros/SelectorUbicacion.svelte';
  import type { NombreIcono } from '#lib/features/marco/iconos.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import PaginaFormulario from '#lib/ui/PaginaFormulario.svelte';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import type { Instrumento } from './vista.ts';

  let {
    inicial = null,
    alGuardar,
    alCancelar,
  }: { inicial?: Instrumento | null; alGuardar: (id: number) => void; alCancelar: () => void } = $props();
  const x = untrack(() => inicial);
  const sesion = leerSesion();
  let codigo = $state(x?.codigo ?? '');
  let nombre = $state(x?.nombre ?? '');
  let magnitud = $state(x?.magnitud ?? '');
  let es_patron = $state(Boolean(x?.es_patron));
  let clase = $state(x?.clase ?? '');
  let numero_serie = $state(x?.numero_serie ?? '');
  let rango_min = $state(x?.rango_min ?? null);
  let rango_max = $state(x?.rango_max ?? null);
  let resolucion = $state(x?.resolucion ?? null);
  let error_maximo = $state(x?.error_maximo ?? null);
  let incertidumbre_maxima = $state(x?.incertidumbre_maxima ?? null);
  let regla = $state(x?.regla ?? 'simple');
  let cada_meses = $state<number | null>(x?.cada_meses ?? 12);
  let cada_motivo = $state(x?.cada_motivo ?? '');
  let ubicacion_id = $state(x?.ubicacion_id ?? 0);
  let custodio_id = $state(x?.custodio_id ?? 0);
  let repuesto_id = $state(x?.repuesto_id ?? 0);
  let restriccion = $state(x?.restriccion ?? '');
  const personas = api('GET', '/api/asignables').catch(() => []);
  const articulos = sesion.puede('almacen.ver')
    ? api('GET', '/api/almacen/repuestos', { query: { clase: 'instrumento' } }).catch(() => [])
    : null;
  const form = new EstadoForm();

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const body = {
        ...{ codigo: codigo.trim(), nombre: nombre.trim(), magnitud, es_patron, clase, numero_serie },
        ...{ rango_min, rango_max, resolucion, error_maximo: error_maximo ?? 0, incertidumbre_maxima, regla },
        ...{ cada_meses: cada_meses ?? 0, cada_motivo: cada_motivo.trim(), restriccion },
        ubicacion_id: ubicacion_id || null,
        custodio_id: custodio_id || null,
        repuesto_id: repuesto_id || null,
      };
      if (x) await api('PUT', '/api/instrumentos/{id}', { params: { id: x.id }, body });
      const id = x ? x.id : (await api('POST', '/api/instrumentos', { body })).id;
      avisos.ok(x ? 'Guardado' : 'Aparato añadido');
      alGuardar(id);
    });
  }
</script>

<PaginaFormulario
  icono="gauge"
  seccion="Aparatos de medida"
  titulo={x ? x.codigo : 'Nuevo aparato'}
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
      maxlength="120"
      placeholder="Qué aparato es"
      aria-label="Nombre"
      bind:value={nombre}
    />
  {/snippet}
  {@render campo('Código', 'hash', codigoCampo)}
  {@render campo('Qué mide', 'ruler', magnitudCampo)}
  {@render campo('Mide desde', 'ruler', desde)}
  {@render campo('Mide hasta', 'ruler', hasta)}
  {@render campo('Lo más pequeño que distingue', 'ruler', resolucionCampo)}
  {@render campo('Error máximo permitido', 'circle-alert', errorCampo)}
  {@render campo('Incertidumbre máxima', 'circle-alert', incertidumbreCampo)}
  {@render campo('Cómo se decide si mide bien', 'check', reglaCampo)}
  {@render campo('Se calibra cada (meses)', 'calendar', cadaCampo)}
  {@render campo('Por qué cada ese tiempo', 'message-square', motivoCampo)}
  {#snippet lado()}
    <div class="hoja-campos">
      <SelectorUbicacion bind:valor={ubicacion_id} />
      {@render campo('Quién lo guarda', 'user', custodioCampo)}
      {@render campo('Número de serie', 'hash', serieCampo)}
      {@render campo('Clase', 'list-checks', claseCampo)}
      {#if articulos}{@render campo('Artículo del almacén', 'package', articuloCampo)}{/if}
      {@render campo('Para qué no vale', 'circle-alert', restriccionCampo)}
      <label><input type="checkbox" bind:checked={es_patron} /> Es un patrón: sirve para calibrar otros</label>
    </div>
  {/snippet}
</PaginaFormulario>

{#snippet campo(texto: string, icono: NombreIcono, dentro: Snippet)}
  <label class="campo"><span><Icono nombre={icono} tamano={16} />{texto}</span>{@render dentro()}</label>
{/snippet}
{#snippet codigoCampo()}<input required maxlength="40" placeholder="MIC-01" bind:value={codigo} />{/snippet}
{#snippet magnitudCampo()}
  <SelectorMaestro lista="magnitudes" texto={(m) => `${m.nombre} (${m.detalle})`} required bind:valor={magnitud} />
{/snippet}
{#snippet desde()}<input type="number" step="any" bind:value={rango_min} />{/snippet}
{#snippet hasta()}<input type="number" step="any" bind:value={rango_max} />{/snippet}
{#snippet resolucionCampo()}<input type="number" step="any" min="0" bind:value={resolucion} />{/snippet}
{#snippet errorCampo()}
  <input type="number" step="any" min="0" required placeholder="Obligatorio" bind:value={error_maximo} />
{/snippet}
{#snippet incertidumbreCampo()}<input type="number" step="any" min="0" bind:value={incertidumbre_maxima} />{/snippet}
{#snippet reglaCampo()}
  <select bind:value={regla}>
    <option value="simple">Basta con que el error no pase del máximo</option>
    <option value="guarda">El error más la incertidumbre no pasan del máximo</option>
  </select>
{/snippet}
{#snippet cadaCampo()}<input type="number" min="1" max="120" required bind:value={cada_meses} />{/snippet}
{#snippet motivoCampo()}
  <input required maxlength="300" placeholder="Lo dice el fabricante, se usa a diario" bind:value={cada_motivo} />
{/snippet}
{#snippet custodioCampo()}
  <select bind:value={custodio_id}>
    <option value={0}>Nadie en concreto</option>
    {#await personas then l}{#each l as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}{/await}
  </select>
{/snippet}
{#snippet serieCampo()}<input maxlength="80" bind:value={numero_serie} />{/snippet}
{#snippet claseCampo()}<input maxlength="60" bind:value={clase} />{/snippet}
{#snippet articuloCampo()}
  <select bind:value={repuesto_id}>
    <option value={0}>Ninguno</option>
    {#await articulos then l}
      {#each l ?? [] as r (r.id)}<option value={r.id}>{r.codigo} · {r.descripcion}</option>{/each}
    {/await}
  </select>
{/snippet}
{#snippet restriccionCampo()}
  <input maxlength="300" placeholder="Nada, vale para todo" bind:value={restriccion} />
{/snippet}
