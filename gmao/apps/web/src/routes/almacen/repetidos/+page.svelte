<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api, type Esquema, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import SelectorRepuesto from '#lib/features/almacen/SelectorRepuesto.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Repuestos que parecen el mismo. De cada pareja se dice en qué se diferencian, y deja de salir, o se juntan: se
   * elige cuál se queda, se ve antes lo que pasaría y se confirma diciendo por qué. No se puede deshacer.
   */
  const sesion = leerSesion();
  const junta = sesion.puede('catalogos.gestionar');
  let version = $state(0);
  const repetidos = $derived.by(() => {
    void version;
    return api('GET', '/api/almacen/repetidos');
  });
  type Previa = Respuesta<'/api/almacen/repetidos/juntar'>;
  const PORQUE = { codigo: 'Mismo código', referencia: 'Misma referencia', descripcion: 'Misma descripción' };

  let queda = $state(Number(page.url.searchParams.get('queda')) || 0);
  let quita = $state(Number(page.url.searchParams.get('quita')) || 0);
  let previa = $state.raw<Previa | null>(null);
  let motivo = $state('');
  let lista = $state.raw<Esquema<'Repuesto'>[]>([]);
  if (junta)
    void api('GET', '/api/almacen/repuestos')
      .then((l) => (lista = l))
      .catch(() => undefined);
  const form = new EstadoForm();
  $effect(() => {
    const query = { queda, quita };
    previa = null;
    form.error = '';
    if (!junta || !queda || !quita) return;
    let sigue = true;
    api('GET', '/api/almacen/repetidos/juntar', { query }).then(
      (p) => sigue && (previa = p),
      (err: unknown) => sigue && (form.error = mensajeDeError(err)),
    );
    return () => (sigue = false);
  });
  function elegir(a: number, b: number) {
    [queda, quita] = [a, b];
    motivo = '';
    distinto = 0;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function juntar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/almacen/repetidos/juntar', {
        body: { queda_id: queda, quita_id: quita, motivo: motivo.trim() },
      });
      avisos.ok('Juntados');
      await goto(resolve('/almacen/[id]', { id: String(queda) }));
    });
  }

  /** El repuesto del que se está diciendo en qué se diferencia. */
  let distinto = $state(0);
  let diferencia = $state('');
  const formDistinto = new EstadoForm();
  function separar(e: SubmitEvent) {
    e.preventDefault();
    void formDistinto.run(async () => {
      await api('POST', '/api/almacen/repetidos/distintos', {
        body: { repuesto_id: distinto, motivo: diferencia.trim() },
      });
      avisos.ok('Apuntado: ya no sale como repetido');
      distinto = 0;
      diferencia = '';
      version++;
    });
  }
</script>

{#snippet pieza(x: Previa['queda'])}
  <span class="pieza">
    <a href={resolve('/almacen/[id]', { id: String(x.id) })}>{x.codigo}</a>
    <span>{x.descripcion}</span>
    <span class="muted">
      {[
        [x.fabricante, x.referencia_fabricante].filter(Boolean).join(' '),
        `${numero(x.existencias)} ${x.unidad}`,
        euros(x.precio),
      ]
        .filter(Boolean)
        .join(' · ')}
    </span>
  </span>
{/snippet}

<p class="migas"><a href={resolve('/almacen')}>Repuestos</a> › Repetidos</p>
<div class="cabecera"><h1>Repuestos repetidos</h1></div>

{#if junta}
  <form class="formulario" onsubmit={juntar}>
    <h2 class="doc-seccion"><Icono nombre="package" tamano={17} />Juntar dos en uno</h2>
    <div class="dos">
      <label class="campo">
        <span><Icono nombre="check" tamano={16} />Se queda</span>
        <SelectorRepuesto bind:valor={queda} bind:lista quitar={[quita]} />
      </label>
      <label class="campo">
        <span><Icono nombre="arrow-right" tamano={16} />Se junta con él</span>
        <SelectorRepuesto bind:valor={quita} bind:lista quitar={[queda]} />
      </label>
    </div>
    {#if queda && quita}
      <button class="btn sutil" type="button" onclick={() => ([queda, quita] = [quita, queda])}>
        <Icono nombre="arrow-left-right" tamano={15} />Que se quede el otro
      </button>
    {/if}
    {#if previa?.impide.length}
      <div class="error" role="alert">
        <p>No se pueden juntar todavía:</p>
        <ul>
          {#each previa.impide as i (i)}<li>{i}.</li>{/each}
        </ul>
      </div>
    {:else if previa}
      <div class="panel previa" role="status">
        <p>
          <strong>{previa.queda.codigo}</strong> se queda con
          <strong>{numero(previa.queda.existencias + previa.quita.existencias)} {previa.queda.unidad}</strong>
          a {euros(previa.precio)} de precio medio. <strong>{previa.quita.codigo}</strong> queda de baja, con su historia.
        </p>
        {#if previa.pasa.length}
          <p>También pasa a {previa.queda.codigo}:</p>
          <ul>
            {#each previa.pasa as x (x.que)}<li>{x.que}: {numero(x.cuantos)}</li>{/each}
          </ul>
        {/if}
        {#each previa.ojo as o (o)}
          <p class="aviso"><Icono nombre="circle-alert" tamano={15} /> {o}.</p>
        {/each}
        <p class="muted">Las órdenes ya cerradas siguen diciendo el que se usó. Esto no se puede deshacer.</p>
      </div>
      <label class="campo">
        <span><Icono nombre="info" tamano={16} />Por qué son el mismo</span>
        <input placeholder="Obligatorio" required maxlength="300" bind:value={motivo} />
      </label>
      <div class="fila">
        <button class="btn primario" disabled={form.ocupado}>
          Juntar {previa.quita.codigo} en {previa.queda.codigo}
        </button>
      </div>
    {/if}
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  </form>
{:else}
  <p class="muted">Los junta quien cuida las tablas comunes. Tú puedes decir cuáles no son el mismo.</p>
{/if}

<h2>Parecen el mismo</h2>
<Cargando promesa={repetidos}>
  {#snippet children(r)}
    {#if !r.total}
      <p class="muted">No hay ninguno que se parezca a otro.</p>
    {:else}
      {#if r.total > r.parejas.length}<p class="muted">Las {r.parejas.length} primeras parejas de {r.total}.</p>{/if}
      <ul class="parejas">
        {#each r.parejas as p (`${p.a.id}-${p.b.id}`)}
          <li class="panel">
            <span class="chapa aviso">{PORQUE[p.porque]}</span>
            <div class="dos">{@render pieza(p.a)}{@render pieza(p.b)}</div>
            {#if distinto === p.b.id}
              <form class="fila" onsubmit={separar}>
                <input
                  aria-label="En qué se diferencia {p.b.codigo} de {p.a.codigo}"
                  placeholder="En qué se diferencia {p.b.codigo}"
                  required
                  maxlength="300"
                  bind:value={diferencia}
                />
                <button class="btn primario" disabled={formDistinto.ocupado}>Guardar</button>
                <button class="btn sutil" type="button" onclick={() => (distinto = 0)}>Cancelar</button>
                {#if formDistinto.error}<p class="error" role="alert">{formDistinto.error}</p>{/if}
              </form>
            {:else}
              <div class="fila">
                {#if junta}
                  <button class="btn" type="button" onclick={() => elegir(p.a.id, p.b.id)}>Son el mismo</button>
                {/if}
                <button
                  class="btn sutil"
                  type="button"
                  onclick={() => {
                    distinto = p.b.id;
                    diferencia = '';
                  }}
                >
                  No lo son
                </button>
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  {/snippet}
</Cargando>

<style>
  .dos {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(280px, 100%), 1fr));
    gap: 12px 24px;
  }
  .pieza {
    display: grid;
    gap: 2px;
    min-width: 0;
  }
  .previa p,
  .previa ul {
    margin: 0 0 6px;
  }
  .parejas {
    list-style: none;
    padding: 0;
    display: grid;
    gap: 10px;
  }
  .parejas li {
    display: grid;
    gap: 10px;
    justify-items: start;
  }
  .parejas .dos,
  .parejas form {
    width: 100%;
  }
  .parejas form input {
    flex: 1 1 240px;
    min-width: 0;
  }
</style>
