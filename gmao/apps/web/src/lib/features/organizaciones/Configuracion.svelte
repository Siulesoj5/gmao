<script lang="ts">
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Módulos y ajustes de una organización. Lo que no se pone aquí se hereda de la organización de arriba (y arriba
   * del todo vale el valor por defecto); «Heredar» quita el valor propio. Lo puesto aquí se puede hacer obligatorio
   * para las organizaciones de debajo; lo que impone una de arriba no se puede cambiar aquí.
   */
  let { id }: { id: number } = $props();
  type Conf = Respuesta<'/api/organizaciones/{id}/configuracion'>;
  let conf = $state<Conf | null>(null);
  let error = $state('');
  const cargar = async () => {
    try {
      conf = await api('GET', '/api/organizaciones/{id}/configuracion', { params: { id } });
    } catch (e) {
      error = mensajeDeError(e);
    }
  };
  $effect(() => {
    void id;
    void cargar();
  });

  async function guardar(body: {
    modulos?: Record<string, boolean | null>;
    ajustes?: Record<string, string | null>;
    obligatorios?: Record<string, boolean>;
  }) {
    try {
      await api('PUT', '/api/organizaciones/{id}/configuracion', { params: { id }, body });
      avisos.ok('Guardado');
      await cargar();
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }
  let valores = $state<Record<string, string>>({});
  const origen = (x: { propio: boolean; heredado_de: string | null; impuesto_por: string | null }) =>
    x.impuesto_por
      ? `Obligatorio por ${x.impuesto_por}`
      : x.propio
        ? 'Puesto aquí'
        : x.heredado_de
          ? `Heredado de ${x.heredado_de}`
          : 'Por defecto';
  const nombreModulo = (m: string) => conf?.modulos.find((x) => x.modulo === m)?.nombre ?? m;
</script>

{#if error}<p class="error" role="alert">{error}</p>{/if}
{#if conf}
  <h3>Módulos</h3>
  <table>
    <thead><tr><th>Módulo</th><th>Estado</th><th>De dónde viene</th><th>Obligatorio debajo</th><th></th></tr></thead>
    <tbody>
      {#each conf.modulos as m (m.modulo)}
        <tr>
          <td>
            {m.nombre}
            {#if m.requiere.length}<div class="muted">Necesita: {m.requiere.map(nombreModulo).join(', ')}</div>{/if}
          </td>
          <td>
            <span class="chapa" class:bien={m.activo} class:alerta={!m.activo}>
              {m.activo ? 'Activado' : 'Apagado'}
            </span>
          </td>
          <td class="muted">{origen(m)}</td>
          <td>
            <input
              type="checkbox"
              aria-label="{m.nombre}: obligatorio para las organizaciones de debajo"
              checked={m.propio && m.obligatorio}
              disabled={!m.propio}
              onchange={(e) => guardar({ obligatorios: { [m.modulo]: e.currentTarget.checked } })}
            />
          </td>
          <td class="fila">
            <button
              class="btn"
              type="button"
              disabled={m.impuesto_por !== null}
              onclick={() => guardar({ modulos: { [m.modulo]: !m.activo } })}
            >
              {m.activo ? 'Apagar' : 'Activar'}
            </button>
            {#if m.propio}
              <button class="btn sutil" type="button" onclick={() => guardar({ modulos: { [m.modulo]: null } })}>
                Heredar
              </button>
            {/if}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>

  <h3>Ajustes</h3>
  <table>
    <thead><tr><th>Ajuste</th><th>Valor</th><th>De dónde viene</th><th>Obligatorio debajo</th><th></th></tr></thead>
    <tbody>
      {#each conf.ajustes as a (a.clave)}
        <tr>
          <td>{a.nombre}</td>
          <td>
            <input
              aria-label={a.nombre}
              value={valores[a.clave] ?? a.valor}
              disabled={a.impuesto_por !== null}
              oninput={(e) => (valores[a.clave] = e.currentTarget.value)}
              size="8"
            />
          </td>
          <td class="muted">{origen(a)}</td>
          <td>
            <input
              type="checkbox"
              aria-label="{a.nombre}: obligatorio para las organizaciones de debajo"
              checked={a.propio && a.obligatorio}
              disabled={!a.propio}
              onchange={(e) => guardar({ obligatorios: { [a.clave]: e.currentTarget.checked } })}
            />
          </td>
          <td class="fila">
            <button
              class="btn"
              type="button"
              disabled={(valores[a.clave] ?? a.valor) === a.valor}
              onclick={() => guardar({ ajustes: { [a.clave]: valores[a.clave] ?? a.valor } })}
            >
              Guardar
            </button>
            {#if a.propio}
              <button class="btn sutil" type="button" onclick={() => guardar({ ajustes: { [a.clave]: null } })}>
                Heredar
              </button>
            {/if}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
  <p class="muted">Apagar un módulo no borra sus datos: vuelven a verse al activarlo.</p>
{/if}
