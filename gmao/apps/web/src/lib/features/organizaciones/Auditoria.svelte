<script lang="ts">
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import Avatar from '#lib/ui/Avatar.svelte';
  import { fechaLocal } from '#lib/ui/formato.ts';
  import { ACCIONES_AUDITORIA, CHAPA_RESULTADO, moduloApunte, porDia, textoApunte, tituloDia } from './vista.ts';
  import { conFicha } from '#lib/features/usuarios/ficha-breve.svelte.ts';
  import HistorialCambios from './HistorialCambios.svelte';

  /**
   * La auditoría de una organización, de lo más nuevo a lo más viejo, con filtros y por páginas. Los apuntes no se
   * pueden cambiar ni borrar.
   */
  let { id }: { id: number } = $props();
  type Apunte = Respuesta<'/api/organizaciones/{id}/auditoria'>[number];
  const POR_PAGINA = 100;
  let filas = $state<Apunte[]>([]);
  let hayMas = $state(false);
  let error = $state('');
  let filtro = $state({ accion: '', resultado: '', desde: '', hasta: '' });
  /** La cosa cuyo historial se está mirando («activo:12»…). */
  let historial = $state<string | null>(null);

  async function cargar(mas = false) {
    error = '';
    try {
      const pagina = await api('GET', '/api/organizaciones/{id}/auditoria', {
        params: { id },
        query: {
          accion: filtro.accion || undefined,
          resultado: (filtro.resultado || undefined) as Apunte['resultado'] | undefined,
          desde: filtro.desde || undefined,
          hasta: filtro.hasta || undefined,
          antes_de: mas ? filas.at(-1)?.id : undefined,
          limite: POR_PAGINA,
        },
      });
      filas = mas ? [...filas, ...pagina] : pagina;
      hayMas = pagina.length === POR_PAGINA;
    } catch (e) {
      error = mensajeDeError(e);
    }
  }
  $effect(() => {
    void id;
    void cargar();
  });
  function filtrar(e: SubmitEvent) {
    e.preventDefault();
    void cargar();
  }
  // Los sellos llegan en UTC: el día y la hora se enseñan en la hora de la persona.
  const local = (s: string) => new Date(`${s.replace(' ', 'T')}Z`);
  const hora = (s: string) => local(s).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  const dias = $derived(porDia(filas, (a) => fechaLocal(local(a.creado))));
  const hoy = fechaLocal();
  const denegados = $derived(filas.filter((f) => f.resultado !== 'ok').length);
  const QUIEN: Record<Apunte['iniciador'], string> = {
    persona: '',
    soporte: 'Soporte técnico',
    sistema: 'Sistema',
    vista: 'Vista',
    tecnica: 'Cuenta técnica',
  };
  // Las acciones que se pueden filtrar, por módulos. «sesion.» es el comienzo de todas las de sesión.
  const modulos = [...new Set(Object.keys(ACCIONES_AUDITORIA).map((a) => `${a.split('.')[0]}.`))];
  const grupos = modulos.map((m) => ({
    m,
    nombre: moduloApunte({ accion: m, modulo: '' }),
    acciones: Object.entries(ACCIONES_AUDITORIA).filter(([a]) => a.startsWith(m)),
  }));
  const quien = (f: Apunte) => f.usuario ?? (QUIEN[f.iniciador] || 'Desconocido');
</script>

<p class="resumen">
  <span><b>{filas.length}{hayMas ? '+' : ''}</b> apuntes</span>
  {#if denegados}<span class="rojo"><b>{denegados}</b> denegados o con error</span>{/if}
  <span class="muted">Los apuntes no se pueden cambiar ni borrar.</span>
</p>
<form class="filtros" onsubmit={filtrar}>
  <label class="filtro">
    <Icono nombre="search" tamano={15} />
    <select bind:value={filtro.accion} aria-label="Acción">
      <option value="">Acción: todas</option>
      {#each grupos as g (g.m)}
        <optgroup label={g.nombre}>
          {#if g.acciones.length > 1}<option value={g.m}>{g.nombre}: todo</option>{/if}
          {#each g.acciones as [a, t] (a)}<option value={a}>{t}</option>{/each}
        </optgroup>
      {/each}
    </select>
  </label>
  <label class="filtro">
    <Icono nombre="calendar" tamano={15} />
    <CampoFecha bind:value={filtro.desde} aria-label="Desde" />
    <span class="muted">a</span>
    <CampoFecha bind:value={filtro.hasta} aria-label="Hasta" />
  </label>
  <label class="filtro">
    <Icono nombre="circle-alert" tamano={15} />
    <select bind:value={filtro.resultado} aria-label="Resultado">
      <option value="">Resultado: todos</option>
      <option value="ok">Hecho</option>
      <option value="denegado">Denegado</option>
      <option value="error">Error</option>
    </select>
  </label>
  <button class="btn">Filtrar</button>
</form>
{#if error}<p class="error" role="alert">{error}</p>{/if}
{#if historial}<HistorialCambios {id} objeto={historial} cerrar={() => (historial = null)} />{/if}
{#each dias as d (d.dia)}
  <h3 class="dia">{tituloDia(d.dia, hoy)}</h3>
  <div class="tabla-ancha">
    <table class="fija">
      <colgroup>
        <col style:width="70px" /><col style:width="210px" /><col /><col style:width="150px" /><col
          style:width="120px"
        />
      </colgroup>
      <tbody>
        {#each d.apuntes as f (f.id)}
          {@const c = CHAPA_RESULTADO[f.resultado]}
          <tr>
            <td class="muted hora">{hora(f.creado)}</td>
            <td>
              <span class="persona" {...conFicha(f.usuario_id, f.usuario)}>
                {#if f.usuario}<Avatar nombre={f.usuario} tamano={26} />{:else}<span class="sin-persona">
                    <Icono nombre={f.iniciador === 'sistema' ? 'cpu' : 'user'} tamano={14} />
                  </span>{/if}
                <span class="nombre">{quien(f)}</span>
              </span>
            </td>
            <td>
              <div>
                {textoApunte(f)}{#if f.entorno === 'prueba'}<span class="muted"> · prueba</span>{/if}
              </div>
              {#if f.cambios.length}
                <ul class="cambios">
                  {#each f.cambios as x (x.campo)}
                    <li>
                      {x.nombre}:
                      {#if x.oculto}<span class="muted">restringido</span>{:else}<span class="antes">
                          {x.antes ?? '—'}
                        </span>
                        → {x.despues ?? '—'}{/if}
                    </li>
                  {/each}
                </ul>
                {#if f.objeto}
                  <button class="enlace pequeno" type="button" onclick={() => (historial = f.objeto)}>
                    Ver el historial y comparar versiones
                  </button>
                {/if}
              {/if}
              {#if f.motivo || f.actuando_por}
                <div class="muted pequeno">
                  {#if f.motivo}Motivo: {f.motivo}{/if}{#if f.motivo && f.actuando_por}
                    ·
                  {/if}{#if f.actuando_por}por <span {...conFicha(f.actuando_por_id, f.actuando_por)}>
                      {f.actuando_por}
                    </span>{/if}
                </div>
              {/if}
            </td>
            <td><span class="chapa gris sin-punto" title={f.accion}>{moduloApunte(f)}</span></td>
            <td><span class="chapa {c.tono}">{c.nombre}</span></td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{:else}
  <p class="muted">Sin apuntes con estos filtros.</p>
{/each}
{#if hayMas}<button class="btn mas" type="button" onclick={() => cargar(true)}>Ver más antiguos</button>{/if}

<style>
  .resumen {
    display: flex;
    flex-wrap: wrap;
    gap: 18px;
    margin: 0 0 12px;
  }
  .resumen b {
    font-weight: 650;
  }
  .rojo {
    color: var(--danger);
  }
  .filtros {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    margin: 0 0 6px;
  }
  .filtro {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 0 10px;
    background: var(--hoja);
    color: var(--muted);
  }
  .filtro :global(input),
  .filtro select {
    border: 0;
    background: transparent;
    padding-left: 0;
    padding-right: 0;
  }
  .dia {
    font-size: 12px;
    font-weight: 650;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
    margin: 20px 0 8px;
  }
  .fija {
    table-layout: fixed;
    width: 100%;
  }
  .hora {
    font-variant-numeric: tabular-nums;
  }
  .persona {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }
  .persona .nombre {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .sin-persona {
    width: 26px;
    height: 26px;
    border-radius: 50%;
    background: var(--panel-2);
    color: var(--muted);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
  }
  .pequeno {
    font-size: 13px;
  }
  .mas {
    margin-top: 12px;
  }
  .cambios {
    list-style: none;
    padding: 0;
    margin: 4px 0;
    font-size: 13px;
  }
  .antes {
    text-decoration: line-through;
    color: var(--muted);
  }
  .enlace {
    background: none;
    border: 0;
    padding: 0;
    color: var(--accent);
    cursor: pointer;
  }
</style>
