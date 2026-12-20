<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import CostesMes from '#lib/features/costes/CostesMes.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { descargarCsv, euros, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Costes de mantenimiento frente al presupuesto. Cuentan las órdenes terminadas, en el mes en que se terminaron:
   * mano de obra (partes de horas por el coste por hora de cada persona), repuestos del almacén, otros materiales y
   * servicios externos. El coste de mantenimiento es uno de los indicadores económicos de la UNE-EN 15341:2019.
   */
  const sesion = leerSesion();
  const gestiona = sesion.puede('costes.gestionar');
  let anio = $state(new Date().getFullYear());
  let version = $state(0);
  const costes = $derived.by(() => {
    void version;
    return api('GET', '/api/costes', { query: { anio } });
  });
  const presupuestos = $derived.by(() => {
    void version;
    return gestiona ? api('GET', '/api/costes/presupuestos', { query: { anio } }) : Promise.resolve([]);
  });
  const activos = gestiona ? api('GET', '/api/activos') : Promise.resolve([]);
  const NOMBRES = [
    'enero',
    'febrero',
    'marzo',
    'abril',
    'mayo',
    'junio',
    'julio',
    'agosto',
    'septiembre',
    'octubre',
    'noviembre',
    'diciembre',
  ];

  let p_activo = $state(0);
  let p_importe = $state<number | null>(null);
  let p_notas = $state('');
  const form = new EstadoForm();
  function ponerPresupuesto(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('PUT', '/api/costes/presupuestos', {
        body: { anio, activo_id: p_activo || null, importe: p_importe ?? 0, notas: p_notas.trim() },
      });
      avisos.ok('Presupuesto guardado');
      p_importe = null;
      p_notas = '';
      version++;
    });
  }
  function quitar(id: number) {
    void form.run(async () => {
      await api('DELETE', '/api/costes/presupuestos/{id}', { params: { id } });
      version++;
    });
  }
  const desv = (real: number, pres: number | null) =>
    pres ? `${real > pres ? '+' : ''}${numero(((real - pres) / pres) * 100, 1)} %` : '—';
</script>

<div class="fila cabeza">
  <h1>Costes y presupuesto</h1>
  <span class="fila">
    <button class="btn" type="button" onclick={() => anio--}>←</button>
    <strong>{anio}</strong>
    <button class="btn" type="button" onclick={() => anio++}>→</button>
  </span>
</div>

<Cargando promesa={costes}>
  {#snippet children(c)}
    <div class="cifras">
      <div><span class="grande">{euros(c.real)}</span> gastado</div>
      <div>
        <span class="grande" class:vacia={!c.presupuesto}>{c.presupuesto ? euros(c.presupuesto) : 'Sin fijar'}</span> presupuesto
        del año
      </div>
      <div class:alerta={(c.desviacion_pct ?? 0) > 0}>
        <span class="grande" class:vacia={c.desviacion_pct === null}>
          {c.desviacion_pct === null
            ? 'Sin datos'
            : `${c.desviacion_pct > 0 ? '+' : ''}${numero(c.desviacion_pct, 1)} %`}
        </span>
        frente al presupuesto del año entero
      </div>
    </div>
    <CostesMes meses={c.por_mes} />
    <p class="muted nota">
      Las columnas en naranja pasan del presupuesto del mes (el anual entre 12). La desviación compara lo gastado hasta
      hoy con el presupuesto del año entero.
    </p>

    <h2>Por tipo de mantenimiento</h2>
    <table>
      <thead>
        <tr>
          <th>Tipo</th><th class="num">Mano de obra</th><th class="num">Repuestos</th><th class="num">
            Otros materiales
          </th><th class="num">Externo</th><th class="num">Total</th>
        </tr>
      </thead>
      <tbody>
        {#each [['Correctivo', c.por_tipo.correctiva], ['Preventivo', c.por_tipo.preventiva], ['Mejora', c.por_tipo.mejora]] as const as [n, t] (n)}
          <tr>
            <td>{n}</td><td class="num">{euros(t.mano_obra)}</td><td class="num">{euros(t.repuestos)}</td><td
              class="num"
            >
              {euros(t.otros_materiales)}
            </td><td class="num">{euros(t.externo)}</td><td class="num"><strong>{euros(t.total)}</strong></td>
          </tr>
        {/each}
      </tbody>
    </table>

    <h2>Por máquina</h2>
    <div class="tabla-ancha">
      <table>
        <thead>
          <tr>
            <th>Máquina</th><th class="num">Mano de obra</th><th class="num">Repuestos</th><th class="num">
              Externo
            </th><th class="num">Total</th><th class="num">Presupuesto</th><th class="num">Desviación</th>
          </tr>
        </thead>
        <tbody>
          {#each c.por_maquina as m (m.activo_id)}
            <tr>
              <td><a href={resolve('/activos/[id]', { id: String(m.activo_id) })}>{m.codigo}</a> · {m.nombre}</td>
              <td class="num">{euros(m.mano_obra)}</td>
              <td class="num">{euros(m.repuestos + m.otros_materiales)}</td>
              <td class="num">{euros(m.externo)}</td>
              <td class="num"><strong>{euros(m.total)}</strong></td>
              <td class="num">{euros(m.presupuesto)}</td>
              <td class="num" class:rojo={m.presupuesto !== null && m.total > m.presupuesto}>
                {desv(m.total, m.presupuesto)}
              </td>
            </tr>
          {:else}
            <tr><td colspan="7" class="muted">Ninguna orden terminada este año.</td></tr>
          {/each}
        </tbody>
      </table>
    </div>
    <p>
      <button
        class="btn sutil"
        type="button"
        onclick={() =>
          descargarCsv(
            `costes-${anio}.csv`,
            ['Mes', 'Mano de obra', 'Repuestos', 'Otros materiales', 'Externo', 'Total', 'Presupuesto'],
            c.por_mes.map((m, i) => [
              NOMBRES[i]!,
              m.mano_obra,
              m.repuestos,
              m.otros_materiales,
              m.externo,
              m.total,
              m.presupuesto,
            ]),
          )}
      >
        Descargar por meses (CSV)
      </button>
    </p>
  {/snippet}
</Cargando>

{#if gestiona}
  <h2>Presupuesto de {anio}</h2>
  <Cargando promesa={presupuestos}>
    {#snippet children(lista)}
      {#if lista.length}
        <ul>
          {#each lista as p (p.id)}
            <li>
              {p.activo_codigo ?? 'Toda la planta'}: <strong>{euros(p.importe)}</strong>{p.notas ? ` · ${p.notas}` : ''}
              <button class="btn sutil" type="button" onclick={() => quitar(p.id)}>Quitar</button>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="muted">Sin presupuesto. Si no se pone el de toda la planta, vale la suma de los de cada máquina.</p>
      {/if}
    {/snippet}
  </Cargando>
  <form class="fila presupuesto" onsubmit={ponerPresupuesto}>
    <label class="campo">
      <span>Para</span>
      <select bind:value={p_activo}>
        <option value={0}>Toda la planta</option>
        {#await activos then l}{#each l as a (a.id)}<option value={a.id}>{a.codigo} · {a.nombre}</option>{/each}{/await}
      </select>
    </label>
    <label class="campo">
      <span>Importe anual (€)</span><input type="number" min="0" step="100" required bind:value={p_importe} />
    </label>
    <label class="campo crece"><span>Notas</span><input maxlength="300" bind:value={p_notas} /></label>
    <button class="btn primario" disabled={form.ocupado}>Guardar</button>
  </form>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
{/if}

<style>
  .cabeza {
    justify-content: space-between;
  }
  .nota {
    font-size: 13px;
  }
  .rojo {
    color: var(--danger);
  }
  .presupuesto {
    align-items: end;
    flex-wrap: wrap;
  }
  .crece {
    flex: 1 1 200px;
  }
</style>
