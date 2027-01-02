<script lang="ts" module>
  const ETIQUETA = { ok: 'Bien', mal: 'Mal', na: 'No aplica' } as const;
</script>

<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import SelectorInstrumento from '#lib/features/instrumentos/SelectorInstrumento.svelte';
  import { ACEPTA_TODO } from '#lib/features/adjuntos/elegidos.ts';
  import { subirArchivo } from '#lib/features/adjuntos/subir.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { conFicha } from '#lib/features/usuarios/ficha-breve.svelte.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaHora, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { type Contestacion, limites, type Paso, queToca } from './pasos.ts';
  import { aGuardar, type Fila, filasDe } from './tabla.ts';
  import TablaPaso from './TablaPaso.svelte';

  type Tarea = Paso;

  /**
   * El checklist de la gama, copiado en la orden. Las comprobaciones se marcan bien / mal / no aplica; las medidas
   * se escriben y el resultado sale solo según sus límites; en los demás se elige, se escribe o se pone una fecha. Los que
   * dependen de otro salen cuando toca. Se rellena con la orden en curso. Con `alProbar` no se guarda nada.
   */
  let {
    ordenId,
    tareas,
    editable,
    alCambiar,
    alProbar,
    decide = false,
    firma,
  }: {
    ordenId: number;
    tareas: Tarea[];
    editable: boolean;
    alCambiar: () => void;
    /** Puede decir qué se hace con lo que ha salido mal. */
    decide?: boolean;
    /** Puede firmar. `trabaja`: es quien hace el trabajo, que no firma los pasos que tiene que firmar otra persona. */
    firma?: { yo: number; trabaja: boolean };
    alProbar?: (t: Tarea, c: Contestacion) => void;
  } = $props();
  const pasos = $derived(queToca(tareas));
  const porVer = $derived(tareas.length - pasos.tocan.length - pasos.descartados.length);
  const escritos = $state<Record<number, string>>({});
  const loEscrito = (t: Tarea) => escritos[t.id] ?? t.respuesta;
  const form = new EstadoForm();
  const valores = $state<Record<number, number | null>>({});
  // El aparato elegido en cada medida. Si no se toca, se propone el de la última medida en la misma unidad.
  const aparatos = $state<Record<number, number>>({});
  const conCual = (t: Tarea) =>
    aparatos[t.id] ??
    t.instrumento_id ??
    tareas.findLast((x) => x.unidad === t.unidad && x.instrumento_id)?.instrumento_id ??
    0;

  const cuanto = (t: Tarea) => (t.id in valores ? valores[t.id]! : t.valor);

  let dejando = $state<number | null>(null);
  let porQue = $state('');
  function decidir(t: Tarea, queda: 'arreglado' | 'orden' | 'asi', nota = '') {
    const recargar = alCambiar;
    void form.run(async () => {
      const r = await api('POST', '/api/ordenes/{id}/tareas/{tarea}/queda', {
        params: { id: ordenId, tarea: t.id },
        body: { queda, nota },
      });
      [dejando, porQue] = [null, ''];
      avisos.ok(r.orden_id ? `Creada la orden ${r.orden_id} para arreglarlo` : 'Apuntado');
      recargar();
    });
  }

  // Las tablas que se están rellenando. Lo demás, como está guardado.
  const tablas = $state<Record<number, Fila[]>>({});
  const enTabla = (t: Tarea) => tablas[t.id] ?? filasDe(t);
  const igual = (t: Tarea) => JSON.stringify(aGuardar(enTabla(t))) === JSON.stringify(aGuardar(t.filas));

  let negando = $state<number | null>(null);
  let queFalla = $state('');
  const puedeFirmar = (t: Tarea) => Boolean(alProbar || (firma && !(t.firma_otro && firma.trabaja)));
  function firmar(t: Tarea, body: { conforme?: boolean; nota?: string; quitar?: boolean }) {
    const nota = body.nota?.trim() ?? '';
    [negando, queFalla] = [null, ''];
    if (alProbar) return alProbar(t, body.quitar ? { resultado: '' } : { resultado: body.conforme ? 'ok' : 'mal' });
    const recargar = alCambiar;
    void form.run(async () => {
      await api('POST', '/api/ordenes/{id}/tareas/{tarea}/firma', {
        params: { id: ordenId, tarea: t.id },
        body: { ...body, nota },
      });
      avisos.ok(body.quitar ? 'Firma quitada' : 'Firmado');
      recargar();
    });
  }

  /** Una foto del paso o, en los que piden un archivo, el archivo, que ya lo deja hecho. */
  function foto(t: Tarea, e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const archivo = input.files?.[0];
    input.value = '';
    if (!archivo) return;
    const recargar = alCambiar;
    void form.run(async () => {
      await subirArchivo('orden', ordenId, archivo, t.id);
      if (t.tipo === 'archivo' && t.resultado !== 'ok')
        await api('PUT', '/api/ordenes/{id}/tareas/{tarea}', {
          params: { id: ordenId, tarea: t.id },
          body: { resultado: 'ok' },
        });
      avisos.ok(t.tipo === 'archivo' ? 'Archivo añadido' : 'Foto añadida');
      recargar();
    });
  }

  function marcar(t: Tarea, body: Contestacion) {
    if (alProbar) return alProbar(t, body);
    const params = { id: ordenId, tarea: t.id };
    const antes = {
      ...{ resultado: t.resultado, valor: t.valor, respuesta: t.respuesta },
      instrumento_id: t.instrumento_id,
      filas: aGuardar(t.filas),
    };
    const recargar = alCambiar;
    void form.run(async () => {
      const r = await api('PUT', '/api/ordenes/{id}/tareas/{tarea}', { params, body });
      avisos.hecho(
        r.resultado
          ? `Tarea marcada: ${ETIQUETA[r.resultado].toLowerCase()}`
          : body.filas?.length
            ? 'Guardado. Falta acabar la tabla'
            : 'Tarea sin marcar',
        async () => {
          await api('PUT', '/api/ordenes/{id}/tareas/{tarea}', { params, body: antes });
          delete valores[t.id];
          delete escritos[t.id];
          delete tablas[t.id];
        },
        recargar,
      );
      delete tablas[t.id];
      recargar();
    });
  }
  const hechas = $derived(pasos.tocan.filter((t) => t.resultado).length);
</script>

{#snippet noAplica(t: Tarea)}
  {#if editable || t.resultado === 'na'}
    <button
      class="btn sutil"
      class:primario={t.resultado === 'na'}
      type="button"
      aria-pressed={t.resultado === 'na'}
      disabled={!editable || form.ocupado}
      onclick={() => marcar(t, { resultado: t.resultado === 'na' ? '' : 'na' })}
    >
      No aplica
    </button>
  {/if}
{/snippet}

<section>
  <h2>Checklist <span class="muted">({hechas} de {pasos.tocan.length})</span></h2>
  {#if !editable && hechas < pasos.tocan.length}
    <p class="muted">Se rellena con la orden en curso, por quien trabaja en ella.</p>
  {/if}
  <ol class="tareas">
    {#each pasos.tocan as t, i (t.id)}
      {#if t.apartado !== (pasos.tocan[i - 1]?.apartado ?? '')}<li class="apartado">{t.apartado || 'Lo demás'}</li>{/if}
      <li class:mal={t.resultado === 'mal'} class:bien={t.resultado === 'ok'}>
        <div class="texto">
          {t.texto}
          {#if t.tipo === 'medida'}<span class="muted"> · {limites(t)}</span>{/if}
          {#if t.opcional}<span class="muted"> · si se puede</span>{/if}
          {#if t.ayuda}<div class="muted pequeno ayuda">{t.ayuda}</div>{/if}
          {#if t.resultado && t.usuario && t.tipo !== 'firma'}<div class="muted pequeno">
              <span {...conFicha(t.usuario_id, t.usuario)}>{t.usuario}</span>{t.instrumento
                ? `, con ${t.instrumento}`
                : ''}
            </div>{/if}
          {#if t.en_duda}<div class="pequeno">
              <span class="chapa alerta">En duda</span> El aparato con el que se midió no medía bien.
            </div>{/if}
          {#if editable && t.tipo === 'medida' && t.exige_aparato && !t.resultado}<div class="muted pequeno">
              Hay que decir con qué aparato se mide.
            </div>{/if}
        </div>
        {#if t.tipo !== 'archivo' && (t.exige_foto || t.fotos)}
          {#if editable && !alProbar}
            <label class="btn sutil" class:falta={t.exige_foto && !t.fotos}>
              <Icono nombre="camera" tamano={15} />{t.fotos
                ? `${t.fotos} ${t.fotos === 1 ? 'foto' : 'fotos'}`
                : 'Hacer la foto'}
              <input
                type="file"
                accept="image/*"
                hidden
                disabled={form.ocupado}
                aria-label={`Foto de «${t.texto}»`}
                onchange={(e) => foto(t, e)}
              />
            </label>
          {:else}
            <span class="muted pequeno">
              {t.fotos ? `${t.fotos} ${t.fotos === 1 ? 'foto' : 'fotos'}` : 'Pide una foto'}
            </span>
          {/if}
        {/if}
        {#if t.tipo === 'opcion'}
          <span class="fila" role="group" aria-label={t.texto}>
            {#each t.opciones as o (o.texto)}
              <button
                class="btn"
                class:primario={t.respuesta === o.texto}
                type="button"
                aria-pressed={t.respuesta === o.texto}
                disabled={!editable || form.ocupado}
                onclick={() => marcar(t, t.respuesta === o.texto ? { resultado: '' } : { respuesta: o.texto })}
              >
                {o.texto}
              </button>
            {/each}
            {@render noAplica(t)}
          </span>
        {:else if t.tipo === 'texto' || t.tipo === 'fecha'}
          <span class="fila escribe">
            {#if editable}
              {#if t.tipo === 'fecha'}
                <input
                  type="date"
                  aria-label={t.texto}
                  value={loEscrito(t)}
                  oninput={(e) => (escritos[t.id] = e.currentTarget.value)}
                />
              {:else}
                <textarea
                  rows="2"
                  maxlength="1000"
                  aria-label={t.texto}
                  value={loEscrito(t)}
                  oninput={(e) => (escritos[t.id] = e.currentTarget.value)}></textarea>
              {/if}
              <button
                class="btn"
                type="button"
                disabled={form.ocupado || loEscrito(t).trim() === t.respuesta}
                onclick={() => marcar(t, { respuesta: loEscrito(t) })}
              >
                Apuntar
              </button>
            {:else if t.respuesta}
              <strong class="ayuda">{t.tipo === 'fecha' ? fecha(t.respuesta) : t.respuesta}</strong>
            {/if}
            {@render noAplica(t)}
          </span>
        {:else if t.tipo === 'archivo'}
          <span class="fila">
            {#if t.archivos}<span class="muted pequeno">
                {t.archivos === 1 ? '1 archivo' : `${t.archivos} archivos`}, abajo en «Fotos y documentos»
              </span>{/if}
            {#if editable && alProbar}
              <button
                class="btn"
                type="button"
                onclick={() => marcar(t, { resultado: t.resultado === 'ok' ? '' : 'ok' })}
              >
                {t.resultado === 'ok' ? 'Quitar el archivo' : 'Dejar un archivo'}
              </button>
            {:else if editable}
              <label class="btn" class:falta={!t.archivos && t.resultado === 'ok'}>
                <Icono nombre="file-text" tamano={15} />{t.archivos ? 'Añadir otro' : 'Dejar el archivo'}
                <input
                  type="file"
                  accept={ACEPTA_TODO}
                  hidden
                  disabled={form.ocupado}
                  aria-label={`Archivo de «${t.texto}»`}
                  onchange={(e) => foto(t, e)}
                />
              </label>
              {#if t.archivos && t.resultado !== 'ok'}
                <button
                  class="btn"
                  type="button"
                  disabled={form.ocupado}
                  onclick={() => marcar(t, { resultado: 'ok' })}
                >
                  Ya está
                </button>
              {/if}
            {/if}
            {@render noAplica(t)}
          </span>
        {:else if t.tipo === 'firma'}
          <span class="fila">
            {#if t.resultado === 'ok' || t.resultado === 'mal'}
              <span>
                <strong class="ayuda">{t.respuesta || (t.resultado === 'ok' ? 'Conforme' : 'No conforme')}</strong>
                {#if t.usuario}<span class="muted pequeno">
                    {t.usuario}{t.hecho ? `, ${fechaHora(t.hecho)}` : ''}
                  </span>{/if}
              </span>
              {#if alProbar || (firma && t.usuario_id === firma.yo)}
                <button
                  class="btn sutil"
                  type="button"
                  disabled={form.ocupado}
                  onclick={() => firmar(t, { quitar: true })}
                >
                  Quitar la firma
                </button>
              {/if}
            {:else if !puedeFirmar(t)}
              <span class="muted pequeno">
                {firma?.trabaja || editable ? 'Lo firma otra persona, no quien hace el trabajo' : 'Sin firmar'}
              </span>
            {:else if negando === t.id}
              <input
                class="porque"
                maxlength="500"
                placeholder="Qué no está bien"
                aria-label="Qué no está bien"
                bind:value={queFalla}
              />
              <button
                class="btn primario"
                type="button"
                disabled={form.ocupado || !queFalla.trim()}
                onclick={() => firmar(t, { conforme: false, nota: queFalla })}
              >
                Firmar
              </button>
              <button class="btn sutil" type="button" onclick={() => (negando = null)}>Cancelar</button>
            {:else}
              <button class="btn" type="button" disabled={form.ocupado} onclick={() => firmar(t, { conforme: true })}>
                <Icono nombre="pencil" tamano={15} />Firmar que está bien
              </button>
              <button class="btn sutil" type="button" onclick={() => ([negando, queFalla] = [t.id, ''])}>
                No está bien
              </button>
            {/if}
          </span>
        {:else if t.tipo === 'tabla' && t.tabla}
          <div class="rellena">
            {#if t.resultado !== 'na' && (editable || t.filas.length)}
              <TablaPaso
                tabla={t.tabla}
                filas={enTabla(t)}
                titulo={t.texto}
                {editable}
                alCambiar={(f) => (tablas[t.id] = f)}
              />
            {/if}
            <span class="fila">
              {#if editable && t.resultado !== 'na'}
                <button
                  class="btn"
                  type="button"
                  disabled={form.ocupado || igual(t)}
                  onclick={() => marcar(t, { filas: aGuardar(enTabla(t)) })}
                >
                  Guardar la tabla
                </button>
              {/if}
              {#if t.resultado === 'ok' || t.resultado === 'mal'}
                <span class="chapa {t.resultado === 'mal' ? 'alerta' : 'bien'}">{ETIQUETA[t.resultado]}</span>
              {:else if t.filas.length}<span class="chapa aviso">Sin acabar</span>{/if}
              {@render noAplica(t)}
            </span>
          </div>
        {:else if t.tipo === 'medida'}
          <span class="fila">
            {#if editable}
              {#if t.unidad && !alProbar}
                <SelectorInstrumento
                  unidad={t.unidad}
                  etiqueta={`Con qué se mide «${t.texto}»`}
                  bind:valor={() => conCual(t), (v) => (aparatos[t.id] = v)}
                />
              {/if}
              <input
                type="number"
                step="any"
                aria-label={`Valor de «${t.texto}»`}
                value={valores[t.id] ?? t.valor ?? ''}
                oninput={(e) => (valores[t.id] = e.currentTarget.value === '' ? null : Number(e.currentTarget.value))}
              />
              <button
                class="btn"
                type="button"
                disabled={form.ocupado || cuanto(t) === null || (!(t.id in valores) && !(t.id in aparatos))}
                onclick={() => marcar(t, { valor: cuanto(t), instrumento_id: conCual(t) || null })}
              >
                Apuntar
              </button>
              <button
                class="btn sutil"
                type="button"
                disabled={form.ocupado}
                onclick={() => marcar(t, { resultado: 'na' })}
              >
                No aplica
              </button>
            {:else if t.valor !== null}
              <strong>{numero(t.valor, 3)} {t.unidad}</strong>
            {/if}
            {#if t.resultado}<span class="chapa {t.resultado === 'mal' ? 'alerta' : 'bien'}">
                {ETIQUETA[t.resultado]}
              </span>{/if}
          </span>
        {:else}
          <span class="fila" role="group" aria-label={t.texto}>
            {#each ['ok', 'mal', 'na'] as const as r (r)}
              <button
                class="btn"
                class:primario={t.resultado === r}
                type="button"
                aria-pressed={t.resultado === r}
                disabled={!editable || form.ocupado}
                onclick={() => marcar(t, { resultado: t.resultado === r ? '' : r })}
              >
                {ETIQUETA[r]}
              </button>
            {/each}
          </span>
        {/if}
        {#if t.resultado === 'mal' && !alProbar && (t.queda || decide)}
          <div class="queda">
            {#if t.queda === 'orden'}
              <span>
                Para arreglarlo:
                {#if t.queda_orden_id}<a href={resolve('/ordenes/[id]', { id: String(t.queda_orden_id) })}>
                    orden {t.queda_orden_id}
                  </a>{:else}otra orden{/if}
              </span>
            {:else if t.queda}
              <span>
                {t.queda === 'arreglado' ? 'Se arregló en el momento' : 'Se deja así'}{t.queda_nota
                  ? `: ${t.queda_nota}`
                  : ''}
                {#if t.queda_usuario}<span class="muted">· {t.queda_usuario}</span>{/if}
              </span>
            {:else}
              <span>¿Qué se hace con esto?</span>
            {/if}
            {#if decide && t.queda !== 'orden'}
              {#if dejando === t.id}
                <input
                  class="porque"
                  maxlength="500"
                  placeholder="Por qué se deja así"
                  aria-label="Por qué se deja así"
                  bind:value={porQue}
                />
                <button
                  class="btn"
                  type="button"
                  disabled={form.ocupado || !porQue.trim()}
                  onclick={() => decidir(t, 'asi', porQue.trim())}
                >
                  Apuntar
                </button>
                <button class="btn sutil" type="button" onclick={() => (dejando = null)}>Cancelar</button>
              {:else}
                {#if t.queda !== 'arreglado'}
                  <button class="btn" type="button" disabled={form.ocupado} onclick={() => decidir(t, 'arreglado')}>
                    Ya está arreglado
                  </button>
                {/if}
                <button class="btn" type="button" disabled={form.ocupado} onclick={() => decidir(t, 'orden')}>
                  Abrir otra orden
                </button>
                {#if t.queda !== 'asi'}
                  <button class="btn sutil" type="button" onclick={() => ([dejando, porQue] = [t.id, ''])}>
                    Dejarlo así
                  </button>
                {/if}
              {/if}
            {/if}
          </div>
        {/if}
      </li>
    {/each}
  </ol>
  {#if porVer && editable}
    <p class="muted pequeno">Según lo que contestes, pueden salir más pasos.</p>
  {:else if pasos.descartados.length && !editable}
    <p class="muted pequeno">
      {pasos.descartados.length === 1
        ? 'Hay 1 paso que no ha hecho falta.'
        : `Hay ${pasos.descartados.length} pasos que no han hecho falta.`}
    </p>
  {/if}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
</section>

<style>
  .tareas {
    display: grid;
    gap: 6px;
    padding-left: 20px;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    border-left: 3px solid transparent;
  }
  li.bien {
    border-left-color: var(--ok);
  }
  li.mal {
    border-left-color: var(--danger);
  }
  .texto {
    flex: 1 1 260px;
  }
  input[type='number'] {
    width: 110px;
  }
  .queda {
    flex: 1 1 100%;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    font-size: 13.5px;
  }
  .rellena {
    flex: 1 1 100%;
    min-width: 0;
    display: grid;
    gap: 8px;
  }
  .porque {
    flex: 1 1 220px;
    min-width: 0;
  }
  .apartado {
    padding: 10px 8px 2px;
    font-weight: 600;
  }
  .ayuda {
    white-space: pre-line;
  }
  .escribe {
    flex: 0 1 380px;
  }
  .escribe textarea {
    flex: 1 1 200px;
    min-width: 0;
  }
  .falta {
    color: var(--danger);
  }
  .pequeno {
    font-size: 12px;
  }
</style>
