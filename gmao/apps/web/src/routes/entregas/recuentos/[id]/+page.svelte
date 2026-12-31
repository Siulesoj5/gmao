<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Contar from '#lib/features/entregas/Contar.svelte';
  import { deQue, vaRecuento } from '#lib/features/entregas/vista.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Un recuento, persona a persona: lo contado, lo que falta y lo que no cuadra. */
  type Ficha = Respuesta<'/api/entregas/recuentos/{id}'>;
  type Linea = Ficha['lineas'][number];
  const QUE = { perdido: 'Se ha perdido', desechado: 'Se tiró porque ya no valía', correcta: 'La cuenta estaba mal' };
  const id = $derived(Number(page.params.id));
  let k = $state.raw<Ficha | null>(null);
  let solo = $state(false);
  let resolviendo = $state<number | null>(null);
  let que = $state<keyof typeof QUE>('perdido');
  let nota = $state('');
  let cerrando = $state(false);
  let justificacion = $state('');
  const form = new EstadoForm();
  const leer = async () => {
    k = await api('GET', '/api/entregas/recuentos/{id}', { params: { id } });
  };
  const carga = $derived((void id, leer()));
  const noCuadra = (l: Linea) => l.contada !== null && l.contada !== l.esperada && l.resolucion === null;
  const falta = (l: Linea) => l.contada === null && l.quedan > 0;
  const personas = $derived.by(() => {
    const ls = (k?.lineas ?? []).filter((l) => !solo || noCuadra(l) || falta(l));
    return [...new Set(ls.map((l) => l.persona_id))].map((p) => {
      const suyas = ls.filter((l) => l.persona_id === p);
      return { id: p, nombre: suyas[0]!.persona, lineas: suyas };
    });
  });
  const dicho = (l: Linea) =>
    l.contada === null
      ? l.quedan > 0
        ? 'Sin contar'
        : 'Ya lo ha devuelto'
      : `Hay ${numero(l.contada)} de ${numero(l.esperada)}`;
  const tono = (l: Linea) => (noCuadra(l) ? 'alerta' : falta(l) ? 'aviso' : l.contada === l.esperada ? 'bien' : '');
  function abrir(l: Linea) {
    [resolviendo, que, nota] = [l.id, l.contada! > l.esperada ? 'correcta' : 'perdido', ''];
    form.error = '';
  }
  const resolver = (e: SubmitEvent, l: Linea) => {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/entregas/recuentos/{id}/lineas/{linea}/resolver', {
        params: { id, linea: l.id },
        body: { que, nota: nota.trim() },
      });
      avisos.ok('Apuntado');
      resolviendo = null;
      await leer();
    });
  };
  const cerrar = (e: SubmitEvent) => {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/entregas/recuentos/{id}/cerrar', {
        params: { id },
        body: { justificacion: justificacion.trim() },
      });
      avisos.ok('Recuento cerrado');
      cerrando = false;
      await leer();
    });
  };
</script>

<p><a href={resolve('/entregas/recuentos')}>← Recuentos</a></p>
<Cargando promesa={carga}>
  {#if k}
    {@const v = vaRecuento(k)}
    <h1>{k.nombre}</h1>
    <p class="muted">
      {k.alcance}. Empezado el {fecha(k.creado)}{k.creado_por ? ` por ${k.creado_por}` : ''}{k.cerrado
        ? `, cerrado el ${fecha(k.cerrado)}${k.cerrado_por ? ` por ${k.cerrado_por}` : ''}`
        : ''}.
    </p>
    {#if k.justificacion}<p>Se cerró sin contarlo todo: {k.justificacion}</p>{/if}
    <div class="fila">
      <span class="chapa {v.tono}">{v.texto}</span>
      <label class="opcion"><input type="checkbox" bind:checked={solo} />Solo lo que está pendiente</label>
      {#if !k.cerrado && !cerrando}
        <button class="btn" type="button" onclick={() => ((cerrando = true), (form.error = ''))}>Cerrar</button>
      {/if}
    </div>
    {#if cerrando}
      <form class="formulario" onsubmit={cerrar}>
        {#if k.resumen.faltan}
          <label class="campo">
            Por qué se cierra con {k.resumen.faltan} sin contar
            <input required maxlength="500" bind:value={justificacion} />
          </label>
        {/if}
        {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
        <div class="fila">
          <button class="btn primario" disabled={form.ocupado}>Cerrar el recuento</button>
          <button class="btn" type="button" onclick={() => (cerrando = false)}>Cancelar</button>
        </div>
      </form>
    {/if}
    {#each personas as p (p.id)}
      <h2><a href={resolve('/entregas/[id]', { id: String(p.id) })}>{p.nombre}</a></h2>
      <ul>
        {#each p.lineas as l (l.id)}
          <li>
            <div>
              {deQue(l)} <span class="chapa {tono(l)}">{dicho(l)}</span>
              {#if l.nota}<div class="muted">{l.nota}</div>{/if}
              {#if l.resolucion}
                <div class="muted">{QUE[l.resolucion]}: {l.resolucion_nota} ({l.resuelta_por})</div>
              {/if}
            </div>
            {#if !k.cerrado}
              {#if resolviendo === l.id}
                <form class="formulario" onsubmit={(e) => resolver(e, l)}>
                  <label class="campo">
                    Qué ha pasado
                    <select bind:value={que}>
                      {#each Object.entries(QUE) as [c, n] (c)}
                        {#if c === 'correcta' || l.contada! < l.esperada}<option value={c}>{n}</option>{/if}
                      {/each}
                    </select>
                  </label>
                  <label class="campo">Explícalo <input required maxlength="300" bind:value={nota} /></label>
                  {#if que !== 'correcta'}
                    <p class="muted">
                      Lo que falta ({numero(l.esperada - l.contada!)}) deja de constar a su nombre. No se descuenta nada
                      a nadie.
                    </p>
                  {/if}
                  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
                  <div class="fila">
                    <button class="btn primario" disabled={form.ocupado}>Guardar</button>
                    <button class="btn" type="button" onclick={() => (resolviendo = null)}>Cancelar</button>
                  </div>
                </form>
              {:else if noCuadra(l)}
                <button class="btn" type="button" aria-label="Resolver {deQue(l)}" onclick={() => abrir(l)}>
                  Resolver
                </button>
              {:else if falta(l)}
                <Contar linea={l} alGuardar={leer} />
              {/if}
            {/if}
          </li>
        {/each}
      </ul>
    {:else}<p class="muted">Nada pendiente.</p>{/each}
  {/if}
</Cargando>

<style>
  .fila {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 16px;
  }
  .opcion {
    display: inline-flex;
    gap: 6px;
    align-items: center;
  }
  ul {
    list-style: none;
    padding: 0;
    max-width: 820px;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 8px 16px;
    padding: 10px 0;
    border-bottom: 1px solid var(--border);
  }
  form {
    width: 100%;
    max-width: 520px;
  }
</style>
