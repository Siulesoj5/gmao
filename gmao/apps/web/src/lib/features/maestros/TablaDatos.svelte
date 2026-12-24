<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { descargarCsv, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { celda, paraCsv } from './celdas.ts';
  import { conFicha } from '#lib/features/usuarios/ficha-breve.svelte.ts';

  /**
   * Una tabla de datos del programa (máquinas, órdenes, personas…) vista desde Maestros: se busca, se pasa de página y
   * se exporta. No se cambia en la celda: cada fila abre su ficha, que es el mismo dato con sus reglas.
   */
  let { tabla }: { tabla: string } = $props();
  type Datos = Respuesta<'/api/datos/{tabla}'>;
  /** Lo más que da el servidor de una vez, para exportar la tabla entera en pocas peticiones. */
  const LOTE = 500;

  let escrito = $state('');
  let buscar = $state('');
  let pagina = $state(1);
  let exportando = $state(false);
  const leer = (n: number, por_pagina?: number) =>
    api('GET', '/api/datos/{tabla}', { params: { tabla }, query: { buscar, pagina: n, por_pagina } });
  const datos = $derived(leer(pagina));
  // El título y el buscador se quedan quietos mientras llega otra página.
  let cabecera = $state.raw<Datos | null>(null);
  $effect(() => void datos.then((d) => (cabecera = d)).catch(() => undefined));

  // Se busca al dejar de escribir, no en cada letra.
  let espera: ReturnType<typeof setTimeout> | undefined;
  $effect(() => () => clearTimeout(espera));
  function alEscribir() {
    clearTimeout(espera);
    espera = setTimeout(() => {
      buscar = escrito.trim();
      pagina = 1;
    }, 250);
  }

  async function exportar() {
    exportando = true;
    try {
      const partes: Datos[] = [await leer(1, LOTE)];
      const { total, columnas } = partes[0]!;
      for (let n = 2; (n - 1) * LOTE < total; n++) partes.push(await leer(n, LOTE));
      descargarCsv(
        `${tabla}.csv`,
        columnas.map((c) => c.nombre),
        partes.flatMap((p) => p.filas.map((f) => f.celdas.map((v, i) => paraCsv(v, columnas[i]!.tipo)))),
      );
    } catch (e) {
      avisos.error(e instanceof Error ? e.message : 'No se ha podido exportar');
    } finally {
      exportando = false;
    }
  }

  const direccion = (ruta: string) => `${resolve('/')}${ruta.slice(1)}`;
  const aLaDerecha = (tipo: string) => tipo === 'numero' || tipo === 'importe';
</script>

{#if cabecera}
  <div class="cabeza">
    <div>
      <h2>{cabecera.nombre}</h2>
      <p class="muted uso">
        {cabecera.uso}{cabecera.filas.some((f) => f.enlace) ? ' Abre una fila para ver su ficha y cambiarla.' : ''}
      </p>
    </div>
    <div class="herramientas">
      <input
        type="search"
        placeholder="Buscar en la tabla"
        aria-label="Buscar en la tabla"
        maxlength="100"
        oninput={alEscribir}
        bind:value={escrito}
      />
      <button class="btn" type="button" disabled={exportando || !cabecera.total} onclick={exportar}>
        <Icono nombre="download" tamano={15} />{exportando ? 'Exportando…' : 'Exportar'}
      </button>
      <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- la dirección sale de resolve() -->
      <a class="btn" href={direccion(cabecera.pantalla)}>
        <Icono nombre="external-link" tamano={15} />Ir a su pantalla
      </a>
    </div>
  </div>
{/if}

<Cargando promesa={datos}>
  {#snippet children(d: Datos)}
    {@const paginas = Math.max(1, Math.ceil(d.total / d.por_pagina))}
    <div class="tabla-ancha">
      <table>
        <thead>
          <tr>
            {#each d.columnas as c, i (i)}<th class:num={aLaDerecha(c.tipo)}>{c.nombre}</th>{/each}
          </tr>
        </thead>
        <tbody>
          {#each d.filas as f, n (n)}
            <tr>
              {#each f.celdas as v, i (i)}
                {@const col = d.columnas[i]!}
                {@const t = celda(v, col.tipo)}
                <td class:num={aLaDerecha(col.tipo)} title={t.length > 32 ? t : undefined}>
                  {#if i === 0 && f.enlace}
                    <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- la dirección sale de resolve() -->
                    <a href={direccion(f.enlace)} data-persona={f.personas[i]}>{t}</a>
                  {:else}<span class:muted={t === '—'} {...conFicha(f.personas[i], t)}>{t}</span>{/if}
                </td>
              {/each}
            </tr>
          {:else}
            <tr>
              <td colspan={d.columnas.length} class="muted">
                {buscar ? 'Nada coincide con la búsqueda.' : 'Todavía no hay nada.'}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    <div class="pie">
      <span class="muted">{numero(d.total)} {d.total === 1 ? 'fila' : 'filas'}</span>
      {#if paginas > 1}
        <button class="btn peq" type="button" disabled={pagina <= 1} onclick={() => pagina--}>
          <Icono nombre="chevron-left" tamano={14} />Anterior
        </button>
        <span>Página {numero(pagina)} de {numero(paginas)}</span>
        <button class="btn peq" type="button" disabled={pagina >= paginas} onclick={() => pagina++}>
          Siguiente<Icono nombre="chevron-right" tamano={14} />
        </button>
      {/if}
    </div>
  {/snippet}
</Cargando>

<style>
  .cabeza {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
    flex-wrap: wrap;
    margin-bottom: 12px;
  }
  .cabeza h2 {
    margin: 0;
    font-size: 18px;
  }
  .uso {
    margin: 4px 0 0;
    font-size: 13.5px;
  }
  th,
  td {
    white-space: nowrap;
  }
  td {
    max-width: 260px;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .pie {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-top: 10px;
    font-size: 13.5px;
  }
</style>
