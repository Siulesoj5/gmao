<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import CabeceraIndicadores from '#lib/features/indicadores/CabeceraIndicadores.svelte';
  import Cuenta from '#lib/features/indicadores/Cuenta.svelte';
  import * as propios from '#lib/features/indicadores/propios.ts';
  import type { Datos, Nivel, Propio, Receta, Sentido } from '#lib/features/indicadores/propios.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { descargarJson, fecha } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Los indicadores que se ha hecho la organización: se escribe la cuenta, se prueba con los datos y se publica. */
  const yo = leerSesion().yo?.id;
  let version = $state(0);
  const datos = $derived((void version, api('GET', '/api/indicadores/propios')));
  const form = new EstadoForm();

  const vacio = (): Receta & { responsable_id: number; revisor_id: number } => ({
    ...{ nombre: '', para_que: '', sentido: 'sube', decimales: 1, nivel: 'tactico', formula: '', porcentaje: false },
    ...{ responsable_id: 0, revisor_id: 0 },
  });
  /** null: se ve la lista; 0: uno nuevo. */
  let editando = $state<number | null>(null);
  let motivo = $state('');
  let f = $state(vacio());
  let cuentaDeAntes = '';
  let traidos = $state.raw<{ receta: Receta; fallo: string }[] | null>(null);
  let elegidos = $state<boolean[]>([]);

  const abierta = (x: Propio) => x.versiones.find((v) => v.estado !== 'publicada');
  const publicada = (x: Propio) => x.versiones.find((v) => v.estado === 'publicada');

  function abrir(x: Propio | null) {
    form.error = '';
    motivo = '';
    editando = x?.id ?? 0;
    const v = x?.versiones[0];
    f = x
      ? {
          ...{ nombre: x.nombre, para_que: x.para_que, sentido: x.sentido, decimales: x.decimales, nivel: x.nivel },
          ...{ formula: v?.formula ?? '', porcentaje: v?.porcentaje ?? false },
          ...{ responsable_id: x.responsable_id ?? 0, revisor_id: x.revisor_id ?? 0 },
        }
      : vacio();
    cuentaDeAntes = `${f.formula}|${f.porcentaje}`;
  }
  const cambiaCuenta = $derived(editando !== 0 && `${f.formula}|${f.porcentaje}` !== cuentaDeAntes);

  function partirDe(d: Datos, nombre: string) {
    const b = d.bases.find((x) => x.nombre === nombre);
    if (!b) return;
    const { formula, porcentaje, sentido, decimales, nivel } = b;
    f = { ...f, formula, porcentaje, sentido, decimales, nivel };
  }

  const ficha = () => ({
    ...{ nombre: f.nombre, para_que: f.para_que, sentido: f.sentido, decimales: f.decimales, nivel: f.nivel },
    ...{ responsable_id: f.responsable_id || null, revisor_id: f.revisor_id || null },
  });
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const { formula, porcentaje } = f;
      if (!editando) await api('POST', '/api/indicadores/propios', { body: { ...ficha(), formula, porcentaje } });
      else {
        const params = { id: editando };
        // Primero la cuenta: si no vale, no se cambia nada.
        if (cambiaCuenta)
          await api('PUT', '/api/indicadores/propios/{id}/formula', { params, body: { formula, porcentaje, motivo } });
        await api('PUT', '/api/indicadores/propios/{id}', { params, body: ficha() });
      }
      avisos.ok(editando && !cambiaCuenta ? 'Guardado' : 'Guardado sin publicar');
      editando = null;
      version++;
    });
  }
  type Accion = 'enviar' | 'devolver' | 'publicar' | 'descartar' | 'retirar' | 'recuperar';
  let pidiendo = $state<{ id: number; accion: 'devolver' | 'retirar' } | null>(null);
  const HECHO: Record<Accion, string> = {
    ...{ enviar: 'Mandado a revisar', devolver: 'Devuelto', publicar: 'Publicado' },
    ...{ descartar: 'Borrado', retirar: 'Retirado', recuperar: 'Recuperado' },
  };
  function hacer(id: number, accion: Accion) {
    void form.run(async () => {
      await api('POST', '/api/indicadores/propios/{id}/estado', { params: { id }, body: { accion, motivo } });
      avisos.ok(HECHO[accion]);
      pidiendo = null;
      motivo = '';
      version++;
    });
  }

  function traer(e: Event & { currentTarget: HTMLInputElement }, d: Datos) {
    const archivo = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    if (!archivo) return;
    void form.run(async () => {
      const recetas = propios.deArchivo(await archivo.text());
      if (!recetas.length) throw new Error('El archivo no tiene ningún indicador');
      const hoy = new Date().toISOString().slice(0, 10);
      const lista = [];
      for (const receta of recetas) {
        const { formula, porcentaje } = receta;
        const fallo = !receta.nombre.trim()
          ? 'No tiene nombre'
          : await api('POST', '/api/indicadores/propios/probar', {
              body: { formula, porcentaje, desde: hoy, hasta: hoy },
            }).then(
              () => '',
              (x: unknown) => (x instanceof Error ? x.message : 'No se entiende'),
            );
        lista.push({ receta, fallo });
      }
      traidos = lista;
      elegidos = lista.map((x) => !x.fallo && !d.lista.some((y) => y.nombre === x.receta.nombre));
    });
  }
  function meter() {
    void form.run(async () => {
      const lista = (traidos ?? []).filter((_, i) => elegidos[i]);
      for (const { receta } of lista) await api('POST', '/api/indicadores/propios', { body: receta });
      avisos.ok(lista.length === 1 ? 'Añadido sin publicar' : `${lista.length} añadidos sin publicar`);
      traidos = null;
      version++;
    });
  }
</script>

<CabeceraIndicadores actual="propios" />

<Cargando promesa={datos}>
  {#snippet children(d)}
    {#if editando !== null}
      <form class="editor" onsubmit={guardar}>
        <h2>{editando ? 'Cambiar el indicador' : 'Nuevo indicador'}</h2>
        <div class="rejilla">
          <label>Nombre <input required maxlength="120" bind:value={f.nombre} /></label>
          {#if !editando}
            <label>
              Partir de uno del programa
              <select value="" onchange={(e) => partirDe(d, e.currentTarget.value)}>
                <option value="">De cero</option>
                {#each d.bases as b (b.nombre)}<option>{b.nombre}</option>{/each}
              </select>
            </label>
          {/if}
        </div>
        <Cuenta cifras={d.cifras} decimales={f.decimales} bind:formula={f.formula} bind:porcentaje={f.porcentaje} />
        {#if cambiaCuenta}
          <label>Qué cambia en la cuenta <input required maxlength="300" bind:value={motivo} /></label>
        {/if}
        <div class="rejilla">
          <label>
            Cómo va mejor
            <select bind:value={f.sentido}>
              {#each Object.entries(propios.SENTIDOS) as [v, n] (v)}<option value={v as Sentido}>{n}</option>{/each}
            </select>
          </label>
          <label>
            Sobre todo es para
            <select bind:value={f.nivel}>
              {#each Object.entries(propios.NIVELES) as [v, n] (v)}<option value={v as Nivel}>{n}</option>{/each}
            </select>
          </label>
          <label>Decimales <input type="number" required min="0" max="4" bind:value={f.decimales} /></label>
          <label>
            Quién lo lleva
            <select bind:value={f.responsable_id}>
              <option value={0}>Nadie en concreto</option>
              {#each d.personas as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
            </select>
          </label>
          <label>
            Quién lo revisa antes de publicarlo
            <select bind:value={f.revisor_id}>
              <option value={0}>No hace falta</option>
              {#each d.personas as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
            </select>
          </label>
        </div>
        <label>Para qué sirve y a quién <textarea rows="2" maxlength="500" bind:value={f.para_que}></textarea></label>
        {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
        <div class="fila">
          <button class="btn primario" disabled={form.ocupado}>Guardar</button>
          <button class="btn sutil" type="button" onclick={() => (editando = null)}>Cancelar</button>
        </div>
      </form>
    {:else if traidos}
      <h2>Lo que trae el archivo</h2>
      <p class="muted">Entran sin publicar: los ves, los pruebas y los publicas tú.</p>
      {#each traidos as x, i (i)}
        <label class="traido">
          <input type="checkbox" disabled={!!x.fallo} bind:checked={elegidos[i]} />
          <span>
            <strong>{x.receta.nombre || 'Sin nombre'}</strong> <code>{x.receta.formula}</code>
            {#if x.fallo}<span class="error">{x.fallo}</span>
            {:else if d.lista.some((y) => y.nombre === x.receta.nombre)}
              <span class="chapa aviso">Ya tienes uno que se llama así</span>
            {/if}
          </span>
        </label>
      {/each}
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      <div class="fila">
        <button class="btn primario" type="button" disabled={form.ocupado || !elegidos.some(Boolean)} onclick={meter}>
          Añadir los marcados
        </button>
        <button class="btn sutil" type="button" onclick={() => (traidos = null)}>Cancelar</button>
      </div>
    {:else}
      <p class="muted">
        Haz tus indicadores con las cifras que ya saca el programa. Al publicarlos salen con
        <a href={resolve('/indicadores/catalogo')}>todos los demás</a>, y se les puede poner un objetivo.
      </p>
      <div class="fila">
        {#if d.puede_cambiar}
          <button class="btn primario" type="button" onclick={() => abrir(null)}>Nuevo indicador</button>
          <label class="btn">
            Traer de un archivo
            <input type="file" accept="application/json,.json" hidden onchange={(e) => traer(e, d)} />
          </label>
        {/if}
        {#if d.lista.some((x) => publicada(x) && !x.retirado)}
          <button
            class="btn"
            type="button"
            onclick={() => descargarJson('indicadores.json', propios.aArchivo(d.lista))}
          >
            Descargar
          </button>
        {/if}
      </div>
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      {#each d.lista as x (x.id)}
        {@const va = publicada(x)}
        {@const nueva = abierta(x)}
        <article>
          <h3>
            {x.nombre}
            {#if x.retirado}<span class="chapa gris">Retirado</span>
            {:else if va}<span class="chapa bien">Publicado</span>{/if}
            {#if nueva && !x.retirado}
              <span class="chapa {propios.ESTADOS[nueva.estado].tono}">
                {va ? 'Otra cuenta: ' : ''}{propios.ESTADOS[nueva.estado].nombre.toLowerCase()}
              </span>
            {/if}
          </h3>
          {#if x.para_que}<p>{x.para_que}</p>{/if}
          {#if va}<p>{va.legible}</p>{/if}
          {#if nueva}
            <p>{va ? `La que no está publicada: ${nueva.legible}. ${nueva.motivo}` : nueva.legible}</p>
          {/if}
          <p class="muted">
            {[
              propios.SENTIDOS[x.sentido],
              x.responsable && `lo lleva ${x.responsable}`,
              x.revisor && `lo revisa ${x.revisor}`,
              x.retirado && `retirado el ${fecha(x.retirado.slice(0, 10))}: ${x.retirado_motivo}`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {#if x.versiones.filter((v) => v.estado === 'publicada').length > 1}
            <details>
              <summary>Las cuentas que ha tenido</summary>
              <ul>
                {#each x.versiones.filter((v) => v.publicada) as v (v.version)}
                  <li>
                    {v.legible}
                    <span class="muted">
                      Desde el {fecha(v.publicada!.slice(0, 10))}{v.publicada_por ? `, ${v.publicada_por}` : ''}: {v.motivo}
                    </span>
                  </li>
                {/each}
              </ul>
            </details>
          {/if}
          {#if d.puede_cambiar}
            {#if pidiendo?.id === x.id}
              <form
                class="fila"
                onsubmit={(e) => {
                  e.preventDefault();
                  hacer(x.id, pidiendo!.accion);
                }}
              >
                <input required maxlength="300" placeholder="Por qué" aria-label="Por qué" bind:value={motivo} />
                <button class="btn primario" disabled={form.ocupado}>
                  {pidiendo.accion === 'retirar' ? 'Retirar' : 'Devolver'}
                </button>
                <button class="btn sutil" type="button" onclick={() => (pidiendo = null)}>Cancelar</button>
              </form>
            {:else if x.retirado}
              <div class="fila">
                <button class="btn" disabled={form.ocupado} onclick={() => hacer(x.id, 'recuperar')}>Recuperar</button>
              </div>
            {:else}
              <div class="fila">
                {#if nueva && (!x.revisor_id || x.revisor_id === yo)}
                  <button class="btn primario" disabled={form.ocupado} onclick={() => hacer(x.id, 'publicar')}>
                    Publicar
                  </button>
                  {#if nueva.estado === 'en_revision'}
                    <button class="btn" onclick={() => (pidiendo = { id: x.id, accion: 'devolver' })}>Devolver</button>
                  {/if}
                {:else if nueva?.estado === 'borrador'}
                  <button class="btn primario" disabled={form.ocupado} onclick={() => hacer(x.id, 'enviar')}>
                    Mandar a revisar
                  </button>
                {/if}
                <button class="btn" onclick={() => abrir(x)}>Cambiar</button>
                {#if nueva}
                  <button class="btn sutil" disabled={form.ocupado} onclick={() => hacer(x.id, 'descartar')}>
                    {va ? 'Descartar la nueva' : 'Borrar'}
                  </button>
                {/if}
                {#if va}
                  <button class="btn sutil" onclick={() => (pidiendo = { id: x.id, accion: 'retirar' })}>
                    Retirar
                  </button>
                {/if}
              </div>
            {/if}
          {/if}
        </article>
      {:else}
        <p class="muted">Todavía no hay ninguno.</p>
      {/each}
    {/if}
  {/snippet}
</Cargando>

<style>
  .editor {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 16px;
    max-width: 860px;
  }
  .editor h2 {
    margin: 0;
  }
  .rejilla {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
    gap: 12px;
  }
  .editor label {
    display: grid;
    gap: 4px;
    align-content: start;
  }
  .editor input,
  .editor select,
  .editor textarea {
    width: 100%;
    min-width: 0;
  }
  article {
    display: grid;
    gap: 6px;
    max-width: 860px;
    padding: 16px 0;
    border-bottom: 1px solid var(--border);
  }
  article h3,
  article p {
    margin: 0;
  }
  .traido {
    display: flex;
    gap: 10px;
    align-items: start;
    padding: 8px 0;
  }
  code {
    overflow-wrap: anywhere;
  }
</style>
