<script lang="ts">
  import { PaginaAlta } from '#lib/ui/pagina-alta.svelte.ts';
  import { menuContextual } from '#lib/ui/clic-derecho.ts';
  import { menuFicha } from '#lib/ui/menu-ficha.ts';
  import { copiar } from '#lib/ui/portapapeles.ts';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import FormGama from '#lib/features/preventivo/FormGama.svelte';
  import { frecuenciaTexto } from '#lib/features/preventivo/planes.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { numero } from '#lib/ui/formato.ts';
  import Grupo from '#lib/ui/Grupo.svelte';
  import Interruptor from '#lib/ui/Interruptor.svelte';
  import { Plegados } from '#lib/ui/recordar.svelte.ts';

  /**
   * Gamas de trabajo: el procedimiento de cada trabajo (los pasos que hay que comprobar o medir, las horas previstas y
   * los repuestos que lleva), agrupadas por especialidad. Al pulsar una se abre su hoja de trabajo. Son las mismas que
   * usan los planes preventivos.
   */
  const sesion = leerSesion();
  const gestiona = sesion.puede('preventivo.gestionar');
  const datos = Promise.all([
    api('GET', '/api/gamas'),
    api('GET', '/api/planes').catch(() => []),
    api('GET', '/api/maestros/{lista}', { params: { lista: 'especialidades' } })
      .then((m) => m.filas)
      .catch(() => []),
  ]);
  let buscar = $state('');
  let especialidad = $state('');
  let deBaja = $state(false);
  // La búsqueda general llega con ?nueva=1 para crear una.
  const nueva = new PaginaAlta('gama', page.url.searchParams.get('nueva') === '1' && gestiona);
  const plegados = new Plegados('gamas');
  const TONOS = ['var(--accent)', 'var(--warn)', 'var(--ok)', 'var(--violeta)', 'var(--danger)'];
</script>

{#if nueva.abierta}
  <FormGama
    id="nueva"
    alGuardar={(id) => goto(resolve('/procedimientos/[id]', { id: String(id) }), { replace: true })}
    alCancelar={() => nueva.cerrar()}
  />
{:else}
  <div class="cabecera">
    <h1>Gamas de trabajo</h1>
    <div class="herramientas">
      <input type="search" placeholder="Buscar gama" aria-label="Buscar gama" bind:value={buscar} />
      {#await datos then [, , especialidades]}
        <select bind:value={especialidad} aria-label="Especialidad">
          <option value="">Todas las especialidades</option>
          {#each especialidades.filter((e) => e.activo) as e (e.codigo)}<option value={e.codigo}>
              {e.nombre}
            </option>{/each}
        </select>
      {/await}
      <Interruptor bind:marcado={deBaja} texto="Ver de baja" borde />
      {#if gestiona}
        <button class="btn primario" type="button" onclick={() => nueva.abrir()}>
          <Icono nombre="plus" tamano={15} />Nueva gama
        </button>
      {/if}
    </div>
  </div>

  <Cargando promesa={datos}>
    {#snippet children([gamas, planes, especialidades])}
      {@const t = buscar.trim().toLowerCase()}
      {@const lista = gamas.filter(
        (g) =>
          (deBaja || g.activo) &&
          (!especialidad || g.especialidad === especialidad) &&
          (!t || `${g.codigo} ${g.nombre} ${g.descripcion}`.toLowerCase().includes(t)),
      )}
      {@const nombres = new Map(
        especialidades.map((e, i) => [e.codigo, { nombre: e.nombre, tono: TONOS[i % TONOS.length] }]),
      )}
      {@const grupos = [...new Set(lista.map((g) => g.especialidad))].sort((a, b) =>
        a === '' ? 1 : b === '' ? -1 : (nombres.get(a)?.nombre ?? a).localeCompare(nombres.get(b)?.nombre ?? b),
      )}
      <p class="resumen">
        <span><b>{gamas.filter((g) => g.activo).length}</b> gamas en uso</span>
        <span><b>{planes.filter((p) => p.gama_id).length}</b> planes las usan</span>
        <span><b>{gamas.filter((g) => !g.activo).length}</b> de baja</span>
      </p>
      {#each grupos as e (e)}
        {@const delGrupo = lista.filter((g) => g.especialidad === e)}
        {@const n = nombres.get(e)}
        <Grupo
          nombre={n?.nombre ?? (e || 'Sin especialidad')}
          n={delGrupo.length}
          plegado={plegados.plegado(e || '-')}
          alternar={() => plegados.alternar(e || '-')}
        >
          {#snippet cabeza()}
            <span class="esp">
              <span class="punto" style:background={n?.tono ?? 'var(--linea)'}></span>
              {n?.nombre ?? (e || 'Sin especialidad')}
            </span>
          {/snippet}
          <div class="tabla-ancha">
            <table class="fija">
              <colgroup>
                <col /><col style:width="160px" /><col style:width="80px" /><col style:width="170px" /><col
                  style:width="230px"
                /><col style:width="36px" />
              </colgroup>
              <thead>
                <tr>
                  <th>Gama</th><th>Frecuencia</th><th>Horas</th><th>Pasos y repuestos</th><th>Se usa en</th><th></th>
                </tr>
              </thead>
              <tbody>
                {#each delGrupo as g (g.id)}
                  {@const usos = planes.filter((p) => p.gama_id === g.id)}
                  {@const frecuencias = [...new Set(usos.map((p) => frecuenciaTexto(p)))]}
                  <tr
                    class="abrible"
                    class:baja={!g.activo}
                    use:menuContextual={() =>
                      menuFicha(g.nombre, resolve('/procedimientos/[id]', { id: String(g.id) }), [
                        { texto: 'Copiar el nombre', icono: 'copy', hacer: () => copiar(g.nombre, 'Nombre copiado') },
                      ])}
                  >
                    <td class="titulo">
                      <a href={resolve('/procedimientos/[id]', { id: String(g.id) })}>{g.nombre}</a>
                      <span class="codigo">{g.codigo}</span>
                      {#if !g.activo}<span class="chapa gris">De baja</span>{/if}
                    </td>
                    <td class="muted">
                      {frecuencias.length === 1 ? frecuencias[0] : frecuencias.length ? 'varias' : '—'}
                    </td>
                    <td>{g.horas_estimadas === null ? '—' : `${numero(g.horas_estimadas)} h`}</td>
                    <td class="cuentas muted">
                      <span><Icono nombre="list-checks" tamano={14} />{g.tareas} pasos</span>
                      <span title="Repuestos"><Icono nombre="repuestos" tamano={14} />{g.repuestos}</span>
                    </td>
                    <td>
                      {#each [...new Set(usos.map((p) => p.activo_codigo))].slice(0, 3) as c (c)}
                        <span class="etiqueta">{c}</span>
                      {/each}
                      {#if new Set(usos.map((p) => p.activo_codigo)).size > 3}
                        <span class="etiqueta">+{new Set(usos.map((p) => p.activo_codigo)).size - 3}</span>
                      {/if}
                      {#if usos.length === 0}<span class="muted">Ningún plan</span>{/if}
                    </td>
                    <td class="flecha"><Icono nombre="chevron-right" tamano={16} /></td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        </Grupo>
      {:else}
        <p class="muted vacio">
          {gamas.length
            ? 'Ninguna gama con estos filtros.'
            : 'No hay gamas todavía. Una gama es el «cómo se hace» de un trabajo.'}
        </p>
      {/each}
    {/snippet}
  </Cargando>
{/if}

<style>
  .fija {
    table-layout: fixed;
  }
  .titulo {
    white-space: normal;
  }
  .titulo a {
    color: var(--text);
    font-weight: 550;
  }
  /* Toda la fila abre la gama: el enlace del título se estira sobre ella. */
  .abrible {
    position: relative;
  }
  .abrible:hover {
    background: var(--hover);
  }
  .titulo a::after {
    content: '';
    position: absolute;
    inset: 0;
  }
  .codigo {
    margin-left: 6px;
  }
  .baja td {
    color: var(--muted);
  }
  .cuentas {
    display: flex;
    gap: 14px;
  }
  .cuentas span {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  .etiqueta {
    margin-right: 4px;
  }
  .flecha {
    color: var(--muted);
  }
  .esp {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-weight: 600;
    font-size: 14.5px;
  }
  .punto {
    width: 9px;
    height: 9px;
    border-radius: 50%;
  }
  .vacio {
    text-align: center;
    padding: 32px 0;
  }
</style>
