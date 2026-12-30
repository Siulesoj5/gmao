<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import FormModeloValoracion from '#lib/features/proveedores/FormModeloValoracion.svelte';
  import { TIPOS_PROVEEDOR } from '#lib/features/proveedores/etiquetas.ts';
  import { cambio, CRITERIOS, PARA, RECOMENDACIONES } from '#lib/features/proveedores/valoracion.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fecha, numero } from '#lib/ui/formato.ts';

  /** Todos los proveedores con su nota de hoy, para compararlos, y con qué se valoran. */
  const leer = () => api('GET', '/api/valoraciones');
  let datos = $state(leer());
  let editando = $state<keyof typeof PARA | null>(null);
</script>

<p><a href={resolve('/proveedores')}>← Servicios externos</a></p>
<h1>Valoración de los proveedores</h1>
<Cargando promesa={datos}>
  {#snippet children(d)}
    {#each d.modelos as m (m.para)}
      {@const lista = d.proveedores
        .filter((p) => p.para === m.para)
        .sort((a, b) => (b.nota ?? -1) - (a.nota ?? -1) || a.proveedor.localeCompare(b.proveedor))}
      <h2>{PARA[m.para]}</h2>
      {#if editando === m.para}
        <FormModeloValoracion
          modelo={m}
          alGuardar={() => {
            editando = null;
            datos = leer();
          }}
          alCancelar={() => (editando = null)}
        />
      {:else}
        <p class="muted">
          Cuenta: {m.criterios
            .map((c) => `${CRITERIOS[c.criterio].nombre.toLowerCase()} (${numero(c.peso, 0)})`)
            .join(', ')}. Se miran los últimos {m.meses} meses.
          {m.numero === 0 ? 'Son los pesos que trae el programa: ajústalos a lo que te importa.' : ''}
        </p>
        {#if d.puede}
          <p><button class="btn" type="button" onclick={() => (editando = m.para)}>Cambiar lo que cuenta</button></p>
        {/if}
      {/if}
      {#if lista.length}
        <div class="tabla-ancha">
          <table>
            <thead>
              <tr><th>Proveedor</th><th>Hoy</th><th>Con qué datos</th><th>Se sugiere</th><th>Última guardada</th></tr>
            </thead>
            <tbody>
              {#each lista as p (p.proveedor_id)}
                {@const dif = cambio(p)}
                {@const ultima = p.hechas.at(-1)}
                <tr>
                  <td>
                    <a href={resolve('/proveedores/[id]', { id: String(p.proveedor_id) })}>{p.proveedor}</a>
                    <span class="sub">
                      {TIPOS_PROVEEDOR[p.tipo]}{p.homologacion_vigente ? '' : ', sin homologación en vigor'}
                    </span>
                  </td>
                  <td>
                    <b>{p.nota === null ? '—' : numero(p.nota, 0)}</b>
                    {#if dif}<span class="muted">{dif > 0 ? `sube ${dif}` : `baja ${-dif}`}</span>{/if}
                  </td>
                  <td>
                    {p.cobertura === 100 ? 'Todos' : p.nota === null ? 'Pocos' : `El ${p.cobertura} % de lo que cuenta`}
                  </td>
                  <td>
                    <span class="chapa {RECOMENDACIONES[p.sugerida].tono}">{RECOMENDACIONES[p.sugerida].nombre}</span>
                  </td>
                  <td>
                    {#if ultima}
                      {numero(ultima.nota, 0)}, {fecha(ultima.hasta)}
                      {#if ultima.estado === 'propuesta'}<span class="chapa violeta">Por aprobar</span>{/if}
                      {#if p.hechas.length > 1}
                        <span class="sub">
                          Antes: {p.hechas
                            .slice(0, -1)
                            .map((h) => numero(h.nota, 0))
                            .join(', ')}
                        </span>
                      {/if}
                    {:else}—{/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}
        <p class="muted">
          {m.para === 'material'
            ? `No hay pedidos recibidos en los últimos ${m.meses} meses.`
            : `No hay trabajos de proveedores terminados en los últimos ${m.meses} meses.`}
        </p>
      {/if}
    {/each}
  {/snippet}
</Cargando>

<style>
  .sub {
    display: block;
    color: var(--muted);
    font-size: 13px;
  }
</style>
