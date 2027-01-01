<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import CabeceraIndicadores from '#lib/features/indicadores/CabeceraIndicadores.svelte';
  import { rutaDeAviso } from '#lib/features/notificaciones/enlaces.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Los datos que no cuadran o faltan, dónde se corrigen y quién los mira. */
  type Dato = Respuesta<'/api/indicadores/datos'>['comprobaciones'][number]['lista'][number];
  const TIPOS = {
    imposible: { nombre: 'No puede ser', tono: 'alerta' },
    repetido: { nombre: 'Repetido', tono: 'aviso' },
    falta: { nombre: 'Falta', tono: 'gris' },
  };
  let vez = $state(0);
  const datos = $derived((void vez, api('GET', '/api/indicadores/datos')));
  const personas = api('GET', '/api/asignables').catch(() => []);
  let abierto = $state('');
  let que = $state<'mira' | 'buena'>('mira');
  let responsable = $state(0);
  let motivo = $state('');
  const form = new EstadoForm();

  function abrir(clave: string, x: Dato) {
    [abierto, que, responsable, motivo] = [
      `${clave}:${x.objeto_id}`,
      x.buena ? 'buena' : 'mira',
      x.responsable_id ?? 0,
      x.motivo,
    ];
    form.error = '';
  }
  function guardar(e: SubmitEvent, regla: string, objeto_id: number) {
    e.preventDefault();
    void form.run(async () => {
      const buena = que === 'buena';
      await api('PUT', '/api/indicadores/datos', {
        body: { regla, objeto_id, buena, responsable_id: responsable || null, motivo: motivo.trim() },
      });
      avisos.ok(buena ? 'Dado por bueno' : 'Guardado');
      abierto = '';
      vez++;
    });
  }
</script>

<CabeceraIndicadores actual="datos" />
<p class="muted">
  Datos que hacen que los indicadores salgan mal. El programa no cambia ninguno: al corregirlo en su ficha, deja de
  salir aquí.
</p>

{#snippet fila(clave: string, x: Dato, puede: boolean)}
  <li>
    <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- rutaDeAviso() ya la resuelve -->
    <a href={rutaDeAviso(x.enlace)}>{x.que}</a>
    <div class="muted">
      {[x.activo, x.fecha ? fecha(x.fecha) : '', x.responsable ? `lo mira ${x.responsable}` : '', x.motivo]
        .filter(Boolean)
        .join(' · ')}
    </div>
    {#if abierto === `${clave}:${x.objeto_id}`}
      <form class="formulario" onsubmit={(e) => guardar(e, clave, x.objeto_id)}>
        <label class="campo">
          <span>Qué pasa con él</span>
          <select bind:value={que}>
            <option value="mira">Hay que mirarlo</option>
            <option value="buena">Está bien así</option>
          </select>
        </label>
        {#if que === 'mira'}
          <label class="campo">
            <span>Quién lo mira</span>
            <select bind:value={responsable}>
              <option value={0}>Nadie todavía</option>
              {#await personas then l}{#each l as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}{/await}
            </select>
          </label>
        {/if}
        <label class="campo">
          <span>{que === 'buena' ? 'Por qué' : 'Nota'}</span>
          <input maxlength="500" required={que === 'buena'} placeholder="Añadir" bind:value={motivo} />
        </label>
        {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
        <div class="fila">
          <button class="btn primario" disabled={form.ocupado}>Guardar</button>
          <button class="btn sutil" type="button" onclick={() => (abierto = '')}>Cancelar</button>
        </div>
      </form>
    {:else if puede}
      <button class="btn sutil" type="button" onclick={() => abrir(clave, x)}>
        {x.buena || x.responsable_id ? 'Cambiar' : 'Revisar'}
      </button>
    {/if}
  </li>
{/snippet}

<Cargando promesa={datos}>
  {#snippet children(d)}
    {@const mal = d.comprobaciones.filter((c) => c.por_revisar)}
    {@const buenos = d.comprobaciones.filter((c) => c.lista.some((x) => x.buena))}
    {#each mal as c (c.clave)}
      {@const lista = c.lista.filter((x) => !x.buena)}
      <details open={lista.length <= 5}>
        <summary>
          <span class="chapa {TIPOS[c.tipo].tono}">{TIPOS[c.tipo].nombre}</span>
          <strong>{c.nombre}</strong> <span class="muted">{c.por_revisar}</span>
        </summary>
        <p class="muted">{c.arreglo}</p>
        <ul>
          {#each lista as x (x.objeto_id)}{@render fila(c.clave, x, d.puede_revisar)}{/each}
        </ul>
        {#if c.por_revisar > lista.length}<p class="muted">Salen los {lista.length} más recientes.</p>{/if}
      </details>
    {:else}
      <p>Todo cuadra: no hay ningún dato por revisar.</p>
    {/each}
    {#if buenos.length}
      <details>
        <summary><strong>Dados por buenos</strong></summary>
        {#each buenos as c (c.clave)}
          <h3>{c.nombre}</h3>
          <ul>
            {#each c.lista.filter((x) => x.buena) as x (x.objeto_id)}{@render fila(c.clave, x, d.puede_revisar)}{/each}
          </ul>
        {/each}
      </details>
    {/if}
    <p class="muted">
      Se comprueban {d.comprobaciones.length} cosas. Lo que cambió en un mes ya cerrado se ve en
      <a href={resolve('/indicadores/cierres')}>Meses cerrados</a>.
    </p>
  {/snippet}
</Cargando>

<style>
  details {
    margin: 0 0 14px;
  }
  summary {
    cursor: pointer;
  }
  ul {
    display: grid;
    gap: 10px;
    padding-left: 18px;
  }
</style>
