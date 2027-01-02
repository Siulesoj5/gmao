<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { diaCorto } from '#lib/features/ordenes/lista.ts';
  import { condicionEnTexto } from '#lib/features/ordenes/pasos.ts';
  import FormGama from '#lib/features/preventivo/FormGama.svelte';
  import { frecuenciaTexto } from '#lib/features/preventivo/planes.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Hoja de trabajo de una gama, que se lee como un documento: los pasos (los de medida con su rango) y los repuestos
   * a la izquierda; sus propiedades y los planes que la usan a la derecha. Se imprime para llevarla al taller.
   */
  const sesion = leerSesion();
  const gestiona = sesion.puede('preventivo.gestionar');
  const id = Number(page.params.id);
  let version = $state(0);
  let editando = $state(false);
  const gama = $derived.by(() => {
    void version;
    return api('GET', '/api/gamas/{id}', { params: { id } });
  });
  const planes = api('GET', '/api/planes')
    .then((l) => l.filter((p) => p.gama_id === id))
    .catch(() => []);
  let especialidades = $state<Record<string, string>>({});
  void api('GET', '/api/maestros/{lista}', { params: { lista: 'especialidades' } })
    .then((m) => (especialidades = Object.fromEntries(m.filas.map((f) => [f.codigo, f.nombre]))))
    .catch(() => {});

  type Gama = Awaited<typeof gama>;
  /** «0 – 0,02 mm», «≤ 55 °C», «≥ 5,5 bar». */
  function rango(t: Gama['tareas'][number]): string {
    return [limites(t), t.exige_aparato ? 'diciendo con qué aparato' : ''].filter(Boolean).join(', ');
  }
  function limites(t: Pick<Gama['tareas'][number], 'unidad' | 'minimo' | 'maximo'>): string {
    const u = t.unidad ? ` ${t.unidad}` : '';
    if (t.minimo !== null && t.maximo !== null) return `${numero(t.minimo)} – ${numero(t.maximo)}${u}`;
    if (t.maximo !== null) return `≤ ${numero(t.maximo)}${u}`;
    if (t.minimo !== null) return `≥ ${numero(t.minimo)}${u}`;
    return t.unidad;
  }

  /** «Solo si en el paso 2 sale «Mal» · Pide foto». */
  const notas = (t: Gama['tareas'][number]) =>
    [
      condicionEnTexto(t),
      t.exige_foto && 'Pide una foto',
      t.firma_otro && 'No lo firma quien hace el trabajo',
      t.opcional && 'Se puede terminar sin hacerlo',
    ]
      .filter(Boolean)
      .join(' · ');

  /** Una copia de la gama, para hacer otra parecida sin empezar de cero. */
  async function duplicar(g: Gama) {
    try {
      const r = await api('POST', '/api/gamas', {
        body: {
          codigo: `${g.codigo.slice(0, 17)}-C`,
          nombre: `${g.nombre.slice(0, 150)} (copia)`,
          descripcion: g.descripcion,
          horas_estimadas: g.horas_estimadas,
          especialidad: g.especialidad,
          activo: true,
          tareas: g.tareas,
          repuestos: g.repuestos.map((x) => ({ repuesto_id: x.repuesto_id, cantidad: x.cantidad })),
        },
      });
      avisos.ok('Gama duplicada: cambia el código y el nombre');
      await goto(resolve('/procedimientos/[id]', { id: String(r.id) }));
    } catch (e) {
      avisos.error(e instanceof Error ? e.message : 'No se ha podido duplicar');
    }
  }
</script>

<Cargando promesa={gama}>
  {#snippet children(g)}
    {@const medidas = g.tareas.filter((t) => t.tipo === 'medida').length}
    <nav class="migas no-imprimir" aria-label="Dónde estás">
      <a href={resolve('/procedimientos')}><Icono nombre="list-checks" tamano={15} />Gamas de trabajo</a>
      {#if g.especialidad}
        <Icono nombre="chevron-right" tamano={14} />
        <span>{especialidades[g.especialidad] ?? g.especialidad}</span>
      {/if}
    </nav>

    {#if editando}
      <FormGama
        {id}
        alGuardar={() => {
          editando = false;
          version++;
        }}
        alCancelar={() => (editando = false)}
      />
    {:else}
      <div class="documento">
        <article>
          <div class="doc-titulo">
            <h1>{g.nombre}</h1>
            <span class="fila no-imprimir">
              {#if gestiona}
                <button class="btn" type="button" onclick={() => duplicar(g)}>
                  <Icono nombre="copy" tamano={15} />Duplicar
                </button>
              {/if}
              <button class="btn" type="button" onclick={() => window.print()}>
                <Icono nombre="printer" tamano={15} />Imprimir hoja
              </button>
              {#if gestiona}
                <button class="btn" type="button" onclick={() => (editando = true)}>
                  <Icono nombre="pencil" tamano={15} />Editar
                </button>
              {/if}
            </span>
          </div>
          {#if g.descripcion}<p class="doc-entradilla">{g.descripcion}</p>{:else}<p class="doc-entradilla"></p>{/if}

          <h2 class="doc-seccion">
            <Icono nombre="list-checks" tamano={17} />Pasos
            <span class="n">{g.tareas.length}{medidas ? ` · ${medidas} con medida` : ''}</span>
          </h2>
          <ol class="pasos">
            {#each g.tareas as t, i (i)}
              {#if t.apartado !== (g.tareas[i - 1]?.apartado ?? '')}<li class="apartado">
                  {t.apartado || 'Lo demás'}
                </li>{/if}
              <li>
                <span class="casilla" aria-hidden="true"></span>
                <span class="texto">
                  {i + 1}. {t.texto}
                  {#if t.ayuda}<span class="nota ayuda">{t.ayuda}</span>{/if}
                  {#if notas(t)}<span class="nota">{notas(t)}</span>{/if}
                </span>
                {#if t.tipo === 'medida'}
                  <span class="medida"><Icono nombre="ruler" tamano={14} />medida</span>
                  <span class="rango">{rango(t) || '—'}</span>
                {:else if t.tipo === 'opcion'}
                  <span class="lista-opciones">{t.opciones.map((o) => o.texto).join(' / ')}</span>
                {:else if t.tipo !== 'check' && t.tipo !== 'tabla'}
                  <span class="escribir">
                    {{ fecha: 'Fecha', texto: 'Se escribe', archivo: 'Archivo', firma: 'Firma' }[t.tipo]}
                  </span>
                {/if}
                {#if t.tabla}
                  <div class="tabla-ancha rellenar">
                    <table>
                      <thead>
                        <tr>
                          <th>{t.tabla.puntos.length ? 'Punto' : 'De qué'}</th>
                          {#each t.tabla.columnas as c (c.id)}
                            <th>
                              {c.texto}
                              {#if limites(c)}<span class="nota">{limites(c)}</span>{/if}
                            </th>
                          {/each}
                        </tr>
                      </thead>
                      <tbody>
                        {#each t.tabla.puntos.length ? t.tabla.puntos : [1, 2, 3].map( (id) => ({ id, texto: '' }) ) as p (p.id)}
                          <tr>
                            <td>{p.texto}&nbsp;</td>
                            {#each t.tabla.columnas as c (c.id)}<td></td>{/each}
                          </tr>
                        {/each}
                      </tbody>
                    </table>
                  </div>
                {/if}
              </li>
            {:else}
              <li class="muted">Esta gama no tiene pasos todavía.</li>
            {/each}
          </ol>

          <h2 class="doc-seccion">
            <Icono nombre="repuestos" tamano={17} />Repuestos y consumibles <span class="n">{g.repuestos.length}</span>
          </h2>
          {#if g.repuestos.length}
            <table class="lineas">
              <tbody>
                {#each g.repuestos as r (r.repuesto_id)}
                  <tr>
                    <td>{r.descripcion}</td>
                    <td class="codigo">{r.codigo}</td>
                    <td class="num">{numero(r.cantidad)} {r.unidad}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          {:else}
            <p class="muted">No lleva repuestos.</p>
          {/if}
        </article>

        <aside>
          <dl class="propiedades">
            <div>
              <dt><Icono nombre="hash" tamano={15} />Código</dt>
              <dd>{g.codigo}</dd>
            </div>
            <div>
              <dt><Icono nombre="wrench" tamano={15} />Especialidad</dt>
              <dd>
                {#if g.especialidad}<span class="chapa">{especialidades[g.especialidad] ?? g.especialidad}</span>
                {:else}<span class="muted">Cualquiera</span>{/if}
              </dd>
            </div>
            <div>
              <dt><Icono nombre="clock" tamano={15} />Horas previstas</dt>
              <dd>{g.horas_estimadas === null ? '—' : `${numero(g.horas_estimadas)} h`}</dd>
            </div>
            <div>
              <dt><Icono nombre="toggle-right" tamano={15} />Estado</dt>
              <dd>
                {#if g.activo}<span class="chapa bien">En uso</span>{:else}<span class="chapa gris">De baja</span>{/if}
              </dd>
            </div>
          </dl>

          {#await planes then lista}
            <h2 class="doc-seccion">
              <Icono nombre="planes" tamano={17} />Planes que la usan <span class="n">{lista.length}</span>
            </h2>
            {#if lista.length}
              <ul class="propiedades planes">
                {#each lista as p (p.id)}
                  <li>
                    <a href={resolve('/activos/[id]', { id: String(p.activo_id) })}>
                      {p.activo_codigo} · {p.activo_nombre}
                    </a>
                    <span class="sub">
                      {frecuenciaTexto(p)}{p.proxima_fecha ? ` · próx. ${diaCorto(p.proxima_fecha)}` : ''}
                    </span>
                  </li>
                {/each}
              </ul>
            {:else}
              <p class="muted">Ningún plan la usa todavía.</p>
            {/if}
          {/await}
        </aside>
      </div>
    {/if}
  {/snippet}
</Cargando>

<style>
  .rellenar {
    flex: 1 1 100%;
  }
  .pasos {
    list-style: none;
    padding: 0;
    margin: 0;
  }
  .pasos li {
    flex-wrap: wrap;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 11px 2px;
    border-bottom: 1px solid var(--border);
  }
  .casilla {
    flex: none;
    width: 17px;
    height: 17px;
    border: 1.5px solid var(--linea);
    border-radius: 4px;
  }
  .texto {
    flex: 1;
  }
  .pasos .apartado {
    padding: 16px 2px 6px;
    font-weight: 600;
  }
  .nota {
    display: block;
    color: var(--muted);
    font-size: 13px;
  }
  .ayuda {
    white-space: pre-line;
  }
  .lista-opciones,
  .escribir {
    flex: 0 1 auto;
    max-width: 45%;
    color: var(--muted);
    font-size: 13.5px;
  }
  .medida {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: var(--muted);
    font-size: 13px;
  }
  .rango {
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 2px 8px;
    font-size: 13.5px;
    background: var(--hoja);
    white-space: nowrap;
  }
  .lineas {
    border: 0;
    background: transparent;
  }
  .lineas td {
    padding-left: 2px;
  }
  .planes {
    list-style: none;
    padding: 4px 18px;
  }
  .planes li {
    padding: 10px 0;
    border-bottom: 1px solid var(--border);
  }
  .planes li:last-child {
    border-bottom: 0;
  }
  .planes a {
    color: var(--text);
  }
  @media print {
    .pasos li {
      padding: 7px 0;
    }
    .planes {
      padding: 0;
    }
    .planes li,
    .planes li:last-child {
      padding: 6px 0;
      border-bottom: 1px solid var(--border);
    }
  }
</style>
