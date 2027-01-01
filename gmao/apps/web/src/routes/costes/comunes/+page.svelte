<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import { type Clave, CLAVES, type Datos, pesoDe, repartir } from '#lib/features/costes/comunes.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { descargarCsv, euros, fechaHora, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** La luz, el compresor o un contrato general, repartidos entre las máquinas para saber lo que cuesta cada una con todo. */
  const gestiona = leerSesion().puede('costes.gestionar');
  const ESTE = new Date().getFullYear();
  let anio = $state(ESTE);
  let version = $state(0);
  const datos = $derived.by(() => {
    void version;
    return api('GET', '/api/costes/comunes', { query: { anio } });
  });
  let elegida = $state<Clave | null>(null);
  let mano = $state<Record<number, number | null>>({});
  let motivo = $state('');
  const form = new EstadoForm();

  const filasDe = (d: Datos, clave: Clave) => {
    const guardados = Object.fromEntries((d.guardados[0]?.partes ?? []).map((p) => [p.activo_id, p.peso]));
    const pesos = d.maquinas.map((m) =>
      pesoDe(m, clave, d.guardados[0]?.clave === 'mano' ? { ...guardados, ...mano } : mano),
    );
    const importes = repartir(d.comun, pesos);
    return d.maquinas.map((m, i) => ({ ...m, peso: pesos[i]!, toca: importes[i]! }));
  };
  function guardar(e: SubmitEvent, d: Datos, clave: Clave) {
    e.preventDefault();
    void form.run(async () => {
      const pesos = filasDe(d, clave).map((f) => ({ activo_id: f.id, peso: f.peso }));
      await api('POST', '/api/costes/comunes', {
        body: { anio, clave, motivo, ...(clave === 'mano' ? { pesos } : {}) },
      });
      avisos.ok('Reparto guardado');
      motivo = '';
      version++;
    });
  }
</script>

<div class="cabecera">
  <h1>Repartir los gastos de todas</h1>
  <div class="herramientas">
    <select aria-label="Año" bind:value={anio} onchange={() => ((elegida = null), (mano = {}))}>
      {#each [0, 1, 2, 3, 4] as n (n)}<option value={ESTE - n}>{ESTE - n}</option>{/each}
    </select>
  </div>
</div>
<p class="muted">
  Hay gastos que no son de ninguna máquina: la luz, el compresor, un contrato general. Aquí se ve cuánto le toca a cada
  una. Es solo una cuenta: los gastos siguen donde están.
</p>
<Cargando promesa={datos}>
  {#snippet children(d)}
    {@const ultimo = d.guardados[0]}
    {@const clave = elegida ?? ultimo?.clave ?? 'iguales'}
    {@const filas = filasDe(d, clave)}
    {#if !d.maquinas.length}
      <p class="muted">Todavía no hay máquinas.</p>
    {:else if d.comun <= 0}
      <p>En {anio} no hay ningún gasto de todas. Se apuntan en <a href={resolve('/costes')}>Costes</a>, sin máquina.</p>
    {:else}
      <p class="cifra"><strong>{euros(d.comun)}</strong> de todas en {anio}</p>
      {#if ultimo && Math.abs(ultimo.importe - d.comun) >= 0.01}
        <p class="aviso" role="status">
          El reparto guardado era de {euros(ultimo.importe)}. Desde entonces ha cambiado lo gastado: guárdalo otra vez.
        </p>
      {/if}
      <form onsubmit={(e) => guardar(e, d, clave)}>
        <label class="segun">
          <span>Cómo se reparte</span>
          <select value={clave} onchange={(e) => (elegida = e.currentTarget.value as Clave)}>
            {#each Object.entries(CLAVES) as [k, v] (k)}<option value={k}>{v}</option>{/each}
          </select>
        </label>
        {#if !filas.some((f) => f.peso > 0) && clave !== 'mano'}
          <p class="aviso" role="status">Ninguna máquina tiene ese dato en {anio}. Elige otra forma.</p>
        {/if}
        <div class="tabla-ancha">
          <table>
            <thead>
              <tr>
                <th>Máquina</th>
                {#if clave !== 'iguales'}<th class="num">Cuenta</th>{/if}
                <th class="num">Lo suyo</th><th class="num">Le toca</th><th class="num">Con todo</th>
              </tr>
            </thead>
            <tbody>
              {#each filas as f (f.id)}
                <tr>
                  <td>
                    <a href={resolve('/costes/maquinas/[id]', { id: String(f.id) })}>{f.codigo}</a>
                    <span class="muted">{f.nombre}</span>
                  </td>
                  {#if clave === 'mano'}
                    <td class="num">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        aria-label="Lo que cuenta {f.codigo}"
                        value={f.peso}
                        onchange={(e) => (mano = { ...mano, [f.id]: Number(e.currentTarget.value) || 0 })}
                      />
                    </td>
                  {:else if clave !== 'iguales'}
                    <td class="num">
                      {clave === 'horas'
                        ? `${numero(f.horas)} h`
                        : clave === 'piezas'
                          ? numero(f.piezas)
                          : f[clave] === null
                            ? '—'
                            : euros(f[clave])}
                    </td>
                  {/if}
                  <td class="num">{euros(f.gasto)}</td>
                  <td class="num">{euros(f.toca)}</td>
                  <td class="num"><strong>{euros(f.gasto + f.toca)}</strong></td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
        <div class="fila pie">
          {#if gestiona}
            <input
              aria-label="Notas"
              placeholder="Notas: de dónde sale, quién lo ha acordado…"
              maxlength="300"
              bind:value={motivo}
            />
            <button class="btn primario" disabled={form.ocupado || !filas.some((f) => f.peso > 0)}>
              Guardar el reparto
            </button>
          {/if}
          <button
            class="btn"
            type="button"
            onclick={() =>
              descargarCsv(
                `gastos-de-todas-${anio}.csv`,
                ['Código', 'Máquina', 'Cuenta', 'Lo suyo (€)', 'Le toca (€)', 'Con todo (€)'],
                filas.map((f) => [
                  f.codigo,
                  f.nombre,
                  f.peso,
                  f.gasto,
                  f.toca,
                  Math.round((f.gasto + f.toca) * 100) / 100,
                ]),
              )}
          >
            Hoja de cálculo
          </button>
        </div>
      </form>
    {/if}
    {#if d.guardados.length}
      <h2>Guardados</h2>
      {#each d.guardados as g, i (g.id)}
        <details>
          <summary>
            {fechaHora(g.creado)} · {CLAVES[g.clave]} · {euros(g.importe)}
            {#if i === 0}<span class="chapa bien">El que vale</span>{/if}
            <span class="muted">{g.usuario ?? ''}</span>
          </summary>
          {#if g.motivo}<p>{g.motivo}</p>{/if}
          <p class="muted">{g.partes.map((p) => `${p.codigo}: ${euros(p.importe)}`).join(' · ')}</p>
        </details>
      {/each}
    {/if}
  {/snippet}
</Cargando>

<style>
  .cifra strong {
    font-size: 22px;
  }
  .aviso {
    color: var(--warn);
  }
  .segun {
    display: grid;
    gap: 4px;
    max-width: 340px;
    margin-bottom: 12px;
  }
  td .muted {
    white-space: normal;
  }
  td input {
    width: 130px;
  }
  .pie {
    margin-top: 12px;
    flex-wrap: wrap;
  }
  .pie input {
    flex: 1 1 260px;
    min-width: 0;
  }
  summary {
    cursor: pointer;
    padding: 6px 0;
  }
</style>
