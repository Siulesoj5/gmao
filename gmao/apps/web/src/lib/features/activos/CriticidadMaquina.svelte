<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { NIVELES_CRITICIDAD } from './etiquetas.ts';

  type Activo = Respuesta<'/api/activos/{id}'>;

  /** Por qué la máquina es más o menos importante: su última evaluación, las de antes y hacer otra. */
  let { activo, puedeEditar, alGuardar }: { activo: Activo; puedeEditar: boolean; alGuardar: () => void } = $props();
  const evaluaciones = $derived.by(() => {
    void activo.version;
    return api('GET', '/api/activos/{id}/criticidad', { params: { id: activo.id } });
  });

  const ESCALA = ['', '1: no importa', '2: poco', '3: bastante', '4: mucho', '5: muy grave'];
  let metodo = $state.raw<Respuesta<'/api/criticidad/metodo'> | null>(null);
  let puntos = $state<Record<string, number>>({});
  let evidencias = $state('');
  let revisar = $state('');
  const form = new EstadoForm();

  function abrir() {
    void form.run(async () => {
      const [m, antes] = await Promise.all([api('GET', '/api/criticidad/metodo'), evaluaciones]);
      const previos = new Map((antes[0]?.puntos ?? []).map((p) => [p.clave, p.puntos]));
      puntos = Object.fromEntries(m.criterios.map((x) => [x.clave, previos.get(x.clave) ?? 0]));
      [evidencias, revisar] = ['', ''];
      metodo = m;
    });
  }
  function enviar(e: SubmitEvent) {
    e.preventDefault();
    const m = metodo!;
    void form.run(async () => {
      const r = await api('POST', '/api/activos/{id}/criticidad', {
        params: { id: activo.id },
        body: { version: m.version, puntos, evidencias: evidencias.trim(), revisar: revisar || null },
      });
      avisos.ok(`Criticidad ${NIVELES_CRITICIDAD[r.nivel].nombre.toLowerCase()}`);
      metodo = null;
      alGuardar();
    });
  }
</script>

<section>
  <h2>Criticidad <span class="muted sub">· cuánto importa si falla</span></h2>
  <Cargando promesa={evaluaciones}>
    {#snippet children(lista)}
      {@const u = lista[0]}
      {#if u}
        <p>
          <span class="chapa {NIVELES_CRITICIDAD[u.nivel].tono}">{NIVELES_CRITICIDAD[u.nivel].nombre}</span>
          Media {numero(u.media, 2)} de 5{u.por_veto ? `. Es crítica por: ${u.por_veto}` : ''}
        </p>
        <ul>
          {#each u.puntos as p (p.clave)}
            <li>
              <span>{p.nombre}</span>
              <meter min="0" max="5" value={p.puntos} aria-label={p.nombre}></meter>
              <span class="num">{p.puntos}</span>
            </li>
          {/each}
        </ul>
        <p>{u.evidencias}</p>
        <p class="muted">
          {fecha(u.creado)}{u.persona ? ` · ${u.persona}` : ''}{u.revisar ? ` · se revisa el ${fecha(u.revisar)}` : ''}
        </p>
        {#if lista.length > 1}
          <details>
            <summary>Evaluaciones de antes</summary>
            {#each lista.slice(1) as x (x.id)}
              <p class="muted">
                {fecha(x.creado)} · {NIVELES_CRITICIDAD[x.nivel].nombre}, media {numero(x.media, 2)} · {x.evidencias}
              </p>
            {/each}
          </details>
        {/if}
      {:else}
        <p class="muted">Sin evaluar: la letra {activo.criticidad} de su ficha se puso a mano.</p>
      {/if}
    {/snippet}
  </Cargando>

  {#if metodo}
    <form class="formulario" onsubmit={enviar}>
      {#each metodo.criterios as x (x.clave)}
        <label class="campo">
          <span><Icono nombre="gauge" tamano={16} />{x.nombre}</span>
          <select required bind:value={() => puntos[x.clave] || '', (v) => (puntos[x.clave] = Number(v))}>
            <option value="">Elige</option>
            {#each [1, 2, 3, 4, 5] as n (n)}<option value={n}>{ESCALA[n]}</option>{/each}
          </select>
          {#if x.veto}<small class="muted">Con {x.veto} o más, la máquina es crítica sin mirar lo demás.</small>{/if}
        </label>
      {/each}
      <label class="campo">
        <span><Icono nombre="file-text" tamano={16} />En qué te basas</span>
        <textarea required rows="3" maxlength="1000" bind:value={evidencias}></textarea>
      </label>
      <label class="campo">
        <span><Icono nombre="calendar" tamano={16} />Cuándo se revisa</span><CampoFecha bind:value={revisar} />
      </label>
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      <div class="fila">
        <button class="btn primario" disabled={form.ocupado}>Guardar la evaluación</button>
        <button class="btn sutil" type="button" onclick={() => (metodo = null)}>Cancelar</button>
      </div>
    </form>
  {:else}
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <p class="fila">
      {#if puedeEditar}
        <button class="btn" type="button" disabled={form.ocupado} onclick={abrir}>
          {activo.criticidad_nivel ? 'Evaluarla otra vez' : 'Evaluarla'}
        </button>
      {/if}
      <a href={resolve('/activos/criterios')}>Ver los criterios</a>
    </p>
  {/if}
</section>

<style>
  .sub {
    font-weight: 400;
    font-size: 15px;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 0 0 12px;
    max-width: 520px;
  }
  li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 120px 20px;
    gap: 12px;
    align-items: center;
    padding: 4px 0;
  }
  meter {
    width: 100%;
  }
  details {
    margin-bottom: 12px;
  }
</style>
