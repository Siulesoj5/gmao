<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import { type Articulo, CAUSAS, type Datos, estadoPermiso, loQueDeja } from '#lib/features/almacen/ajeno.ts';
  import Consigna from '#lib/features/almacen/Consigna.svelte';
  import ElegirLote from '#lib/features/almacen/ElegirLote.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros, fecha, fechaLocal, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Lo que se guarda aquí y es de otra empresa: cuánto hay, cuánto deja gastar su dueño y hasta cuándo, y los cambios de
   * dueño. Lo de terceros no sale del almacén sin permiso; lo que está en consigna, sí.
   */
  const gestiona = leerSesion().puede('almacen.gestionar');
  let version = $state(0);
  const datos = $derived.by(() => {
    void version;
    return api('GET', '/api/almacen/ajeno');
  });
  const almacenes = gestiona ? api('GET', '/api/almacen/almacenes') : Promise.resolve([]);
  const maquinas = gestiona ? api('GET', '/api/activos').catch(() => []) : Promise.resolve([]);
  const contratos = gestiona ? api('GET', '/api/coberturas').catch(() => []) : Promise.resolve([]);
  const form = new EstadoForm();

  type Almacen = Datos['almacenes'][number];
  const nuevoPermiso = () => ({
    ...{ repuesto_id: 0, activo_id: 0, cobertura_id: 0, cantidad: null as number | null },
    ...{ desde: fechaLocal(), hasta: '', documento: '', condiciones: '' },
  });
  let permitiendo = $state(0);
  let p = $state(nuevoPermiso());
  function permitir(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/almacen/ajeno/permisos', {
        body: {
          ...{ almacen_id: permitiendo, desde: p.desde, hasta: p.hasta || null, documento: p.documento },
          ...{ repuesto_id: p.repuesto_id || null, activo_id: p.activo_id || null, condiciones: p.condiciones },
          ...{ cobertura_id: p.cobertura_id || null, cantidad: p.repuesto_id ? p.cantidad : null },
        },
      });
      avisos.ok('Permiso apuntado');
      permitiendo = 0;
      version++;
    });
  }
  let retirando = $state(0);
  let motivo = $state('');
  function retirar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/almacen/ajeno/permisos/{id}/retirar', { params: { id: retirando }, body: { motivo } });
      avisos.ok('Permiso retirado');
      retirando = 0;
      version++;
    });
  }
  let cambiando = $state.raw<{ de: Almacen; x: Articulo } | null>(null);
  const nuevoCambio = (cantidad: number) => ({
    ...{ a_id: 0, cantidad: cantidad as number | null, precio: null as number | null },
    ...{ causa: 'compra' as keyof typeof CAUSAS, documento: '', notas: '', sitio_motivo: '' },
  });
  let k = $state(nuevoCambio(1));
  let lote_id = $state<number | null>(null);
  function cambiar(e: SubmitEvent) {
    e.preventDefault();
    const q = cambiando;
    if (!q) return;
    void form.run(async () => {
      const { cantidad, precio, ...resto } = $state.snapshot(k);
      await api('POST', '/api/almacen/ajeno/cambios', {
        body: { ...resto, repuesto_id: q.x.id, de_id: q.de.id, cantidad: cantidad ?? 0, precio: precio ?? 0, lote_id },
      });
      avisos.ok('Cambiado de dueño');
      cambiando = null;
      version++;
    });
  }
</script>

<h1>Material de otros</h1>
<p class="muted">
  Lo que se guarda aquí y es de otra empresa. Lo de terceros solo se puede gastar si su dueño da permiso. Lo que está en
  consigna se puede gastar siempre y se paga al usarlo.
</p>
<Cargando promesa={datos}>
  {#snippet children(d)}
    {#each d.almacenes as al (al.id)}
      <section>
        <div class="cabecera">
          <h2>{al.nombre} <span class="muted">{al.propietario ?? ''}</span></h2>
          <span class="chapa {al.tipo === 'consigna' ? '' : 'violeta'}">
            {al.tipo === 'consigna' ? 'En consigna' : 'De terceros'}
          </span>
        </div>
        {#if al.articulos.length}
          <ul>
            {#each al.articulos as x (x.id)}
              <li>
                <div class="fila">
                  <span class="que">
                    <a href={resolve('/almacen/[id]', { id: String(x.id) })}>{x.codigo}</a>
                    <span class="muted">{x.descripcion}</span>
                  </span>
                  <b>{numero(x.cantidad)} {x.unidad}</b>
                  <span class="chapa {x.permiso === 'falta' || x.dejan === 0 ? 'aviso' : 'bien'}">{loQueDeja(x)}</span>
                  {#if gestiona}
                    <button
                      class="btn sutil"
                      type="button"
                      aria-label="Cambiar de dueño {x.codigo}"
                      onclick={() => {
                        cambiando = { de: al, x };
                        k = nuevoCambio(x.cantidad);
                        lote_id = null;
                        form.error = '';
                      }}
                    >
                      Cambiar de dueño
                    </button>
                  {/if}
                </div>
                {#if cambiando?.x.id === x.id && cambiando.de.id === al.id}
                  <form class="rejilla-corta" onsubmit={cambiar}>
                    <label>
                      <span>Pasa al almacén</span>
                      <select required bind:value={k.a_id}>
                        <option value={0} disabled>Elige</option>
                        {#await almacenes then lista}
                          {#each lista.filter((z) => z.activo && z.propietario_id !== al.propietario_id) as z (z.id)}
                            <option value={z.id}>{z.nombre} ({z.propietario ?? 'nuestro'})</option>
                          {/each}
                        {/await}
                      </select>
                    </label>
                    <label>
                      <span>Cuánto ({x.unidad})</span>
                      <input type="number" min="0.001" max={x.cantidad} step="any" required bind:value={k.cantidad} />
                    </label>
                    <label>
                      <span>Precio de cada uno (€)</span>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        required
                        placeholder="0 si no se paga"
                        bind:value={k.precio}
                      />
                    </label>
                    <label>
                      <span>Por qué</span>
                      <select bind:value={k.causa}>
                        {#each Object.entries(CAUSAS) as [v, n] (v)}<option value={v}>{n}</option>{/each}
                      </select>
                    </label>
                    {#if x.control !== 'no'}<ElegirLote repuestoId={x.id} almacenId={al.id} bind:lote_id />{/if}
                    <label>
                      <span>Documento</span>
                      <input
                        required
                        maxlength="200"
                        placeholder="Factura, albarán, correo…"
                        bind:value={k.documento}
                      />
                    </label>
                    <label>
                      <span>Notas</span>
                      <input maxlength="300" bind:value={k.notas} />
                    </label>
                    {#if form.error}
                      <label>
                        <span>Si el almacén no es el adecuado, por qué va ahí</span>
                        <input maxlength="200" bind:value={k.sitio_motivo} />
                      </label>
                      <p class="error ancha" role="alert">{form.error}</p>
                    {/if}
                    <div class="fila ancha">
                      <button class="btn primario" disabled={form.ocupado || !k.a_id}>Cambiar de dueño</button>
                      <button class="btn" type="button" onclick={() => (cambiando = null)}>Cancelar</button>
                    </div>
                  </form>
                {/if}
              </li>
            {/each}
          </ul>
        {:else}<p class="muted">Ahora no hay nada.</p>{/if}

        {#if al.tipo === 'terceros'}
          {@const suyos = d.permisos.filter((q) => q.almacen_id === al.id)}
          {#if suyos.length}
            <h3>Permisos</h3>
            <ul>
              {#each suyos as q (q.id)}
                {@const e = estadoPermiso(q, d.hoy)}
                <li>
                  <div class="fila">
                    <span class="que">
                      <b>{q.repuesto ?? 'Todo lo que hay'}</b>{q.maquina ? `, solo para ${q.maquina}` : ''}:
                      {q.cantidad === null
                        ? `sin tope, gastados ${numero(q.usado)}`
                        : `${numero(q.usado)} gastados de ${numero(q.cantidad)}`}.
                      {q.hasta ? `Hasta el ${fecha(q.hasta)}.` : 'Sin fecha de fin.'}
                    </span>
                    <span class="chapa {e.tono}">{e.texto}</span>
                    {#if gestiona && !q.retirado}
                      <button class="btn sutil" type="button" onclick={() => ((retirando = q.id), (motivo = ''))}>
                        Retirar
                      </button>
                    {/if}
                  </div>
                  <small class="muted">
                    {[q.documento, q.contrato && `Contrato: ${q.contrato}`, q.condiciones, q.usuario, q.motivo]
                      .filter(Boolean)
                      .join(' · ')}
                  </small>
                  {#if retirando === q.id}
                    <form class="fila" onsubmit={retirar}>
                      <input aria-label="Por qué" placeholder="Por qué deja de valer" required bind:value={motivo} />
                      <button class="btn" disabled={form.ocupado}>Retirar el permiso</button>
                      <button class="btn sutil" type="button" onclick={() => (retirando = 0)}>Cancelar</button>
                    </form>
                  {/if}
                </li>
              {/each}
            </ul>
          {/if}
          {#if permitiendo === al.id}
            <form class="rejilla-corta" onsubmit={permitir}>
              <label>
                <span>Qué se puede gastar</span>
                <select bind:value={p.repuesto_id}>
                  <option value={0}>Todo lo que hay</option>
                  {#each al.articulos as x (x.id)}<option value={x.id}>{x.codigo} · {x.descripcion}</option>{/each}
                </select>
              </label>
              {#if p.repuesto_id}
                <label>
                  <span>Cuánto, como mucho</span>
                  <input type="number" min="0.001" step="any" placeholder="Sin tope" bind:value={p.cantidad} />
                </label>
              {/if}
              <label>
                <span>En qué máquina</span>
                <select bind:value={p.activo_id}>
                  <option value={0}>En cualquiera</option>
                  {#await maquinas then lista}
                    {#each lista as m (m.id)}<option value={m.id}>{m.codigo} · {m.nombre}</option>{/each}
                  {/await}
                </select>
              </label>
              <label><span>Desde</span><CampoFecha required bind:value={p.desde} /></label>
              <label><span>Hasta</span><CampoFecha min={p.desde} bind:value={p.hasta} /></label>
              {#await contratos then lista}
                {@const con = lista.filter((z) => z.proveedor_id === al.propietario_id)}
                {#if con.length}
                  <label>
                    <span>Contrato</span>
                    <select bind:value={p.cobertura_id}>
                      <option value={0}>Ninguno</option>
                      {#each con as z (z.id)}<option value={z.id}>{z.titulo}</option>{/each}
                    </select>
                  </label>
                {/if}
              {/await}
              <label>
                <span>Dónde lo dicen</span>
                <input
                  required
                  maxlength="200"
                  placeholder="Correo del 3 de enero, acuerdo…"
                  bind:value={p.documento}
                />
              </label>
              <label>
                <span>Condiciones</span>
                <input maxlength="500" placeholder="Reponerlo en un mes, avisar antes…" bind:value={p.condiciones} />
              </label>
              {#if form.error}<p class="error ancha" role="alert">{form.error}</p>{/if}
              <div class="fila ancha">
                <button class="btn primario" disabled={form.ocupado}>Guardar el permiso</button>
                <button class="btn" type="button" onclick={() => (permitiendo = 0)}>Cancelar</button>
              </div>
            </form>
          {:else if gestiona}
            <button
              class="btn"
              type="button"
              onclick={() => {
                permitiendo = al.id;
                p = nuevoPermiso();
                form.error = '';
              }}
            >
              Apuntar un permiso
            </button>
          {/if}
        {/if}
      </section>
    {:else}
      <p>No se guarda nada de otras empresas. Los almacenes de terceros y en consigna se ponen en Maestros.</p>
    {/each}
    <Consigna {gestiona} />
    {#if d.cambios.length}
      <h2>Ha cambiado de dueño</h2>
      <ul>
        {#each d.cambios as x (x.id)}
          <li>
            <a href={resolve('/almacen/[id]', { id: String(x.repuesto_id) })}>{x.codigo}</a>: {numero(x.cantidad)}
            {x.unidad}, de {x.de ?? 'nosotros'} a {x.a ?? 'nosotros'}, a {euros(x.precio)}
            <small class="muted">
              {[CAUSAS[x.causa], x.documento, x.notas, x.usuario, fecha(x.creado)].filter(Boolean).join(' · ')}
            </small>
          </li>
        {/each}
      </ul>
    {/if}
  {/snippet}
</Cargando>

<style>
  section {
    margin-bottom: 28px;
  }
  ul {
    list-style: none;
    margin: 0 0 12px;
    padding: 0;
  }
  li {
    padding: 10px 0;
    border-bottom: 1px solid var(--border);
  }
  li .fila {
    flex-wrap: wrap;
  }
  .que {
    flex: 1 1 220px;
  }
  small {
    display: block;
  }
  li form input {
    flex: 1 1 180px;
    min-width: 0;
  }
  .rejilla-corta {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
    gap: 10px;
    margin: 12px 0;
  }
  .rejilla-corta label {
    display: grid;
    gap: 4px;
    align-content: start;
    min-width: 0;
  }
  .rejilla-corta label > :global(:not(span)) {
    width: 100%;
    min-width: 0;
  }
  .cabecera {
    align-items: center;
  }
  .cabecera h2 {
    margin: 0;
  }
  .ancha {
    grid-column: 1 / -1;
  }
</style>
