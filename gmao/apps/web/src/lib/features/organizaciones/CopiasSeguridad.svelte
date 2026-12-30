<script lang="ts">
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fechaHora } from '#lib/ui/formato.ts';

  /**
   * Lo que ha informado el programa de copias (`npm run copia`): cada copia, comprobación y restauración, y si hay
   * que avisar porque una ha fallado o hace demasiado que no se hace ninguna.
   */
  type Apunte = Respuesta<'/api/copias'>['registro'][number];
  const estado = api('GET', '/api/copias');
  const OPERACIONES: Record<Apunte['operacion'], string> = {
    crear: 'Copia',
    comprobar: 'Comprobación',
    restaurar: 'Restauración',
  };
  const tamano = (b: number | null) => (b === null ? '' : `${(b / 1_048_576).toFixed(1)} MB`);
</script>

<h2 class="doc-seccion"><Icono nombre="shield" tamano={16} />Copias de seguridad</h2>
<p class="muted">
  Las copias las hace el programa de copias, cifradas y fuera de esta instalación. Aquí se ve lo que ha informado; si
  una falla o pasa más de un día sin una copia buena, avisa a quien gestiona los ajustes. Una copia de una instalación
  de pruebas no se restaura nunca sobre producción.
</p>
<Cargando promesa={estado}>
  {#snippet children(e)}
    {#if e.alerta}
      <p class="error" role="alert">{e.alerta}</p>
    {/if}
    {#if !e.registro.length}
      <p class="muted">
        El programa de copias no ha informado todavía. Para que lo haga, dale la dirección del programa (GMAO_API) y la
        credencial de una cuenta técnica que gestione los ajustes (GMAO_CREDENCIAL).
      </p>
    {:else}
      <div class="tabla-ancha">
        <table>
          <thead><tr><th>Cuándo</th><th>Qué</th><th>Resultado</th><th>Copia</th><th>Entorno</th></tr></thead>
          <tbody>
            {#each e.registro as a (a.id)}
              <tr>
                <td>{fechaHora(a.creado)}</td>
                <td>{OPERACIONES[a.operacion]}</td>
                <td>
                  <span class="chapa {a.resultado === 'bien' ? 'bien' : 'alerta'}">
                    {a.resultado === 'bien' ? 'Bien' : 'Ha fallado'}
                  </span>
                  {#if a.detalle}<div class="muted">{a.detalle}</div>{/if}
                </td>
                <td>{a.copia || '—'} <span class="muted">{tamano(a.bytes)}</span></td>
                <td>{a.entorno === 'prueba' ? 'Pruebas' : 'Producción'}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  {/snippet}
</Cargando>
