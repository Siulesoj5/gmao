<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Si lo que dice el programa que hay en el almacén cuadra con sus movimientos, sus lotes y sus órdenes. */
  const sesion = leerSesion();
  const gestiona = sesion.puede('almacen.gestionar');
  let version = $state(0);
  const datos = $derived.by(() => {
    void version;
    return api('GET', '/api/almacen/cuentas');
  });
  type Datos = Respuesta<'/api/almacen/cuentas'>;
  type Descuadre = Datos['descuadres'][number];
  type Pieza = Pick<Descuadre, 'repuesto_id' | 'codigo' | 'descripcion' | 'unidad'>;

  let abierto = $state.raw<Descuadre | null>(null);
  let contado = $state<number | null>(null);
  let motivo = $state('');
  const form = new EstadoForm();
  const clave = (x: { repuesto_id: number; almacen_id: number }) => `${x.repuesto_id}-${x.almacen_id}`;
  function abrir(x: Descuadre) {
    abierto = x;
    contado = null;
    motivo = '';
    form.error = '';
  }
  function guardar(ev: SubmitEvent) {
    ev.preventDefault();
    const x = abierto!;
    void form.run(async () => {
      const { repuesto_id, almacen_id, hay, libro } = x;
      await api('POST', '/api/almacen/cuentas', {
        body: { repuesto_id, almacen_id, hay, libro, contado: contado ?? 0, motivo },
      });
      avisos.ok(`${x.codigo} ya cuadra`);
      abierto = null;
      version++;
    });
  }
  const n = (v: number) => numero(v, Number.isInteger(v) ? 0 : 2);
  const todoBien = (d: Datos) =>
    !(d.descuadres.length + d.lotes.length + d.reservas.length + d.devueltas.length + d.sin_precio.length);
</script>

{#snippet pieza(x: Pieza)}
  <a href={resolve('/almacen/[id]', { id: String(x.repuesto_id) })}>{x.codigo}</a>
  <span class="muted">{x.descripcion}</span>
{/snippet}

<h1>Cuentas del almacén</h1>
<Cargando promesa={datos}>
  {#snippet children(d)}
    {#if todoBien(d)}
      <p>
        <span class="chapa bien">Todo cuadra</span>
        {d.revisados === 1
          ? 'Se ha mirado 1 repuesto.'
          : `Se han mirado ${numero(d.revisados, 0)} repuestos, cada uno en su almacén.`}
      </p>
    {/if}
    {#if d.descuadres.length}
      <h2>No cuadran con lo que ha entrado y salido</h2>
      <p class="muted nota">El programa dice una cantidad y sus movimientos suman otra. Cuenta lo que hay de verdad.</p>
      {#each d.descuadres as x (clave(x))}
        <article>
          <p>{@render pieza(x)} · {x.almacen}</p>
          <p>
            El programa dice <b>{n(x.hay)}</b> y los movimientos suman <b>{n(x.libro)}</b>
            {x.unidad}.
          </p>
          {#if abierto && clave(abierto) === clave(x)}
            <form onsubmit={guardar}>
              <label>
                Cuántos hay de verdad
                <input type="number" min="0" max="1000000" step="any" required bind:value={contado} />
              </label>
              <label>Qué ha pasado <input required maxlength="300" bind:value={motivo} /></label>
              {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
              <div class="fila">
                <button class="btn primario" disabled={form.ocupado}>Arreglar</button>
                <button class="btn" type="button" onclick={() => (abierto = null)}>Cancelar</button>
              </div>
            </form>
          {:else if gestiona}
            <button class="btn" type="button" onclick={() => abrir(x)}>Lo he contado</button>
          {/if}
        </article>
      {/each}
    {/if}
    {#if d.lotes.length}
      <h2>Los lotes no cuadran</h2>
      <p class="muted nota">Se arregla en la ficha de cada repuesto, ajustando el lote que esté mal.</p>
      <ul>
        {#each d.lotes as x (clave(x))}
          <li>
            {@render pieza(x)} · {x.almacen}:
            {x.bajo_cero !== null
              ? `del lote ${x.bajo_cero} ha salido más de lo que entró`
              : `por lotes hay ${n(x.en_lotes)} y en total ${n(x.hay)}`}
          </li>
        {/each}
      </ul>
    {/if}
    {#if d.reservas.length}
      <h2>Hay más reservado que lo que queda</h2>
      <p class="muted nota">A alguna orden le va a faltar material.</p>
      <ul>
        {#each d.reservas as x (x.repuesto_id)}
          <li>{@render pieza(x)}: {n(x.reservado)} para órdenes abiertas y quedan {n(x.hay)}</li>
        {/each}
      </ul>
    {/if}
    {#if d.devueltas.length}
      <h2>Ha vuelto más de lo que salió</h2>
      <p class="muted nota">La orden sale más barata de lo que ha costado.</p>
      <ul>
        {#each d.devueltas as x (`${x.orden_id}-${x.repuesto_id}`)}
          <li>
            {@render pieza(x)}: {n(x.de_mas)} de más en
            <a href={resolve('/ordenes/[id]', { id: String(x.orden_id) })}>{x.titulo}</a>
          </li>
        {/each}
      </ul>
    {/if}
    {#if d.sin_precio.length}
      <h2>Salieron sin precio</h2>
      <p class="muted nota">En los últimos doce meses se han cargado a las órdenes como si no costaran nada.</p>
      <ul>
        {#each d.sin_precio as x (x.repuesto_id)}
          <li>{@render pieza(x)}: {n(x.cantidad)} {x.unidad} en {x.veces === 1 ? '1 salida' : `${x.veces} salidas`}</li>
        {/each}
      </ul>
    {/if}
  {/snippet}
</Cargando>

<style>
  .nota {
    max-width: 760px;
  }
  article {
    border-top: 1px solid var(--border);
    padding: 12px 0;
    max-width: 820px;
  }
  article p {
    margin: 0 0 8px;
  }
  form {
    display: grid;
    gap: 10px;
    max-width: 480px;
  }
  label {
    display: grid;
    gap: 4px;
    font-size: 13px;
  }
  ul {
    list-style: none;
    padding: 0;
    max-width: 820px;
  }
  li {
    border-top: 1px solid var(--border);
    padding: 8px 0;
  }
</style>
