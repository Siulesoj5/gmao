<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import FormReparacion from '#lib/features/almacen/FormReparacion.svelte';
  import LotesQueEntran from '#lib/features/almacen/LotesQueEntran.svelte';
  import { loteVacio, paraEnviar } from '#lib/features/almacen/lotes.ts';
  import { ESTADOS, noCompensa, PASOS, type Reparacion, terminada } from '#lib/features/almacen/reparaciones.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import SelectorProveedor from '#lib/features/proveedores/SelectorProveedor.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros, fecha, fechaHora, fechaLocal, numero } from '#lib/ui/formato.ts';
  import { PaginaAlta } from '#lib/ui/pagina-alta.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { cantidadDe } from '#lib/ui/valores-campo.ts';

  /** Las piezas que se arreglan en vez de tirarse. Hasta que se comprueba que sirven no cuentan en el almacén. */
  const sesion = leerSesion();
  const gestiona = sesion.puede('almacen.gestionar');
  const apunta = sesion.puede('almacen.consumir');
  const orden = Number(page.url.searchParams.get('orden')) || null;
  const repuesto = Number(page.url.searchParams.get('repuesto')) || 0;
  const nueva = new PaginaAlta('arreglo', apunta && (orden !== null || repuesto > 0));
  const paraAlta = $derived(
    nueva.abierta
      ? Promise.all([
          api('GET', '/api/almacen/repuestos'),
          gestiona ? api('GET', '/api/almacen/almacenes') : Promise.resolve([]),
        ])
      : null,
  );
  const almacenes = gestiona ? api('GET', '/api/almacen/almacenes') : Promise.resolve([]);
  let version = $state(0);
  const lista = $derived((void version, api('GET', '/api/almacen/reparaciones')));
  const hoy = fechaLocal();

  type Accion = 'enviar' | 'arreglada' | 'comprobar' | 'tirar';
  let abierta = $state<{ id: number; accion: Accion } | null>(null);
  let texto = $state('');
  let proveedor_id = $state(0);
  let prevista = $state('');
  let coste = $state<number | null>(null);
  let aptas = $state<number | null>(null);
  let almacen_id = $state(0);
  let resto = $state<'otra_vez' | 'tirar'>('otra_vez');
  let entran = $state([loteVacio()]);
  const form = new EstadoForm();

  function abrir(r: Reparacion, accion: Accion) {
    abierta = { id: r.id, accion };
    [texto, proveedor_id, prevista, coste, aptas, resto] = ['', 0, '', null, r.cantidad, 'otra_vez'];
    [entran, form.error] = [[loteVacio()], ''];
  }
  const HECHO: Record<Accion, string> = {
    enviar: 'Apuntado quién la arregla',
    arreglada: 'Falta comprobar que funciona',
    comprobar: 'Guardado',
    tirar: 'Apuntado',
  };
  function enviar(e: SubmitEvent, r: Reparacion) {
    e.preventDefault();
    const accion = abierta!.accion;
    void form.run(async () => {
      await api('POST', '/api/almacen/reparaciones/{id}/paso', {
        params: { id: r.id },
        body: {
          ...{ accion, texto: texto.trim() },
          ...(accion === 'enviar' ? { proveedor_id: proveedor_id || null, prevista: prevista || null } : {}),
          ...(accion === 'arreglada' ? { coste } : {}),
          ...(accion === 'comprobar'
            ? {
                ...{ aptas: aptas ?? 0, almacen_id: almacen_id || null },
                ...((aptas ?? 0) < r.cantidad ? { resto } : {}),
                ...(aptas ? paraEnviar(r.control, entran) : {}),
              }
            : {}),
        },
      });
      avisos.ok(HECHO[accion]);
      abierta = null;
      version++;
    });
  }
</script>

{#if nueva.abierta && paraAlta}
  <Cargando promesa={paraAlta}>
    {#snippet children([repuestos, almacenes])}
      <FormReparacion
        {repuestos}
        {almacenes}
        {repuesto}
        {orden}
        {gestiona}
        alGuardar={() => {
          nueva.cerrar();
          version++;
        }}
        alCancelar={() => nueva.cerrar()}
      />
    {/snippet}
  </Cargando>
{:else}
  <div class="cabecera">
    <h1>Piezas por arreglar</h1>
    {#if apunta}
      <div class="herramientas">
        <button class="btn primario" type="button" onclick={() => nueva.abrir()}>
          <Icono nombre="plus" tamano={15} />Apuntar una pieza
        </button>
      </div>
    {/if}
  </div>
  <p class="muted">No cuentan en el almacén hasta que se comprueba que funcionan.</p>
  <Cargando promesa={lista}>
    {#snippet children(l)}
      {@const hechas = l.filter(terminada)}
      <ul class="lineas">
        {#each l.filter((r) => !terminada(r)) as r (r.id)}
          <li>
            {@render que(r)}
            <div>
              <span class="chapa {ESTADOS[r.estado].tono}">{ESTADOS[r.estado].nombre}</span>
              {#if r.estado === 'reparando'}
                <div class="muted">{r.proveedor ?? 'La arreglamos nosotros'}</div>
                {#if r.prevista}
                  <div class="muted" class:mal={r.prevista < hoy}>
                    {r.prevista < hoy ? 'Tenía que estar' : 'Estará'} el {fecha(r.prevista)}
                  </div>
                {/if}
              {/if}
              {#if r.coste}<div class="muted">Lleva gastados {euros(r.coste)}</div>{/if}
              {#if noCompensa(r)}
                <div class="mal">Cuesta tanto como {r.cantidad === 1 ? 'una nueva' : 'comprarlas nuevas'}</div>
              {/if}
            </div>
            {#if gestiona && abierta?.id !== r.id}
              <div class="fila">
                {#if r.estado === 'por_reparar'}
                  <button class="btn" type="button" onclick={() => abrir(r, 'enviar')}>Mandar a arreglar</button>
                {/if}
                {#if r.estado === 'reparando'}
                  <button class="btn" type="button" onclick={() => abrir(r, 'arreglada')}>Ya está arreglada</button>
                {/if}
                {#if r.estado === 'por_comprobar'}
                  <button class="btn" type="button" onclick={() => abrir(r, 'comprobar')}>Comprobar</button>
                {/if}
                <button class="btn sutil" type="button" onclick={() => abrir(r, 'tirar')}>No tiene arreglo</button>
              </div>
            {/if}
            {#if abierta?.id === r.id}
              <form onsubmit={(e) => enviar(e, r)}>
                {#if abierta.accion === 'enviar'}
                  <label>
                    Quién la arregla
                    <SelectorProveedor vacio="Nosotros" bind:valor={proveedor_id} />
                  </label>
                  <label class="corta">Cuándo estará <CampoFecha bind:value={prevista} /></label>
                  <label>Algo que haya que saber <input maxlength="300" bind:value={texto} /></label>
                {:else if abierta.accion === 'arreglada'}
                  <label>
                    Qué se le ha hecho
                    <input required maxlength="500" placeholder="Rebobinado, rodamientos nuevos…" bind:value={texto} />
                  </label>
                  <label class="corta">
                    Cuánto ha costado, sin IVA (€)
                    <input type="number" min="0" step="0.01" bind:value={coste} />
                  </label>
                {:else if abierta.accion === 'comprobar'}
                  <label>
                    Cómo se ha comprobado
                    <input required maxlength="500" placeholder="Probada en el banco, medida…" bind:value={texto} />
                  </label>
                  <label class="corta">
                    Cuántas funcionan, de {numero(r.cantidad)}
                    <input type="number" {...cantidadDe(r.unidad, true)} max={r.cantidad} required bind:value={aptas} />
                  </label>
                  {#if aptas}
                    <label>
                      Dónde se guarda{aptas === 1 ? '' : 'n'}
                      <select required bind:value={almacen_id}>
                        <option value={0} disabled>Elige…</option>
                        {#await almacenes then as}
                          {#each as.filter((a) => a.activo) as a (a.id)}<option value={a.id}>{a.nombre}</option>{/each}
                        {/await}
                      </select>
                    </label>
                    <LotesQueEntran control={r.control} cantidad={aptas} nombre={r.codigo} bind:lotes={entran} />
                  {/if}
                  {#if (aptas ?? 0) < r.cantidad}
                    <label>
                      Qué se hace con {r.cantidad === 1 ? 'ella' : 'las que no'}
                      <select bind:value={resto}>
                        <option value="otra_vez">Arreglar otra vez</option>
                        <option value="tirar">Tirar</option>
                      </select>
                    </label>
                  {/if}
                {:else}
                  <label>Por qué no tiene arreglo <input required maxlength="500" bind:value={texto} /></label>
                {/if}
                {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
                <div class="fila">
                  <button
                    class="btn primario"
                    disabled={form.ocupado || (abierta.accion === 'comprobar' && !!aptas && !almacen_id)}
                  >
                    {abierta.accion === 'tirar' ? 'Tirarla' : 'Guardar'}
                  </button>
                  <button class="btn sutil" type="button" onclick={() => (abierta = null)}>Cancelar</button>
                </div>
              </form>
            {/if}
            {@render pasos(r)}
          </li>
        {:else}<li class="muted">No hay ninguna pieza arreglándose.</li>{/each}
      </ul>
      {#if hechas.length}
        <h2>Terminadas</h2>
        <ul class="lineas">
          {#each hechas as r (r.id)}
            <li>
              {@render que(r)}
              <div>
                <span class="chapa {ESTADOS[r.estado].tono}">{ESTADOS[r.estado].nombre}</span>
                {#if r.estado === 'apta'}
                  <div class="muted">
                    {numero(r.aptas ?? 0)} de {numero(r.cantidad)}, en {r.almacen}{r.coste
                      ? `. Costó ${euros(r.coste)}`
                      : ''}
                  </div>
                {/if}
              </div>
              {@render pasos(r)}
            </li>
          {/each}
        </ul>
      {/if}
    {/snippet}
  </Cargando>
{/if}

{#snippet que(r: Reparacion)}
  <div class="que">
    <span>
      {numero(r.cantidad)}
      {r.unidad} de
      <a href={resolve('/almacen/[id]', { id: String(r.repuesto_id) })}>{r.descripcion}</a>
    </span>
    <span class="muted">
      {r.codigo} · {r.que_le_pasa}{r.orden_id ? ' · ' : ''}{#if r.orden_id}<a
          href={resolve('/ordenes/[id]', { id: String(r.orden_id) })}
        >
          {r.orden}
        </a>{/if}
    </span>
  </div>
{/snippet}
{#snippet pasos(r: Reparacion)}
  <details class="pasos">
    <summary>Qué se ha hecho</summary>
    <ul>
      {#each r.pasos as p, i (i)}
        <li>
          {PASOS[p.paso]}{p.texto ? `: ${p.texto}` : ''}
          <span class="muted">{p.usuario ?? ''} · {fechaHora(p.creado)}</span>
        </li>
      {/each}
    </ul>
  </details>
{/snippet}

<style>
  .lineas {
    list-style: none;
    padding: 0;
  }
  .lineas > li {
    display: grid;
    grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr) auto;
    gap: 8px 20px;
    align-items: start;
    padding: 14px 0;
    border-bottom: 1px solid var(--border);
  }
  .que {
    display: grid;
    gap: 2px;
  }
  .pasos {
    grid-column: 1 / -1;
    font-size: 14px;
  }
  .pasos ul {
    margin: 6px 0 0;
    padding-left: 18px;
  }
  .mal {
    color: var(--danger);
  }
  form {
    display: grid;
    grid-column: 1 / -1;
    gap: 12px;
    max-width: 560px;
    padding: 8px 0;
  }
  label {
    display: grid;
    gap: 4px;
  }
  .corta {
    max-width: 240px;
  }
  @media (max-width: 720px) {
    .lineas > li {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
