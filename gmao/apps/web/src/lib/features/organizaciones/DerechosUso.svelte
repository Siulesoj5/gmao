<script lang="ts">
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { fecha, fechaHora, fechaLocal } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { ESTADO_DERECHO, NIVEL_CONSUMO, textoModulos } from './vista.ts';

  /**
   * Derecho de uso y cuotas de una organización: qué módulos puede usar, con qué modalidad y hasta cuándo, y cuánto
   * puede crecer. Quien administra la organización lo ve; solo lo cambia la organización central. Cada cambio es una
   * versión nueva (con motivo y fecha de efecto) y antes de guardarlo se ve qué se pierde. Reducir un derecho o
   * llegar a una cuota no borra nada.
   */
  let { id }: { id: number } = $props();
  type Datos = Respuesta<'/api/organizaciones/{id}/derechos'>;
  type Consumo = Respuesta<'/api/organizaciones/{id}/consumo'>;
  type Impacto = Pick<Datos, never> & {
    pierde: { modulo: string; nombre: string; activado: boolean }[];
    heredan: string[];
    nota: string;
  };
  type Metrica = Consumo[number]['metrica'];
  let d = $state<Datos | null>(null);
  let consumo = $state<Consumo>([]);
  let error = $state('');

  const cargar = async () => {
    try {
      [d, consumo] = await Promise.all([
        api('GET', '/api/organizaciones/{id}/derechos', { params: { id } }),
        api('GET', '/api/organizaciones/{id}/consumo', { params: { id } }),
      ]);
      error = '';
    } catch (e) {
      error = mensajeDeError(e);
    }
  };
  $effect(() => {
    void id;
    editando = false;
    void cargar();
  });

  const nombres = $derived(Object.fromEntries((d?.catalogo_modulos ?? []).map((m) => [m.modulo, m.nombre])));
  const nombreModalidad = (c: string | null) => d?.modalidades.find((m) => m.codigo === c)?.nombre ?? c ?? '—';

  // ── Cambiar el derecho ────────────────────────────────────────────────────────────────────────────────────
  let editando = $state(false);
  let f = $state({
    modalidad: 'comercial',
    todos: true,
    modulos: [] as string[],
    desde: '',
    hasta: '',
    dias_gracia: '0',
    estado: 'activo' as 'activo' | 'suspendido',
    origen: 'contrato' as 'contrato' | 'prueba' | 'convenio' | 'interno',
    efectivo_desde: '',
    motivo: '',
  });
  let impacto = $state<Impacto | null>(null);

  function empezar() {
    const v = d?.versiones.find((x) => x.vigente);
    f = {
      modalidad: v?.modalidad ?? 'comercial',
      todos: !v || v.modulos === null,
      modulos: v?.modulos ? [...v.modulos] : [],
      desde: v?.desde ?? fechaLocal(),
      hasta: v?.hasta ?? '',
      dias_gracia: String(v?.dias_gracia ?? 15),
      estado: v?.estado ?? 'activo',
      origen: v?.origen ?? 'contrato',
      efectivo_desde: '',
      motivo: '',
    };
    impacto = null;
    editando = true;
  }

  /** Marca o quita un módulo; al marcar uno, también los que necesita. */
  function marcar(m: string, si: boolean) {
    const necesita = d?.catalogo_modulos.find((x) => x.modulo === m)?.requiere ?? [];
    const quedan = si ? [...new Set([...f.modulos, m, ...necesita])] : f.modulos.filter((x) => x !== m);
    // Al quitar uno, también los que lo necesitan.
    f.modulos = si
      ? quedan
      : quedan.filter(
          (x) => !((d?.catalogo_modulos.find((c) => c.modulo === x)?.requiere ?? []) as string[]).includes(m),
        );
    impacto = null;
  }

  const cuerpo = () => ({
    modalidad: f.modalidad,
    modulos: f.todos ? null : (f.modulos as Datos['catalogo_modulos'][number]['modulo'][]),
    desde: f.desde,
    hasta: f.hasta || null,
    dias_gracia: Number(f.dias_gracia) || 0,
    estado: f.estado,
    origen: f.origen,
    efectivo_desde: f.efectivo_desde,
    motivo: f.motivo.trim(),
  });

  async function simular() {
    try {
      impacto = await api('POST', '/api/organizaciones/{id}/derechos/simular', { params: { id }, body: cuerpo() });
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }

  async function guardar() {
    try {
      const r = await api('POST', '/api/organizaciones/{id}/derechos', { params: { id }, body: cuerpo() });
      avisos.ok(
        f.efectivo_desde && f.efectivo_desde > fechaLocal()
          ? `Programado: la versión ${r.version} vale desde el ${fecha(f.efectivo_desde)}`
          : `Derecho de uso guardado (versión ${r.version})`,
      );
      editando = false;
      await cargar();
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }

  // ── Cuotas ───────────────────────────────────────────────────────────────────────────────────────────────
  const METRICAS: { metrica: Metrica; nombre: string }[] = [
    { metrica: 'personas', nombre: 'Personas' },
    { metrica: 'maquinas', nombre: 'Máquinas y equipos' },
    { metrica: 'cuentas_tecnicas', nombre: 'Cuentas técnicas (integraciones)' },
    { metrica: 'almacenamiento', nombre: 'Almacenamiento de archivos (MB)' },
  ];
  let cuotaEditada = $state<{ metrica: Metrica; aviso: string; limite: string; duro: boolean } | null>(null);
  const cuotaDe = (m: Metrica) => d?.cuotas.find((c) => c.metrica === m) ?? null;
  const ahoraDe = (m: Metrica) => consumo.find((c) => c.metrica === m)?.ahora ?? 0;

  async function guardarCuota() {
    if (!cuotaEditada) return;
    try {
      const c = cuotaEditada;
      await api('PUT', '/api/organizaciones/{id}/cuotas/{metrica}', {
        params: { id, metrica: c.metrica },
        body: {
          aviso: c.aviso === '' ? null : Number(c.aviso),
          limite: c.limite === '' ? null : Number(c.limite),
          duro: c.duro,
        },
      });
      avisos.ok(c.aviso === '' && c.limite === '' ? 'Cuota quitada' : 'Cuota guardada');
      cuotaEditada = null;
      await cargar();
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }

  // ── Correcciones del consumo ─────────────────────────────────────────────────────────────────────────────
  let correccion = $state<{ metrica: Metrica; periodo: string; cantidad: string; motivo: string } | null>(null);
  async function corregir() {
    if (!correccion) return;
    try {
      await api('POST', '/api/organizaciones/{id}/consumo/ajustes', {
        params: { id },
        body: { ...correccion, cantidad: Number(correccion.cantidad), motivo: correccion.motivo.trim() },
      });
      avisos.ok('Corrección añadida');
      correccion = null;
      await cargar();
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }
</script>

{#if error}<p class="error" role="alert">{error}</p>{/if}
{#if d}
  {@const e = d.efectivo}
  <div class="cabeza-seccion">
    <h2 class="doc-seccion">Derecho de uso</h2>
    {#if d.puede_gestionar && !editando}
      <button class="btn" type="button" onclick={empezar}>{d.versiones.length ? 'Cambiar' : 'Poner un derecho'}</button>
    {/if}
  </div>
  <dl class="propiedades resumen">
    <div>
      <dt>Estado</dt>
      <dd><span class="chapa {ESTADO_DERECHO[e.estado]?.tono ?? ''}">{ESTADO_DERECHO[e.estado]?.texto}</span></dd>
    </div>
    {#if e.estado === 'sin_derecho'}
      <div>
        <dt>Qué supone</dt>
        <dd>No se restringe nada: se usan los módulos que estén activados.</dd>
      </div>
    {:else}
      <div>
        <dt>Modalidad</dt>
        <dd>
          {nombreModalidad(e.modalidad)}
          {#if e.ficticia}<span class="muted pequeno">· de práctica: no cuenta en el consumo</span>{/if}
        </dd>
      </div>
      <div>
        <dt>Módulos</dt>
        <dd>{textoModulos(e.modulos, nombres)}</dd>
      </div>
      <div>
        <dt>Hasta</dt>
        <dd>
          {e.hasta ? fecha(e.hasta) : 'Sin fin'}
          {#if e.fin_gracia && e.fin_gracia !== e.hasta}
            <span class="muted pequeno">· se puede seguir trabajando hasta el {fecha(e.fin_gracia)}</span>
          {/if}
        </dd>
      </div>
      {#if !e.propio}<div>
          <dt>Puesto en</dt>
          <dd>{e.de} (se hereda)</dd>
        </div>{/if}
    {/if}
  </dl>
  {#if !d.puede_gestionar}
    <p class="muted pequeno">Los derechos de uso los pone la organización central.</p>
  {/if}

  {#if editando}
    <form
      class="editor"
      onsubmit={(ev) => {
        ev.preventDefault();
        void guardar();
      }}
    >
      <div class="campos">
        <label>
          <span class="muted pequeno">Modalidad</span>
          <select bind:value={f.modalidad} onchange={() => (impacto = null)}>
            {#each d.modalidades as m (m.codigo)}
              <option value={m.codigo}>{m.nombre}{m.ficticia ? ' (de práctica)' : ''}</option>
            {/each}
          </select>
        </label>
        <label>
          <span class="muted pequeno">Origen</span>
          <select bind:value={f.origen}>
            <option value="contrato">Contrato</option>
            <option value="prueba">Prueba</option>
            <option value="convenio">Convenio</option>
            <option value="interno">Uso interno</option>
          </select>
        </label>
        <label>
          <span class="muted pequeno">Desde</span>
          <CampoFecha bind:value={f.desde} required aria-label="Desde" />
        </label>
        <label>
          <span class="muted pequeno">Hasta (vacío, sin fin)</span>
          <CampoFecha bind:value={f.hasta} min={f.desde} aria-label="Hasta" />
        </label>
        <label>
          <span class="muted pequeno">Días de gracia</span>
          <input type="number" inputmode="numeric" min="0" max="180" bind:value={f.dias_gracia} />
        </label>
        <label>
          <span class="muted pequeno">Estado</span>
          <select bind:value={f.estado}>
            <option value="activo">Activo</option>
            <option value="suspendido">Suspendido (solo lectura)</option>
          </select>
        </label>
        <label>
          <span class="muted pequeno">Vale a partir del día (vacío, hoy)</span>
          <CampoFecha bind:value={f.efectivo_desde} min={fechaLocal()} aria-label="Vale a partir del día" />
        </label>
      </div>
      <fieldset class="modulos">
        <legend class="muted pequeno">Módulos</legend>
        <label class="casilla">
          <input type="checkbox" bind:checked={f.todos} onchange={() => (impacto = null)} />
          <span>Todos</span>
        </label>
        {#if !f.todos}
          {#each d.catalogo_modulos as m (m.modulo)}
            <label class="casilla">
              <input
                type="checkbox"
                checked={f.modulos.includes(m.modulo)}
                onchange={(ev) => marcar(m.modulo, ev.currentTarget.checked)}
              />
              <span>{m.nombre}</span>
            </label>
          {/each}
          <p class="muted pequeno">Lo básico (máquinas, órdenes, personas, maestros y panel) siempre está.</p>
        {/if}
      </fieldset>
      <label class="motivo">
        <span class="muted pequeno">Motivo</span>
        <input bind:value={f.motivo} maxlength="300" required placeholder="Por qué cambia (queda en la auditoría)" />
      </label>
      {#if impacto}
        <div class="impacto" role="status">
          {#if impacto.pierde.length}
            {@const enUso = impacto.pierde.filter((p) => p.activado)}
            <p>
              Deja de poder usar: <strong>{impacto.pierde.map((p) => p.nombre).join(', ')}</strong>.
              {#if enUso.length === impacto.pierde.length}
                Todos están activados ahora.
              {:else if enUso.length}
                Están activados ahora: {enUso.map((p) => p.nombre).join(', ')}.
              {/if}
            </p>
          {:else}
            <p>No pierde ningún módulo.</p>
          {/if}
          {#if impacto.heredan.length}
            <p>También afecta a {impacto.heredan.join(', ')}, que lo heredan.</p>
          {/if}
          <p class="muted pequeno">{impacto.nota}</p>
        </div>
      {/if}
      <div class="acciones">
        <button class="btn" type="button" onclick={simular}>Ver qué cambia</button>
        <button class="btn primario" type="submit" disabled={!f.motivo.trim()}>Guardar</button>
        <button class="btn" type="button" onclick={() => (editando = false)}>Cancelar</button>
      </div>
    </form>
  {/if}

  {#if d.versiones.length}
    <h3 class="doc-seccion">Versiones <span class="n">{d.versiones.length}</span></h3>
    <div class="tabla-ancha">
      <table class="fija">
        <colgroup><col style:width="120px" /><col /><col style:width="150px" /><col style:width="28%" /></colgroup>
        <thead>
          <tr><th>Versión</th><th>Modalidad y módulos</th><th>Vigencia</th><th>Motivo</th></tr>
        </thead>
        <tbody>
          {#each d.versiones as v (v.version)}
            <tr>
              <td>
                {v.version}
                {#if v.vigente}<div><span class="chapa bien">Vale hoy</span></div>{/if}
                {#if v.programada}<div><span class="chapa violeta">Desde el {fecha(v.efectivo_desde)}</span></div>{/if}
                {#if v.estado === 'suspendido'}<div><span class="chapa alerta">Suspendido</span></div>{/if}
              </td>
              <td>
                {nombreModalidad(v.modalidad)}
                <div class="muted pequeno">{textoModulos(v.modulos, nombres)}</div>
              </td>
              <td>
                <span class="sin-corte">{fecha(v.desde)}</span> –
                <span class="sin-corte">{v.hasta ? fecha(v.hasta) : 'sin fin'}</span>
                {#if v.dias_gracia}<div class="muted pequeno">+{v.dias_gracia} días de gracia</div>{/if}
              </td>
              <td>
                {v.motivo}
                <div class="muted pequeno">{v.autor ?? '—'} · {fechaHora(v.creado)}</div>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}

  <h2 class="doc-seccion">Cuotas y consumo</h2>
  <p class="muted pequeno">
    Cuenta esta organización y las de debajo, menos los entornos de prueba y las de formación o demostración. Al llegar
    a un límite duro no se da de alta nada más; no se borra nada.
  </p>
  <div class="tabla-ancha">
    <table>
      <thead><tr><th>Qué</th><th>Hay</th><th>Aviso</th><th>Límite</th><th>Cómo va</th><th></th></tr></thead>
      <tbody>
        {#each METRICAS as m (m.metrica)}
          {@const c = cuotaDe(m.metrica)}
          <tr>
            <td>{m.nombre}</td>
            <td>{c ? c.consumo : ahoraDe(m.metrica)}</td>
            {#if cuotaEditada?.metrica === m.metrica}
              <td>
                <input
                  class="corto"
                  type="number"
                  inputmode="numeric"
                  min="0"
                  aria-label="Aviso"
                  bind:value={cuotaEditada.aviso}
                />
              </td>
              <td>
                <input
                  class="corto"
                  type="number"
                  inputmode="numeric"
                  min="0"
                  aria-label="Límite"
                  bind:value={cuotaEditada.limite}
                />
                <label class="casilla pequeno">
                  <input type="checkbox" bind:checked={cuotaEditada.duro} /><span>Duro</span>
                </label>
              </td>
              <td></td>
              <td>
                <button class="btn primario" type="button" onclick={guardarCuota}>Guardar</button>
                <button class="btn" type="button" onclick={() => (cuotaEditada = null)}>Cancelar</button>
              </td>
            {:else}
              <td>{c?.aviso ?? '—'}</td>
              <td>
                {c?.limite ?? '—'}
                {#if c && !c.duro && c.limite !== null}<span class="muted pequeno">(solo avisa)</span>{/if}
                {#if c && !c.propia}<div class="muted pequeno">de {c.de}</div>{/if}
              </td>
              <td>
                {#if c}<span class="chapa {NIVEL_CONSUMO[c.nivel]?.tono}">{NIVEL_CONSUMO[c.nivel]?.texto}</span>{/if}
              </td>
              <td>
                {#if d.puede_gestionar && (!c || c.propia)}
                  <button
                    class="enlace"
                    type="button"
                    onclick={() =>
                      (cuotaEditada = {
                        metrica: m.metrica,
                        aviso: c?.aviso === null || !c ? '' : String(c.aviso),
                        limite: c?.limite === null || !c ? '' : String(c.limite),
                        duro: c?.duro ?? true,
                      })}
                  >
                    {c ? 'Cambiar' : 'Poner cuota'}
                  </button>
                {/if}
              </td>
            {/if}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>

  {#if consumo.some((c) => c.periodos.length)}
    <h3 class="doc-seccion">Consumo medido cada mes</h3>
    <div class="tabla-ancha">
      <table>
        <thead><tr><th>Mes</th><th>Qué</th><th>Medido</th><th>Correcciones</th><th>Total</th></tr></thead>
        <tbody>
          {#each consumo as c (c.metrica)}
            {#each c.periodos as p (p.periodo)}
              <tr>
                <td>{p.periodo}</td>
                <td>{c.nombre}</td>
                <td>{p.medido ?? '—'}</td>
                <td>{p.correcciones ? (p.correcciones > 0 ? `+${p.correcciones}` : p.correcciones) : '—'}</td>
                <td><strong>{p.total}</strong></td>
              </tr>
            {/each}
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
  {#if d.puede_gestionar}
    {#if correccion}
      <form
        class="nueva"
        onsubmit={(ev) => {
          ev.preventDefault();
          void corregir();
        }}
      >
        <select bind:value={correccion.metrica} aria-label="Qué">
          {#each METRICAS as m (m.metrica)}<option value={m.metrica}>{m.nombre}</option>{/each}
        </select>
        <input type="month" bind:value={correccion.periodo} max={fechaLocal().slice(0, 7)} aria-label="Mes" required />
        <input
          class="corto"
          type="number"
          inputmode="numeric"
          bind:value={correccion.cantidad}
          aria-label="Cantidad (+ o −)"
          placeholder="+1 / −1"
          required
        />
        <input bind:value={correccion.motivo} maxlength="300" placeholder="Motivo" aria-label="Motivo" required />
        <button class="btn primario" type="submit" disabled={!correccion.motivo.trim()}>Añadir</button>
        <button class="btn" type="button" onclick={() => (correccion = null)}>Cancelar</button>
      </form>
    {:else}
      <button
        class="enlace"
        type="button"
        onclick={() =>
          (correccion = { metrica: 'personas', periodo: fechaLocal().slice(0, 7), cantidad: '', motivo: '' })}
      >
        Corregir el consumo de un mes
      </button>
    {/if}
    {#each consumo.flatMap((c) => c.ajustes.map((a) => ({ ...a, nombre: c.nombre }))) as a, i (i)}
      <p class="muted pequeno">
        {a.periodo} · {a.nombre}: {a.cantidad > 0 ? '+' : ''}{a.cantidad} · {a.motivo} · {a.autor ?? '—'}, {fechaHora(
          a.creado,
        )}
      </p>
    {/each}
  {/if}
{/if}

<style>
  .cabeza-seccion {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
  }
  .resumen {
    margin-bottom: 8px;
  }
  .editor {
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 12px;
    margin: 8px 0 16px;
    display: grid;
    gap: 12px;
  }
  .campos {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
    gap: 10px;
  }
  .campos label,
  .motivo {
    display: grid;
    gap: 4px;
  }
  .modulos {
    border: 0;
    padding: 0;
    margin: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
    gap: 4px 12px;
  }
  .modulos legend {
    margin-bottom: 4px;
  }
  .modulos p {
    grid-column: 1 / -1;
    margin: 0;
  }
  .casilla {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .impacto {
    border-left: 3px solid var(--aviso, #c80);
    padding: 4px 10px;
  }
  .impacto p {
    margin: 4px 0;
  }
  .acciones,
  .nueva {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
  }
  .corto {
    width: 90px;
  }
  .pequeno {
    font-size: 13px;
  }
  .sin-corte {
    white-space: nowrap;
  }
  td > div > .chapa {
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
</style>
