<script lang="ts">
  import PaginaFormulario from '#lib/ui/PaginaFormulario.svelte';
  import { PaginaAlta } from '#lib/ui/pagina-alta.svelte.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import SelectorMaestro from '#lib/features/maestros/SelectorMaestro.svelte';
  import SelectorProveedor from '#lib/features/proveedores/SelectorProveedor.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import CabeceraColumna from '#lib/ui/CabeceraColumna.svelte';
  import FiltrosColumnas from '#lib/ui/FiltrosColumnas.svelte';
  import { ListaColumnas } from '#lib/ui/columnas.svelte.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Inspecciones obligatorias por ley (baja tensión, protección contra incendios, equipos a presión, aparatos de
   * elevación…): son planes preventivos con su tipo de inspección, su norma, el organismo de control que la hace y el
   * resultado de la última. Avisa 30 días antes de que caduquen.
   */
  let { gestiona, version, alCambiar }: { gestiona: boolean; version: number; alCambiar: () => void } = $props();

  const planes = $derived.by(() => {
    void version;
    return api('GET', '/api/planes').then((l) => l.filter((p) => p.tipo_inspeccion));
  });
  const activos = api('GET', '/api/activos');

  const nueva = new PaginaAlta('inspeccion');
  let activo_id = $state<number | ''>('');
  let tipo = $state('');
  let titulo = $state('');
  let meses = $state<number | null>(null);
  let ultima = $state(fechaLocal());
  let proveedor_id = $state(0);
  const form = new EstadoForm();

  /** Propone la periodicidad de la tabla maestra. Cada planta la confirma con su organismo de control. */
  function elegirTipo(nombre = '', cada: number | null = null) {
    if (!titulo.trim()) titulo = nombre;
    meses = cada ?? meses;
  }

  function crear(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/planes', {
        body: {
          activo_id: Number(activo_id),
          titulo: titulo.trim(),
          frecuencia_tipo: 'meses',
          frecuencia_valor: meses ?? 0,
          ultima_fecha: ultima,
          tipo_inspeccion: tipo,
          ...(proveedor_id ? { proveedor_id } : {}),
        },
      });
      avisos.ok('Inspección añadida');
      nueva.cerrar();
      titulo = '';
      alCambiar();
    });
  }
  const dias = (f: string | null) =>
    f === null ? null : Math.round((Date.parse(f) - Date.parse(fechaLocal())) / 86_400_000);
  const RESULTADO: Record<string, string> = {
    favorable: 'Favorable',
    condicionada: 'Condicionada',
    desfavorable: 'Desfavorable',
  };
  type Inspeccion = Awaited<typeof planes>[number];
  const columnas = new ListaColumnas<Inspeccion>('inspecciones', {
    inspeccion: { nombre: 'Inspección', valor: (p) => p.tipo_inspeccion_nombre ?? p.titulo },
    norma: { nombre: 'Norma', valor: (p) => p.normativa },
    instalacion: { nombre: 'Instalación', valor: (p) => p.activo_codigo },
    ultima: { nombre: 'Última', tipo: 'fecha', valor: (p) => p.ultima_fecha },
    caduca: { nombre: 'Caduca', tipo: 'fecha', valor: (p) => p.proxima_fecha },
    resultado: {
      nombre: 'Resultado',
      valor: (p) => (p.ultimo_resultado ? (RESULTADO[p.ultimo_resultado] ?? p.ultimo_resultado) : null),
    },
    quien: { nombre: 'Quién', valor: (p) => p.proveedor },
  });
</script>

{#if nueva.abierta}
  <PaginaFormulario
    icono="shield-check"
    dentro
    titulo="Nueva inspección obligatoria"
    accion="Añadir"
    ocupado={form.ocupado}
    error={form.error}
    onsubmit={crear}
    alCancelar={() => nueva.cerrar()}
  >
    <label class="campo">
      <span><Icono nombre="activos" tamano={16} />Instalación o máquina</span>
      <select required bind:value={activo_id}>
        <option value="" disabled>Elige…</option>
        {#await activos then lista}
          {#each lista as a (a.id)}<option value={a.id}>{a.codigo} · {a.nombre}</option>{/each}
        {/await}
      </select>
    </label>
    <label class="campo">
      <span><Icono nombre="shapes" tamano={16} />Tipo de inspección</span>
      <SelectorMaestro
        lista="inspecciones"
        texto={(t) => `${t.nombre} (${t.detalle})`}
        required
        bind:valor={tipo}
        alElegir={(_, t) => elegirTipo(t?.nombre, t?.numero)}
      />
    </label>
    <label class="campo">
      <span><Icono nombre="tag" tamano={16} />Título</span><input
        placeholder="Obligatorio"
        required
        maxlength="160"
        bind:value={titulo}
      />
    </label>
    <label class="campo">
      <span><Icono nombre="timer" tamano={16} />Cada (meses)</span><input
        placeholder="Obligatorio"
        type="number"
        min="1"
        max="240"
        required
        bind:value={meses}
      />
    </label>
    <label class="campo">
      <span><Icono nombre="calendar" tamano={16} />Última inspección</span><CampoFecha
        required
        max={fechaLocal()}
        bind:value={ultima}
      />
    </label>
    <label class="campo">
      <span><Icono nombre="truck" tamano={16} />Organismo o empresa</span>
      <SelectorProveedor servicio vacio="Sin indicar" bind:valor={proveedor_id} />
    </label>
    <p class="muted nota">
      La periodicidad que se propone es orientativa. Confírmala con tu organismo de control: depende de cada
      instalación.
    </p>
  </PaginaFormulario>
{:else}
  {#if gestiona}
    <p>
      <button class="btn primario" type="button" onclick={() => nueva.abrir()}>Nueva inspección obligatoria</button>
    </p>
  {/if}
  <Cargando promesa={planes}>
    {#snippet children(lista)}
      <FiltrosColumnas lista={columnas} filas={lista} />
      <div class="tabla-ancha">
        <table>
          <thead>
            <tr>
              <th aria-sort={columnas.sentido('inspeccion')}>
                <CabeceraColumna lista={columnas} columna="inspeccion" />
              </th><th aria-sort={columnas.sentido('norma')}>
                <CabeceraColumna lista={columnas} columna="norma" />
              </th><th aria-sort={columnas.sentido('instalacion')}>
                <CabeceraColumna lista={columnas} columna="instalacion" />
              </th><th aria-sort={columnas.sentido('ultima')}>
                <CabeceraColumna lista={columnas} columna="ultima" />
              </th><th aria-sort={columnas.sentido('caduca')}>
                <CabeceraColumna lista={columnas} columna="caduca" />
              </th><th aria-sort={columnas.sentido('resultado')}>
                <CabeceraColumna lista={columnas} columna="resultado" />
              </th><th aria-sort={columnas.sentido('quien')}><CabeceraColumna lista={columnas} columna="quien" /></th>
            </tr>
          </thead>
          <tbody>
            {#each columnas.ordenar(columnas.filtrar(lista)) as p (p.id)}
              {@const d = dias(p.proxima_fecha)}
              <tr>
                <td>
                  {p.tipo_inspeccion_nombre ?? p.titulo}
                  {#if p.orden_abierta}
                    · <a href={resolve('/ordenes/[id]', { id: String(p.orden_abierta) })}>OT {p.orden_abierta}</a>
                  {/if}
                </td>
                <td class="muted">{p.normativa}</td>
                <td>{p.activo_codigo}</td>
                <td>{fecha(p.ultima_fecha)}</td>
                <td>
                  {fecha(p.proxima_fecha)}
                  {#if d !== null && d < 0}<span class="chapa alerta">Caducada</span>
                  {:else if d !== null && d <= 30}<span class="chapa aviso">En {d} días</span>{/if}
                </td>
                <td>
                  {#if p.ultimo_resultado}
                    <span class="chapa {p.ultimo_resultado === 'favorable' ? 'bien' : 'alerta'}">
                      {RESULTADO[p.ultimo_resultado] ?? p.ultimo_resultado}
                    </span>
                  {:else}<span class="muted">—</span>{/if}
                </td>
                <td>{p.proveedor ?? '—'}</td>
              </tr>
            {:else}
              <tr>
                <td colspan="7" class="muted">
                  {lista.length
                    ? 'Ninguna inspección con estos filtros.'
                    : 'No hay inspecciones obligatorias apuntadas.'}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/snippet}
  </Cargando>
{/if}

<style>
  .nota {
    font-size: 13px;
  }
</style>
