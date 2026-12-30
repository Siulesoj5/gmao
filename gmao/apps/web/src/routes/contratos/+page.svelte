<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import FormCobertura from '#lib/features/coberturas/FormCobertura.svelte';
  import { CLASES, queCubre, SITUACIONES } from '#lib/features/coberturas/vista.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { euros, fecha } from '#lib/ui/formato.ts';
  import { PaginaAlta } from '#lib/ui/pagina-alta.svelte.ts';

  /** Los contratos de mantenimiento y las garantías: quién responde de cada máquina y hasta cuándo. */
  const sesion = leerSesion();
  const gestiona = sesion.puede('costes.gestionar') && sesion.puede('costes.ver');
  const maquina = Number(page.url.searchParams.get('maquina')) || 0;
  const nueva = new PaginaAlta('contrato', gestiona && maquina > 0);
  const lista = api('GET', '/api/coberturas');
  let ver = $state<'activas' | 'contrato' | 'garantia' | 'todas'>('activas');
  const PASADAS = ['terminada', 'vencida'];
</script>

{#if nueva.abierta}
  <FormCobertura
    {maquina}
    alGuardar={(id) => goto(resolve('/contratos/[id]', { id: String(id) }), { replace: true })}
    alCancelar={() => nueva.cerrar()}
  />
{:else}
  <div class="cabecera">
    <h1>Contratos y garantías</h1>
    <div class="herramientas">
      <select aria-label="Qué se ve" bind:value={ver}>
        <option value="activas">Los que siguen</option>
        <option value="contrato">Contratos</option>
        <option value="garantia">Garantías</option>
        <option value="todas">Todos</option>
      </select>
      {#if gestiona}
        <button class="btn primario" type="button" onclick={() => nueva.abrir()}>
          <Icono nombre="plus" tamano={15} />Añadir
        </button>
      {/if}
    </div>
  </div>
  <Cargando promesa={lista}>
    {#snippet children(l)}
      {@const visibles = l.filter((c) =>
        ver === 'activas' ? !PASADAS.includes(c.situacion) : ver === 'todas' || c.clase === ver,
      )}
      {@const alAnio = l
        .filter((c) => ['vigente', 'por_vencer', 'agotada'].includes(c.situacion))
        .reduce((s, c) => s + (c.cuota_anual ?? 0), 0)}
      {#if alAnio}<p>Las cuotas de los que están en vigor suman <strong>{euros(alAnio)}</strong> al año.</p>{/if}
      {#if visibles.length}
        <div class="tabla-ancha">
          <table>
            <thead>
              <tr>
                <th>Nombre</th><th>Cómo está</th><th>Quién responde</th><th>Máquinas</th><th>Hasta</th><th>Cubre</th>
              </tr>
            </thead>
            <tbody>
              {#each visibles as c (c.id)}
                <tr>
                  <td>
                    <a href={resolve('/contratos/[id]', { id: String(c.id) })}>{c.titulo}</a>
                    <span class="sub">{CLASES[c.clase]}{c.referencia ? ` ${c.referencia}` : ''}</span>
                  </td>
                  <td><span class="chapa {SITUACIONES[c.situacion].tono}">{SITUACIONES[c.situacion].nombre}</span></td>
                  <td>{c.proveedor}</td>
                  <td>{c.maquinas}{c.maquinas_total > 3 ? ` y ${c.maquinas_total - 3} más` : ''}</td>
                  <td>
                    {c.vence ? fecha(c.vence) : 'Sin fin'}
                    {#if c.renueva_meses}<span class="sub">se renueva solo</span>{/if}
                  </td>
                  <td>{queCubre(c)}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}
        <p class="muted">
          {l.length
            ? 'No hay ninguno de estos.'
            : 'Todavía no hay ninguno. Aquí se apunta quién responde de cada máquina.'}
        </p>
      {/if}
    {/snippet}
  </Cargando>
{/if}
