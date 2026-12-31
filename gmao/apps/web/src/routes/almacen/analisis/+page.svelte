<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import { type Articulo, AVISOS, DECISIONES, dura, TONO_CLASE } from '#lib/features/almacen/analisis.ts';
  import ClasificacionGuardada from '#lib/features/almacen/ClasificacionGuardada.svelte';
  import DecidirSobrante from '#lib/features/almacen/DecidirSobrante.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { descargarCsv, euros, fecha, fechaLocal, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** En qué repuestos se va el dinero, cuáles no se usan, de cuáles hay de más y qué se decide con ellos. */
  const sesion = leerSesion();
  const gestiona = sesion.puede('almacen.gestionar');
  const hoy = fechaLocal();
  let meses = $state(12);
  let corte_a = $state(80);
  let corte_b = $state(95);
  let version = $state(0);
  const validos = $derived(corte_a >= 1 && corte_b > corte_a && corte_b <= 99);
  let cortes = $state.raw({ corte_a: 80, corte_b: 95 });
  const datos = $derived.by(() => {
    void version;
    return api('GET', '/api/almacen/analisis', { query: { meses, ...cortes } });
  });
  let guardada = $state(Number(page.url.searchParams.get('guardada')) || 0);
  let clase = $state('');
  let mirar = $state('');
  let decidiendo = $state.raw<Articulo | null>(null);
  let nombre = $state<string | null>(null);
  const form = new EstadoForm();

  const visibles = (l: Articulo[]) =>
    l.filter(
      (a) =>
        (!clase || (a.clase ?? 'nada') === clase) &&
        (!mirar || (mirar === 'decidir' ? toca(a) : a.avisos.includes(mirar as keyof typeof AVISOS))),
    );
  const sobra = (a: Articulo) => a.avisos.some((x) => x !== 'no_llega');
  /** Sobra y no se ha decidido nada, o ya toca volver a mirarlo. */
  const toca = (a: Articulo) =>
    a.decision ? a.decision.revisar_el !== null && a.decision.revisar_el <= hoy : sobra(a);
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/almacen/analisis', { body: { nombre: nombre ?? '', meses, ...cortes } });
      avisos.ok('Clasificación guardada');
      nombre = null;
      version++;
    });
  }
  const descargar = (l: Articulo[]) =>
    descargarCsv(
      'gasto-y-sobrantes.csv',
      [
        ...['Código', 'Repuesto', 'Familia', 'Clase', 'Clase guardada', 'Gastado (€)', 'Gastado', 'Unidad'],
        ...['Del total (%)', 'Acumulado (%)', 'Hay', 'Valor (€)', 'Rotación al año', 'Días que dura', 'Última salida'],
        ...['Qué mirar', 'Qué se decidió'],
      ],
      l.map((a) => [
        ...[a.codigo, a.descripcion, a.familia, a.clase, a.clase_guardada, a.importe, a.gastado, a.unidad],
        ...[a.porcentaje, a.acumulado, a.existencias, a.valor, a.rotacion, a.cobertura_dias, a.ultima_salida],
        ...[a.avisos.map((x) => AVISOS[x].chapa).join(', '), a.decision ? DECISIONES[a.decision.decision] : ''],
      ]),
    );
</script>

{#if decidiendo}
  <DecidirSobrante
    articulo={decidiendo}
    alGuardar={() => {
      decidiendo = null;
      version++;
    }}
    alCancelar={() => (decidiendo = null)}
  />
{:else}
  <Cargando promesa={datos}>
    {#snippet children(d)}
      {@const lista = visibles(d.articulos)}
      <div class="cabecera">
        <h1>Gasto y sobrantes</h1>
        <div class="herramientas">
          {#if d.guardados.length}
            <select aria-label="Qué clasificación se ve" bind:value={guardada}>
              <option value={0}>Como está ahora</option>
              {#each d.guardados as g (g.id)}<option value={g.id}>{g.nombre} ({fecha(g.hasta)})</option>{/each}
            </select>
          {/if}
          {#if !guardada}
            <button class="btn" type="button" onclick={() => descargar(lista)}>Descargar</button>
            {#if gestiona}
              <button class="btn" type="button" onclick={() => (nombre = `Año ${hoy.slice(0, 4)}`)}>
                Guardar la clasificación
              </button>
            {/if}
          {/if}
        </div>
      </div>
      {#if guardada}
        {#key guardada}<ClasificacionGuardada id={guardada} {gestiona} />{/key}
      {:else}
        {#if nombre !== null}
          <form class="linea" onsubmit={guardar}>
            <input required maxlength="100" aria-label="Nombre de la clasificación" bind:value={nombre} />
            <button class="btn primario" disabled={form.ocupado}>Guardar</button>
            <button class="btn sutil" type="button" onclick={() => (nombre = null)}>Cancelar</button>
            {#if form.error}<span class="error" role="alert">{form.error}</span>{/if}
          </form>
        {/if}
        <div class="linea">
          <select aria-label="Tiempo que se mira" bind:value={meses}>
            {#each [3, 6, 12, 24, 36] as m (m)}<option value={m}>Últimos {m} meses</option>{/each}
          </select>
          <select aria-label="Clase" bind:value={clase}>
            <option value="">Todas las clases</option>
            {#each ['A', 'B', 'C'] as v (v)}<option value={v}>Clase {v}</option>{/each}
            <option value="nada">Sin gasto</option>
          </select>
          <select aria-label="Qué mirar" bind:value={mirar}>
            <option value="">Todos</option>
            {#each Object.entries(AVISOS) as [v, x] (v)}<option value={v}>{x.filtro}</option>{/each}
            <option value="decidir">Los que hay que decidir</option>
          </select>
          <form
            class="linea"
            onsubmit={(e) => {
              e.preventDefault();
              if (validos) cortes = { corte_a, corte_b };
            }}
          >
            <label>A hasta <input type="number" min="1" max="98" required bind:value={corte_a} /> %</label>
            <label>B hasta <input type="number" min="2" max="99" required bind:value={corte_b} /> %</label>
            {#if corte_a !== cortes.corte_a || corte_b !== cortes.corte_b}
              <button class="btn" disabled={!validos}>Probar</button>
            {/if}
          </form>
        </div>
        <p class="resumen">
          <span><b>{euros(d.importe)}</b> gastado</span>
          <span><b>{euros(d.valor)}</b> en el almacén</span>
          <span class:alerta={d.valor_parado > 0}><b>{euros(d.valor_parado)}</b> en repuestos que no se usan</span>
          {#if d.rotacion !== null}
            <span>El almacén se renueva <b>{numero(d.rotacion)}</b> {d.rotacion === 1 ? 'vez' : 'veces'} al año</span>
          {/if}
        </p>
        {#if lista.length}
          <div class="tabla-ancha">
            <table>
              <thead>
                <tr>
                  <th>Repuesto</th><th>Clase</th><th class="num">Gastado</th><th class="num"> Hay </th><th class="num">
                    Valor
                  </th><th class="num">Rotación</th><th class="num">Dura</th><th>Última salida</th>
                </tr>
              </thead>
              <tbody>
                {#each lista as a (a.id)}
                  <tr>
                    <td class="nombre">
                      <a href={resolve('/almacen/[id]', { id: String(a.id) })}>{a.descripcion}</a>
                      <span class="codigo">{a.codigo}</span>
                      {#if a.critico}<span class="chapa alerta sin-punto">Crítico</span>{/if}
                      <div class="mirar">
                        {#each a.avisos as x (x)}
                          <span class="chapa {AVISOS[x].tono}">
                            {AVISOS[x].chapa}{x === 'caduca' ? ` el ${fecha(a.caduca)}` : ''}
                          </span>
                        {/each}
                        {#if a.decision}
                          <span class="muted" title={a.decision.causa}>
                            {DECISIONES[a.decision.decision]}{a.decision.alternativa
                              ? `. Lo sustituye ${a.decision.alternativa}`
                              : ''}{a.decision.revisar_el ? `. Mirarlo el ${fecha(a.decision.revisar_el)}` : ''}
                          </span>
                        {/if}
                        {#if gestiona && (sobra(a) || a.decision)}
                          <button class="btn peq" type="button" onclick={() => (decidiendo = a)}>
                            {a.decision ? 'Cambiar' : 'Decidir'}
                          </button>
                        {/if}
                      </div>
                    </td>
                    <td>
                      {#if a.clase}<span class="chapa sin-punto {TONO_CLASE[a.clase]}">{a.clase}</span>{:else}—{/if}
                      {#if a.clase_guardada && a.clase_guardada !== a.clase}
                        <span class="muted">era {a.clase_guardada}</span>
                      {/if}
                    </td>
                    <td class="num">{euros(a.importe)}</td>
                    <td class="num">{numero(a.existencias)} {a.unidad}</td>
                    <td class="num">{euros(a.valor)}</td>
                    <td class="num">{a.rotacion === null ? '—' : numero(a.rotacion)}</td>
                    <td class="num">{dura(a.cobertura_dias)}</td>
                    <td>{a.ultima_salida ? fecha(a.ultima_salida) : 'Nunca'}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {:else}
          <p class="muted">No hay repuestos{clase || mirar ? ' que coincidan' : ' todavía'}.</p>
        {/if}
        <p class="muted nota">
          Los de clase A son los pocos en los que se va casi todo el dinero: conviene contarlos y vigilarlos más. No se
          usa el que no ha salido en ese tiempo, sin contar los críticos ni los recién comprados. Hay de más si se pasa
          del máximo o, si no tiene, si dura más de dos años. El material de otros no cuenta.
        </p>
      {/if}
    {/snippet}
  </Cargando>
{/if}

<style>
  td.num {
    white-space: nowrap;
  }
  .linea {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-bottom: 12px;
  }
  .linea .linea {
    margin: 0;
  }
  .linea input[type='number'] {
    width: 64px;
  }
  .mirar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }
</style>
