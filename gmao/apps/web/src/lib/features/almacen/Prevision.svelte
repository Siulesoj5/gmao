<script lang="ts">
  import { untrack } from 'svelte';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { euros, numero } from '#lib/ui/formato.ts';

  /** Cuánto se va a gastar de un repuesto, y qué habría pasado el último año pidiendo de otra forma. */
  const { id }: { id: number } = $props();
  type D = Respuesta<'/api/almacen/repuestos/{id}/prevision'>;
  const PATRON = {
    regular: 'Se gasta de forma regular.',
    intermitente: 'Se gasta de vez en cuando.',
    variable: 'Se gasta casi todos los meses, en cantidades muy distintas.',
    irregular: 'Se gasta de vez en cuando y en cantidades muy distintas: cuesta preverlo.',
  } as const;
  const METODO = {
    media_12: 'Media de los últimos 12 meses',
    media_3: 'Media de los últimos 3 meses',
    suavizado: 'Media que da más peso a lo último',
    croston: 'Método para lo que se gasta de vez en cuando',
  } as const;
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const nombre = (mes: string) => `${MESES[Number(mes.slice(5)) - 1]} ${mes.slice(0, 4)}`;

  let punto = $state<number | null>(null);
  let cantidad = $state<number | null>(null);
  let plazo = $state<number | null>(null);
  let prueba = $state.raw<{ punto: number; cantidad: number; plazo?: number } | undefined>();
  const datos = $derived(api('GET', '/api/almacen/repuestos/{id}/prevision', { params: { id }, query: prueba }));
  // Se parte de como se pide ahora, para cambiar solo lo que se quiera.
  $effect(() => {
    void untrack(() => datos).then((d) => {
      punto = d.ahora?.punto ?? null;
      cantidad = d.ahora?.cantidad ?? null;
      plazo = d.plazo;
    });
  });
  function probar(e: SubmitEvent) {
    e.preventDefault();
    prueba = { punto: punto ?? 0, cantidad: cantidad!, plazo: plazo ?? undefined };
  }
  const tope = (d: D) => Math.max(...d.meses.map((m) => m.gastado), d.al_mes, 1e-9);
</script>

<h2 class="doc-seccion"><Icono nombre="activity" tamano={17} />Lo que se va a gastar</h2>
<Cargando promesa={datos}>
  {#snippet children(d)}
    {#if !d.meses.length || !d.patron}
      <p class="muted">Todavía no se ha gastado en ningún mes entero: no se puede prever.</p>
    {:else}
      <p>
        <strong>≈ {numero(d.al_mes)} {d.unidad} al mes.</strong>
        {PATRON[d.patron]}
        {#if d.error !== null}
          <span class="muted">
            En los últimos meses se habría equivocado en unas {numero(d.error)}
            {d.unidad} al mes.
          </span>
        {/if}
      </p>
      {#if d.pocos_meses}
        <p class="muted">Solo hay {d.meses.length} meses enteros: todavía no se puede comprobar si acierta.</p>
      {/if}
      <div class="barras" role="img" aria-label="Lo gastado cada mes, de {nombre(d.meses[0]!.mes)} a ahora">
        {#each d.meses as m (m.mes)}
          <span title="{nombre(m.mes)}: {numero(m.gastado)} {d.unidad}">
            <i style:height="{(m.gastado / tope(d)) * 100}%"></i>
          </span>
        {/each}
        <b style:bottom="{(d.al_mes / tope(d)) * 100}%"></b>
      </div>
      <p class="muted nota">De {nombre(d.meses[0]!.mes)} a {nombre(d.meses.at(-1)!.mes)}. La raya es lo previsto.</p>
      <details>
        <summary>Cómo se ha calculado</summary>
        <div class="tabla-ancha">
          <table>
            <thead><tr><th>Método</th><th class="num">Al mes</th><th class="num">Se equivoca en</th></tr></thead>
            <tbody>
              {#each d.metodos as m (m.metodo)}
                <tr>
                  <td>
                    {METODO[m.metodo]}{#if m.metodo === d.metodo}<span class="chapa bien">El que se usa</span>{/if}
                  </td>
                  <td class="num">{numero(m.al_mes)}</td>
                  <td class="num">{m.error === null ? 'No se sabe' : numero(m.error)}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        <p class="muted nota">
          Cada método se prueba con los últimos meses, sin dejarle ver lo que pasó. Se usa el que menos se equivoca.
        </p>
      </details>
      <details>
        <summary>Probar otra forma de pedir</summary>
        <p class="muted nota">
          Repite el último año con lo que se gastó cada día. No cambia nada: si te convence, cámbialo en la ficha.
        </p>
        <form class="formulario" onsubmit={probar}>
          <label class="campo">
            <span>Pedir cuando queden</span>
            <input type="number" required min="0" step="any" bind:value={punto} />
          </label>
          <label class="campo">
            <span>Cuánto se pide cada vez</span>
            <input type="number" required min="0.0001" step="any" bind:value={cantidad} />
          </label>
          <label class="campo">
            <span>Días que tarda en llegar</span>
            <input type="number" required min="0" max="730" step="1" bind:value={plazo} />
          </label>
          <div class="fila"><button class="btn">Probar</button></div>
        </form>
        {#if d.ahora || d.propuesta}
          <div class="tabla-ancha">
            <table>
              <thead>
                <tr>
                  <th>En {d.dias} días</th>
                  {#if d.ahora}<th class="num">Como ahora</th>{/if}
                  {#if d.propuesta}<th class="num">Lo que pruebas</th>{/if}
                </tr>
              </thead>
              <tbody>
                {#snippet fila(que: string, valor: (x: NonNullable<D['ahora']>) => string)}
                  <tr>
                    <td>{que}</td>
                    {#if d.ahora}<td class="num">{valor(d.ahora)}</td>{/if}
                    {#if d.propuesta}<td class="num">{valor(d.propuesta)}</td>{/if}
                  </tr>
                {/snippet}
                {@render fila('Se pide cuando quedan', (x) => `${numero(x.punto)} ${d.unidad}`)}
                {@render fila('Se piden', (x) => `${numero(x.cantidad)} ${d.unidad}`)}
                {@render fila('Dinero parado, de media', (x) => euros(x.dinero))}
                {@render fila('Días con algo pendiente', (x) => String(x.dias_sin))}
                {@render fila('No había a tiempo', (x) => `${numero(x.falto)} ${d.unidad}`)}
                {@render fila('Pedidos hechos', (x) => String(x.pedidos))}
              </tbody>
            </table>
          </div>
          <p class="muted nota">
            Un año es una sola muestra: que no faltara nada no asegura que no falte el que viene, y menos en un repuesto
            crítico.
          </p>
        {/if}
      </details>
    {/if}
  {/snippet}
</Cargando>

<style>
  .barras {
    position: relative;
    display: flex;
    align-items: stretch;
    gap: 3px;
    height: 90px;
    border-bottom: 1px solid var(--border);
  }
  .barras span {
    flex: 1;
    display: flex;
    align-items: flex-end;
  }
  .barras i {
    width: 100%;
    background: var(--accent);
    opacity: 0.55;
  }
  .barras b {
    position: absolute;
    left: 0;
    right: 0;
    border-top: 2px dashed var(--text);
  }
  details {
    margin: 10px 0;
  }
  .chapa {
    margin-left: 8px;
  }
</style>
