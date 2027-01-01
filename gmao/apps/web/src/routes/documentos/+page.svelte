<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import { SITUACIONES, TIPOS } from '#lib/features/documentos/etiquetas.ts';
  import FormDocumento from '#lib/features/documentos/FormDocumento.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fecha, fechaLocal, sumarDias } from '#lib/ui/formato.ts';
  import { PaginaAlta } from '#lib/ui/pagina-alta.svelte.ts';
  import { contiene } from '#lib/ui/texto.ts';

  /** Manuales, planos, certificados y procedimientos: cuál vale, cuál hay que aprobar y cuál toca revisar. */
  const sesion = leerSesion();
  const edita = sesion.puede('documentos.editar');
  const veTodo = edita || sesion.puede('documentos.aprobar');
  const lista = api('GET', '/api/documentos');
  const exigencias = api('GET', '/api/documentos/exigencias');
  const nuevo = new PaginaAlta('documento', page.url.searchParams.get('nueva') === '1' && edita);
  const activoId = Number(page.url.searchParams.get('activo')) || null;
  let buscar = $state('');
  let tipo = $state('');
  let ver = $state('');
  const pronto = sumarDias(fechaLocal(), 30);

  type Doc = Awaited<typeof lista>[number];
  const FILTROS: Record<string, { nombre: string; vale: (d: Doc) => boolean }> = {
    aprobar: { nombre: 'Por aprobar', vale: (d) => d.abierta?.estado === 'en_revision' },
    borrador: { nombre: 'En borrador', vale: (d) => d.abierta?.estado === 'borrador' },
    revisar: {
      nombre: 'Por revisar o caducados',
      vale: (d) => [d.revisar, d.caduca].some((x) => x !== null && x <= pronto),
    },
    retirado: { nombre: 'Retirados', vale: (d) => d.situacion === 'retirado' },
  };
</script>

{#if nuevo.abierta}
  <FormDocumento
    {activoId}
    alGuardar={(id) => goto(resolve('/documentos/[id]', { id: String(id) }), { replace: true })}
    alCancelar={() => nuevo.cerrar()}
  />
{:else}
  <div class="cabecera">
    <h1>Documentos</h1>
    <div class="herramientas">
      <input type="search" placeholder="Título, código o máquina" aria-label="Buscar" bind:value={buscar} />
      <select bind:value={tipo} aria-label="Tipo">
        <option value="">Todos los tipos</option>
        {#each Object.entries(TIPOS) as [v, n] (v)}<option value={v}>{n}</option>{/each}
      </select>
      {#if veTodo}
        <select bind:value={ver} aria-label="Situación">
          <option value="">Todos</option>
          {#each Object.entries(FILTROS) as [v, f] (v)}<option value={v}>{f.nombre}</option>{/each}
        </select>
      {/if}
      {#if edita}
        <button class="btn primario" type="button" onclick={() => nuevo.abrir()}>
          <Icono nombre="plus" tamano={15} />Nuevo documento
        </button>
      {/if}
    </div>
  </div>
  <Cargando promesa={lista}>
    {#snippet children(docs)}
      {@const visibles = docs
        .filter(
          (d) =>
            (!tipo || d.tipo === tipo) &&
            (!ver || FILTROS[ver]!.vale(d)) &&
            contiene(
              `${d.codigo} ${d.titulo} ${d.para} ${d.fabricante} ${d.referencia} ${d.palabras} ${d.datos} ${d.codigos_antes}`,
              buscar,
            ),
        )
        .sort((a, b) => Number(b.por_leer || b.por_mirar) - Number(a.por_leer || a.por_mirar))}
      {#if veTodo}
        {@const porAprobar = docs.filter(FILTROS['aprobar']!.vale).length}
        {@const porRevisar = docs.filter(FILTROS['revisar']!.vale).length}
        <p class="resumen">
          {#if edita}<span><a href={resolve('/documentos/atender')}>Lo que hay que atender</a></span>{/if}
          <span><b>{docs.filter((d) => d.situacion === 'vigente').length}</b> valen</span>
          <span class:alerta={porAprobar > 0}><b>{porAprobar}</b> por aprobar</span>
          <span class:alerta={porRevisar > 0}><b>{porRevisar}</b> por revisar o caducados</span>
          {#await exigencias then l}
            {@const faltan = l.reduce((n, e) => n + e.faltan.length, 0)}
            <span class:alerta={faltan > 0}>
              <a href={resolve('/documentos/obligatorios')}>
                {l.length ? `${faltan} que faltan en máquinas` : 'Los que no pueden faltar'}
              </a>
            </span>
          {/await}
          {#if sesion.puede('documentos.aprobar')}
            <span><a href={resolve('/documentos/ajustes')}>Códigos y datos propios</a></span>
          {/if}
        </p>
      {/if}
      {#if visibles.length}
        <div class="tabla-ancha">
          <table>
            <thead>
              <tr><th>Documento</th><th>Tipo</th><th>Para</th><th>Revisión</th><th>Situación</th><th>Revisar</th></tr>
            </thead>
            <tbody>
              {#each visibles as d (d.id)}
                <tr>
                  <td>
                    <a href={resolve('/documentos/[id]', { id: String(d.id) })}>{d.titulo}</a>
                    <span class="codigo">{d.codigo}</span>
                    {#if d.por_leer}<span class="chapa aviso">Tienes que leerlo</span>{/if}
                    {#if d.por_mirar}<span class="chapa aviso">Te piden tu visto bueno</span>{/if}
                  </td>
                  <td>{TIPOS[d.tipo]}</td>
                  <td class="para">{d.general ? 'Todo' : d.para}</td>
                  <td>{d.vigente ?? '—'}</td>
                  <td>
                    <span class="chapa {SITUACIONES[d.situacion].tono}">{SITUACIONES[d.situacion].nombre}</span>
                    {#if d.abierta && d.situacion !== d.abierta.estado}
                      <span class="chapa {SITUACIONES[d.abierta.estado].tono}">
                        Revisión {d.abierta.numero}: {SITUACIONES[d.abierta.estado].nombre.toLowerCase()}
                      </span>
                    {/if}
                  </td>
                  <td class="muted">{d.caduca ? `caduca ${fecha(d.caduca)}` : fecha(d.revisar)}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}
        <p class="muted vacio">
          {docs.length
            ? 'Ninguno con estos filtros.'
            : 'Todavía no hay documentos. Aquí van los manuales, los planos, los certificados y los procedimientos.'}
        </p>
      {/if}
    {/snippet}
  </Cargando>
{/if}

<style>
  td {
    white-space: normal;
  }
  .codigo {
    margin-left: 6px;
  }
  .para {
    max-width: 260px;
  }
  .vacio {
    text-align: center;
    padding: 32px 0;
  }
</style>
