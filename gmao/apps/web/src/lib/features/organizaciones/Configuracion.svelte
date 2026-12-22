<script lang="ts">
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import Interruptor from '#lib/ui/Interruptor.svelte';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { errorAjuste, ICONO_MODULO, origenValor } from './vista.ts';

  /**
   * Módulos y ajustes de una organización. Lo que no se pone aquí se hereda de la organización de arriba (y arriba
   * del todo vale el valor por defecto); «Heredar» quita el valor propio. Lo puesto aquí se puede hacer obligatorio
   * para las organizaciones de debajo; lo que impone una de arriba no se puede cambiar aquí. Cada ajuste se pide según
   * su tipo: la moneda de una lista, el sí/no con un interruptor (los dos se guardan al momento) y los números con su
   * unidad y sus límites, comprobados antes de guardar.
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
  const nombreModulo = (m: string) => conf?.modulos.find((x) => x.modulo === m)?.nombre ?? m;
</script>

{#if error}<p class="error" role="alert">{error}</p>{/if}
{#if conf}
  <div class="cabeza-seccion">
    <h2 class="doc-seccion">
      Módulos <span class="n">{conf.modulos.filter((m) => m.activo).length} de {conf.modulos.length} activos</span>
    </h2>
    <span class="muted pequeno">Apagar un módulo no borra sus datos: vuelven a verse al activarlo.</span>
  </div>
  <div class="tabla-ancha">
    <table class="fija">
      <colgroup><col /><col style:width="46%" /><col style:width="90px" /></colgroup>
      <thead><tr><th>Módulo</th><th>Para las organizaciones de debajo</th><th>Activo</th></tr></thead>
      <tbody>
        {#each conf.modulos as m (m.modulo)}
          {@const o = origenValor(m)}
          <tr>
            <td>
              <div class="con-icono">
                <Icono nombre={ICONO_MODULO[m.modulo] ?? 'layout-grid'} tamano={16} />
                <div>
                  {m.nombre}
                  {#if m.requiere.length}
                    <div class="muted pequeno">Necesita {m.requiere.map(nombreModulo).join(', ')}</div>
                  {/if}
                </div>
              </div>
            </td>
            <td>
              {#if m.impuesto_por}
                <span class="muted origen"><Icono nombre="lock" tamano={14} />{o.texto}</span>
              {:else}
                <label class="casilla" title={m.propio ? undefined : 'Primero ponlo aquí: ahora se hereda'}>
                  <input
                    type="checkbox"
                    aria-label="{m.nombre}: obligatorio para las organizaciones de debajo"
                    checked={m.propio && m.obligatorio}
                    disabled={!m.propio}
                    onchange={(e) => guardar({ obligatorios: { [m.modulo]: e.currentTarget.checked } })}
                  />
                  <span class:muted={!m.propio}>También en las de debajo</span>
                </label>
                {#if m.propio}
                  <button class="enlace" type="button" onclick={() => guardar({ modulos: { [m.modulo]: null } })}>
                    Heredar
                  </button>
                {:else if m.heredado_de}
                  <span class="muted pequeno origen"><Icono nombre={o.icono} tamano={13} />{o.texto}</span>
                {/if}
              {/if}
            </td>
            <td>
              <Interruptor
                marcado={m.activo}
                etiqueta="{m.nombre} activo"
                disabled={m.impuesto_por !== null}
                cambiar={(v) => guardar({ modulos: { [m.modulo]: v } })}
              />
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>

  <h2 class="doc-seccion">Ajustes <span class="n">{conf.ajustes.length}</span></h2>
  <div class="tabla-ancha">
    <table class="fija">
      <colgroup><col style:width="36%" /><col style:width="160px" /><col /><col style:width="110px" /></colgroup>
      <thead><tr><th>Ajuste</th><th>Valor</th><th>De dónde viene</th><th></th></tr></thead>
      <tbody>
        {#each conf.ajustes as a (a.clave)}
          {@const o = origenValor(a)}
          {@const texto = valores[a.clave] ?? a.valor}
          {@const cambiado = texto !== a.valor}
          {@const fallo = cambiado ? errorAjuste(a, texto) : ''}
          {@const bloqueado = a.impuesto_por !== null}
          <tr>
            <td>
              {a.nombre}
              {#if a.ayuda}<div class="muted pequeno">{a.ayuda}</div>{/if}
            </td>
            <td>
              {#if a.tipo === 'si_no'}
                <Interruptor
                  marcado={a.valor === '1'}
                  etiqueta={a.nombre}
                  disabled={bloqueado}
                  cambiar={(v) => guardar({ ajustes: { [a.clave]: v ? '1' : '0' } })}
                />
              {:else if a.tipo === 'moneda'}
                <select
                  class="valor"
                  aria-label={a.nombre}
                  value={a.valor}
                  disabled={bloqueado}
                  onchange={(e) => guardar({ ajustes: { [a.clave]: e.currentTarget.value } })}
                >
                  {#each a.opciones ?? [] as m (m.valor)}<option value={m.valor}>{m.nombre}</option>{/each}
                </select>
              {:else}
                <div class="con-unidad">
                  <input
                    class="valor numero"
                    aria-label={a.nombre}
                    aria-invalid={fallo ? 'true' : undefined}
                    inputmode={a.tipo === 'entero' ? 'numeric' : 'decimal'}
                    value={texto}
                    disabled={bloqueado}
                    oninput={(e) => (valores[a.clave] = e.currentTarget.value)}
                  />
                  {#if a.unidad}<span class="muted pequeno">{a.unidad}</span>{/if}
                </div>
                {#if fallo}<div class="error pequeno" role="alert">{fallo}</div>{/if}
              {/if}
            </td>
            <td>
              <span class="muted origen"><Icono nombre={o.icono} tamano={14} />{o.texto}</span>
              {#if a.propio}
                <label class="casilla pequeno">
                  <input
                    type="checkbox"
                    aria-label="{a.nombre}: obligatorio para las organizaciones de debajo"
                    checked={a.obligatorio}
                    onchange={(e) => guardar({ obligatorios: { [a.clave]: e.currentTarget.checked } })}
                  />
                  También en las de debajo
                </label>
              {/if}
            </td>
            <td class="acciones">
              {#if cambiado && a.tipo !== 'si_no' && a.tipo !== 'moneda'}
                <button
                  class="btn primario"
                  type="button"
                  disabled={fallo !== ''}
                  onclick={async () => {
                    await guardar({ ajustes: { [a.clave]: texto } });
                    delete valores[a.clave];
                  }}
                >
                  Guardar
                </button>
              {:else if a.propio}
                <button class="btn" type="button" onclick={() => guardar({ ajustes: { [a.clave]: null } })}>
                  Heredar
                </button>
              {/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{/if}

<style>
  .cabeza-seccion {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }
  .cabeza-seccion .doc-seccion {
    margin-top: 0;
  }
  .fija {
    table-layout: fixed;
    width: 100%;
  }
  .fija td {
    white-space: normal;
  }
  .con-icono {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .con-icono > :global(svg) {
    flex: none;
    color: var(--muted);
  }
  .pequeno {
    font-size: 13px;
  }
  .origen {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .casilla {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    margin-right: 10px;
  }
  td .casilla.pequeno {
    display: flex;
    margin-top: 4px;
  }
  .enlace {
    border: 0;
    background: none;
    padding: 0;
    font: inherit;
    font-size: 13px;
    color: var(--link);
    cursor: pointer;
  }
  .valor {
    width: 100%;
  }
  .con-unidad {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .numero {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .acciones {
    text-align: right;
  }
</style>
