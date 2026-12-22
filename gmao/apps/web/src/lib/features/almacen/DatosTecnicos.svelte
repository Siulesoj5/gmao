<script lang="ts">
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import {
    CAMPOS_HUSILLO,
    CAMPOS_RODAMIENTO,
    type CampoTecnico,
    FRECUENCIAS,
    TIPOS_RODAMIENTO,
  } from './datos-tecnicos.ts';

  /**
   * Los datos de catálogo de un rodamiento o un husillo de bolas. En los demás repuestos solo sale, a quien gestiona
   * el almacén, el botón para añadirlos. Con la geometría del rodamiento se ven sus frecuencias de defecto.
   */
  let { id, gestiona }: { id: number; gestiona: boolean } = $props();
  type Datos = Respuesta<'/api/almacen/repuestos/{id}/datos-tecnicos'>;
  let datos = $state.raw<Datos | null>(null);
  const leer = async (r: number) => {
    datos = await api('GET', '/api/almacen/repuestos/{id}/datos-tecnicos', { params: { id: r } }).catch(() => null);
  };
  $effect(() => void leer(id));

  let que = $state<'rodamiento' | 'husillo' | null>(null);
  let tipo = $state<keyof typeof TIPOS_RODAMIENTO>('rigido_bolas');
  let valores = $state<Record<string, number | null>>({});
  /** Las vueltas por minuto del eje, para dar las frecuencias en Hz. */
  let rpm = $state<number | null>(null);
  const form = new EstadoForm();

  function abrir(q: 'rodamiento' | 'husillo') {
    form.error = '';
    tipo = datos?.rodamiento?.tipo ?? 'rigido_bolas';
    const antes: Record<string, unknown> = { ...datos?.[q] };
    valores = Object.fromEntries(
      (q === 'rodamiento' ? CAMPOS_RODAMIENTO : CAMPOS_HUSILLO).map((c) => [
        c.clave,
        typeof antes[c.clave] === 'number' ? (antes[c.clave] as number) : null,
      ]),
    );
    que = q;
  }

  function enviar(q: 'rodamiento' | 'husillo' | null) {
    void form.run(async () => {
      const v = $state.snapshot(valores);
      await api('PUT', '/api/almacen/repuestos/{id}/datos-tecnicos', {
        params: { id },
        body:
          q === 'rodamiento'
            ? {
                rodamiento: {
                  ...v,
                  tipo,
                  diametro_interior: v.diametro_interior ?? 0,
                  diametro_exterior: v.diametro_exterior ?? 0,
                  angulo_contacto: v.angulo_contacto ?? 0,
                },
              }
            : q === 'husillo'
              ? { husillo: { ...v, diametro_nominal: v.diametro_nominal ?? 0, paso: v.paso ?? 0 } }
              : {},
      });
      avisos.ok(q ? 'Datos técnicos guardados' : 'Datos técnicos quitados');
      que = null;
      await leer(id);
    });
  }
</script>

{#snippet ficha(campos: readonly CampoTecnico<string>[], d: Record<string, unknown>)}
  {#each campos as c (c.clave)}
    {@const v = d[c.clave]}
    {#if typeof v === 'number'}
      <div>
        <dt>{c.nombre}</dt>
        <dd>{numero(v)} {c.unidad.startsWith('ISO') ? `(${c.unidad})` : c.unidad}</dd>
      </div>
    {/if}
  {/each}
{/snippet}

{#if datos && (datos.rodamiento || datos.husillo || gestiona)}
  {@const q = datos.rodamiento ? 'rodamiento' : datos.husillo ? 'husillo' : null}
  <h2 class="doc-seccion">
    <Icono nombre="ruler" tamano={17} />Datos técnicos
    {#if gestiona && q && !que}
      <button class="btn sutil peq" type="button" onclick={() => abrir(q)}>Cambiar</button>
    {/if}
  </h2>
  {#if que}
    {@const actual = que}
    <form
      class="formulario"
      onsubmit={(e) => {
        e.preventDefault();
        enviar(actual);
      }}
    >
      {#if que === 'rodamiento'}
        <label class="campo">
          <span>Tipo</span>
          <select bind:value={tipo}>
            {#each Object.entries(TIPOS_RODAMIENTO) as [v, n] (v)}<option value={v}>{n}</option>{/each}
          </select>
        </label>
      {/if}
      {#each que === 'rodamiento' ? CAMPOS_RODAMIENTO : CAMPOS_HUSILLO as c (c.clave)}
        {@const obligatorio = 'obligatorio' in c}
        <label class="campo">
          <span>{c.nombre}{c.unidad ? ` (${c.unidad})` : ''}</span>
          <input
            type="number"
            min="0"
            step={'entero' in c ? 1 : 'any'}
            required={obligatorio}
            placeholder={obligatorio ? 'Obligatorio' : 'Añadir'}
            bind:value={valores[c.clave]}
          />
        </label>
      {/each}
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      <div class="fila">
        <button class="btn primario" disabled={form.ocupado}>Guardar</button>
        <button class="btn sutil" type="button" onclick={() => (que = null)}>Cancelar</button>
        {#if q}
          <button class="btn sutil" type="button" disabled={form.ocupado} onclick={() => enviar(null)}>
            Quitar los datos
          </button>
        {/if}
      </div>
    </form>
  {:else if datos.rodamiento}
    {@const f = datos.rodamiento.frecuencias}
    <dl class="propiedades">
      <div>
        <dt>Tipo</dt>
        <dd>{TIPOS_RODAMIENTO[datos.rodamiento.tipo]}</dd>
      </div>
      {@render ficha(CAMPOS_RODAMIENTO, datos.rodamiento)}
    </dl>
    {#if f}
      <h3>Frecuencias de defecto</h3>
      <label class="fila rpm">
        El eje gira a <input type="number" min="1" step="any" bind:value={rpm} /> rpm
      </label>
      <dl class="propiedades">
        {#each Object.entries(FRECUENCIAS) as [k, n] (k)}
          {@const v = f[k as keyof typeof FRECUENCIAS]}
          <div>
            <dt>{n}</dt>
            <dd>{rpm ? `${numero((v * rpm) / 60, 1)} Hz` : `${numero(v, 3)} por vuelta`}</dd>
          </div>
        {/each}
      </dl>
      <p class="muted nota">
        Con la pista exterior fija y sin deslizamiento; las reales se desvían un 1 o 2 % (Randall y Antoni, 2011).
      </p>
    {/if}
  {:else if datos.husillo}
    <dl class="propiedades">{@render ficha(CAMPOS_HUSILLO, datos.husillo)}</dl>
  {:else}
    <p class="fila">
      <button class="btn sutil" type="button" onclick={() => abrir('rodamiento')}>Es un rodamiento</button>
      <button class="btn sutil" type="button" onclick={() => abrir('husillo')}>Es un husillo de bolas</button>
    </p>
  {/if}
{/if}

<style>
  .doc-seccion .btn {
    margin-left: auto;
  }
  .rpm {
    margin: 0 0 8px;
  }
  .rpm input {
    width: 90px;
  }
  h3 {
    margin: 18px 0 6px;
    font-size: 14.5px;
  }
  .nota {
    font-size: 12.5px;
  }
</style>
