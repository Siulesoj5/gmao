<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import FormInventario from '#lib/features/almacen/FormInventario.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { descargarCsv, euros, fecha, fechaHora, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Un inventario del almacén: qué se cuenta cada día, cómo va y, al cerrarlo, lo que había. */
  type Inventario = Respuesta<'/api/almacen/inventarios/{id}'>;
  type Jornada = Inventario['jornadas'][number];
  const sesion = leerSesion();
  const id = $derived(Number(page.params.id));
  const params = $derived({ id });
  const gestiona = sesion.puede('almacen.gestionar');
  const cuenta = sesion.puede('almacen.consumir');
  let inv = $state.raw<Inventario | null>(null);
  let informe = $state.raw<Respuesta<'/api/almacen/inventarios/{id}/informe'> | null>(null);
  const leer = async () => {
    const x = await api('GET', '/api/almacen/inventarios/{id}', { params });
    informe = x.estado === 'cerrado' ? await api('GET', '/api/almacen/inventarios/{id}/informe', { params }) : null;
    inv = x;
  };
  const carga = $derived((void id, leer()));
  const almacenes = gestiona
    ? api('GET', '/api/almacen/almacenes').then((l) => l.filter((a) => a.activo))
    : Promise.resolve([]);
  const personas = gestiona ? api('GET', '/api/asignables').catch(() => []) : Promise.resolve([]);

  let abierto = $state<'fechas' | 'copiar' | 'jornada' | number | null>(null);
  let almacen = $state(0);
  let zona = $state('');
  let dia = $state('');
  let quien = $state<number | null>(null);
  let motivo = $state('');
  let soloDiferencias = $state(true);
  const form = new EstadoForm();
  const ESTADOS = {
    sin_empezar: ['Sin empezar', 'gris'],
    contando: ['Contando', 'aviso'],
    hecha: ['Hecha', 'bien'],
  } as const;

  const filas = $derived((informe?.lineas ?? []).filter((l) => !soloDiferencias || l.diferencia !== 0));
  const VISIBLES = 200;

  function editar(j: Jornada | null) {
    form.error = '';
    [zona, dia, quien] = [j?.zona ?? '', j?.dia ?? inv!.desde, j?.responsable_id ?? null];
    almacen = j?.almacen_id ?? almacen;
    abierto = j?.id ?? 'jornada';
  }
  const hecho = async (texto: string) => {
    abierto = null;
    avisos.ok(texto);
    await leer();
  };
  function guardarJornada(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const responsable_id = quien || null;
      if (typeof abierto === 'number')
        await api('PUT', '/api/almacen/inventarios/{id}/jornadas/{jornada}', {
          params: { id, jornada: abierto },
          body: { dia, responsable_id },
        });
      else
        await api('POST', '/api/almacen/inventarios/{id}/jornadas', {
          params,
          body: { almacen_id: almacen, zona: zona.trim(), dia, responsable_id },
        });
      await hecho('Guardado');
    });
  }
  const intentar = async (f: () => Promise<unknown>) => {
    try {
      await f();
    } catch (err) {
      avisos.error(mensajeDeError(err));
    }
  };
  const empezar = (j: Jornada) =>
    intentar(async () => {
      const r = await api('POST', '/api/almacen/inventarios/{id}/jornadas/{jornada}/empezar', {
        params: { id, jornada: j.id },
      });
      await goto(resolve('/almacen/recuentos/[id]', { id: String(r.recuento_id) }));
    });
  const quitar = (j: Jornada) =>
    intentar(async () => {
      await api('DELETE', '/api/almacen/inventarios/{id}/jornadas/{jornada}', { params: { id, jornada: j.id } });
      await hecho('Quitada');
    });
  const borrar = () =>
    intentar(async () => {
      await api('DELETE', '/api/almacen/inventarios/{id}', { params });
      avisos.ok('Borrado');
      await goto(resolve('/almacen/recuentos'), { replace: true });
    });
  function cerrar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/almacen/inventarios/{id}/cerrar', { params, body: { motivo: motivo.trim() } });
      await hecho('Inventario cerrado');
    });
  }
  const descargar = () =>
    descargarCsv(
      `inventario-${inv!.corte}.csv`,
      [
        ...['almacen', 'de_quien', 'codigo', 'descripcion', 'unidad', 'decia_el_programa', 'diferencia', 'habia'],
        ...['precio', 'valor', 'contado'],
      ],
      informe!.lineas.map((l) => [
        ...[l.almacen, l.dueno ?? 'Nuestro', l.codigo, l.descripcion, l.unidad, l.libro, l.diferencia, l.hay],
        ...[l.precio, l.valor, l.diferencia === null ? 'no' : 'sí'],
      ]),
    );
</script>

{#snippet formJornada()}
  <form class="formulario" onsubmit={guardarJornada}>
    {#if abierto === 'jornada'}
      {#await almacenes then l}
        <label>
          Almacén
          <select required bind:value={almacen}>
            <option value={0} disabled>Elige el almacén…</option>
            {#each l as a (a.id)}<option value={a.id}>{a.nombre}</option>{/each}
          </select>
        </label>
      {/await}
      <label>
        Zona, si no se cuenta entero
        <input maxlength="40" placeholder="Todo el almacén" bind:value={zona} />
      </label>
      <p class="muted">
        La zona es cómo empieza el hueco: con «A» se cuentan A-01, A-02 y los demás que empiezan por A.
      </p>
    {/if}
    <label>Qué día <CampoFecha required min={inv?.desde} max={inv?.hasta} bind:value={dia} /></label>
    {#await personas then l}
      <label>
        Quién cuenta
        <select bind:value={quien}>
          <option value={null}>Sin decidir</option>
          {#each l as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
        </select>
      </label>
    {/await}
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <div class="fila">
      <button class="btn primario" disabled={form.ocupado}>Guardar</button>
      <button class="btn sutil" type="button" onclick={() => (abierto = null)}>Cancelar</button>
    </div>
  </form>
{/snippet}

<p><a href={resolve('/almacen/recuentos')}>← Recuentos</a></p>
<Cargando promesa={carga}>
  {#if inv}
    {@const vivo = inv.estado === 'abierto'}
    <h1>{inv.nombre}</h1>
    <p>
      <span class="chapa {vivo ? 'aviso' : 'bien'}">{vivo ? 'Abierto' : 'Cerrado'}</span>
      Se cuenta del {fecha(inv.desde)} al {fecha(inv.hasta)}. El inventario es del <strong>{fecha(inv.corte)}</strong>.
      {#if inv.tolerancia !== null}Hay que explicar las diferencias de más de {euros(inv.tolerancia)}.{/if}
    </p>
    {#if inv.cerrado}
      <p class="muted">
        Cerrado el {fechaHora(inv.cerrado)}{inv.cerrado_por ? ` por ${inv.cerrado_por}` : ''}{inv.motivo
          ? `. «${inv.motivo}»`
          : ''}
      </p>
    {/if}
    {#if gestiona && (abierto === null || typeof abierto === 'number')}
      <div class="fila">
        {#if vivo}
          <button class="btn" type="button" onclick={() => (abierto = 'fechas')}>Cambiar las fechas</button>
          {#if !inv.jornadas.some((j) => j.recuento_id)}
            <button class="btn sutil" type="button" onclick={() => void borrar()}>Borrar</button>
          {/if}
        {/if}
        <button class="btn" type="button" onclick={() => (abierto = 'copiar')}>Copiar para otro año</button>
      </div>
    {/if}
    {#if abierto === 'fechas'}
      <FormInventario de={inv} alGuardar={() => void hecho('Guardado')} alCancelar={() => (abierto = null)} />
    {:else if abierto === 'copiar'}
      <FormInventario
        de={inv}
        copiar
        alGuardar={(n) => {
          abierto = null;
          void goto(resolve('/almacen/inventarios/[id]', { id: String(n) }));
        }}
        alCancelar={() => (abierto = null)}
      />
    {/if}

    {#if informe}
      <section>
        <h2>Lo que había el {fecha(inv.corte)}</h2>
        <div class="tabla-ancha">
          <table>
            <thead>
              <tr>
                <th>De quién es</th><th class="num">Repuestos</th><th class="num">Según el programa</th>
                <th class="num">Faltaba</th><th class="num">Sobraba</th><th class="num">Había</th>
              </tr>
            </thead>
            <tbody>
              {#each informe.duenos as d (d.dueno)}
                <tr>
                  <td>{d.dueno ?? 'Nuestro'}</td>
                  <td class="num">{d.lineas}</td>
                  <td class="num">{euros(d.libro)}</td>
                  <td class="num">{euros(d.falta)}</td>
                  <td class="num">{euros(d.sobra)}</td>
                  <td class="num"><strong>{euros(d.valor)}</strong></td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        <div class="fila">
          <label class="junto"><input type="checkbox" bind:checked={soloDiferencias} /> Solo lo que no coincidía</label>
          <button class="btn" type="button" onclick={descargar}>Descargar todo</button>
        </div>
        {#if filas.length}
          <div class="tabla-ancha">
            <table>
              <thead>
                <tr>
                  <th>Repuesto</th><th>Almacén</th><th class="num">Decía el programa</th><th class="num">Había</th>
                  <th class="num">Valor</th>
                </tr>
              </thead>
              <tbody>
                {#each filas.slice(0, VISIBLES) as l (`${l.almacen_id}/${l.repuesto_id}`)}
                  <tr>
                    <td>
                      <a href={resolve('/almacen/[id]', { id: String(l.repuesto_id) })}>{l.descripcion}</a>
                      <span class="muted">{l.codigo}</span>
                    </td>
                    <td>{l.almacen}</td>
                    <td class="num">{numero(l.libro)} {l.unidad}</td>
                    <td class="num">
                      {#if l.diferencia === null}<span class="chapa gris">Sin contar</span>
                      {:else}{numero(l.hay)} {l.unidad}{/if}
                    </td>
                    <td class="num">{euros(l.valor)}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
          {#if filas.length > VISIBLES}
            <p class="muted">Y {filas.length - VISIBLES} más. Están todos en la descarga.</p>
          {/if}
        {:else}<p class="muted">Todo coincidía.</p>{/if}
      </section>
    {/if}

    <section>
      <h2>Qué se cuenta cada día</h2>
      {#if inv.total}<p>{inv.contadas} de {inv.total} repuestos contados en lo que se ha empezado.</p>{/if}
      <ul>
        {#each inv.jornadas as j (j.id)}
          {@const [texto, tono] = ESTADOS[j.estado]}
          <li>
            <div class="que">
              <strong>{j.almacen}{j.zona ? `, zona ${j.zona}` : ''}</strong>
              <span class="chapa {tono}">{texto}</span>
              {#if j.tarde}<span class="chapa alerta">Va con retraso</span>{/if}
              <span class="muted">
                {fecha(j.dia)}{j.responsable ? ` · ${j.responsable}` : ''}{j.recuento_id
                  ? ` · ${j.contadas} de ${j.total} contados · ${
                      j.diferencias
                        ? `${j.diferencias} no ${j.diferencias === 1 ? 'coincide' : 'coinciden'} (${euros(j.importe)})`
                        : 'todo coincide'
                    }`
                  : ''}
              </span>
            </div>
            <div class="fila">
              {#if j.recuento_id}
                <a class="btn" href={resolve('/almacen/recuentos/[id]', { id: String(j.recuento_id) })}>
                  {j.estado === 'contando' ? 'Seguir contando' : 'Ver'}
                </a>
              {:else if vivo && cuenta && (gestiona || j.responsable_id === sesion.yo?.id)}
                <button class="btn primario" type="button" onclick={() => void empezar(j)}>Empezar a contar</button>
              {/if}
              {#if vivo && gestiona && j.estado !== 'hecha' && abierto === null}
                <button class="btn" type="button" onclick={() => editar(j)}>Cambiar</button>
                {#if !j.recuento_id}
                  <button class="btn sutil" type="button" onclick={() => void quitar(j)}>Quitar</button>
                {/if}
              {/if}
            </div>
            {#if abierto === j.id}{@render formJornada()}{/if}
          </li>
        {:else}<li class="muted">Todavía no hay nada. Añade cada almacén, entero o por zonas.</li>{/each}
      </ul>
      {#if vivo && gestiona}
        {#if abierto === 'jornada'}{@render formJornada()}
        {:else if abierto === null}
          <button class="btn" type="button" onclick={() => editar(null)}>Añadir lo que se cuenta</button>
        {/if}
      {/if}
    </section>

    {#if vivo && gestiona && abierto === null && inv.jornadas_hechas}
      <section>
        <h2>Cerrar el inventario</h2>
        {#if inv.se_puede_cerrar}
          <form class="formulario" onsubmit={cerrar}>
            <p>Se guarda lo que había el {fecha(inv.corte)} y ya no cambia, aunque el almacén se siga moviendo.</p>
            {#if inv.sin_contar || inv.jornadas_hechas < inv.jornadas_total}
              <label>
                {inv.sin_contar
                  ? `${inv.sin_contar === 1 ? 'Queda 1 repuesto' : `Quedan ${inv.sin_contar} repuestos`} sin contar. Por qué se cierra así`
                  : 'Hay días sin hacer. Por qué se cierra así'}
                <input required maxlength="500" bind:value={motivo} />
              </label>
            {/if}
            {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
            <div><button class="btn primario" disabled={form.ocupado}>Cerrar el inventario</button></div>
          </form>
        {:else}
          <p class="muted">Se puede cerrar cuando acabe el {fecha(inv.corte)} y no quede nada a medio contar.</p>
        {/if}
      </section>
    {/if}
  {/if}
</Cargando>

<style>
  section {
    margin-top: 28px;
    min-width: 0;
  }
  ul {
    list-style: none;
    margin: 0 0 14px;
    padding: 0;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 20px;
    justify-content: space-between;
    align-items: center;
    padding: 12px 0;
    border-bottom: 1px solid var(--border);
  }
  .que {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 10px;
    align-items: center;
    min-width: 0;
  }
  .que .muted {
    flex-basis: 100%;
  }
  .fila {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    align-items: center;
    margin: 10px 0;
  }
  li > .fila {
    margin: 0;
  }
  form {
    display: grid;
    gap: 12px;
    width: 100%;
    max-width: 560px;
  }
  form p {
    margin: 0;
  }
  form label {
    display: grid;
    gap: 4px;
    min-width: 0;
  }
  .junto {
    display: flex;
    gap: 8px;
    align-items: center;
  }
</style>
