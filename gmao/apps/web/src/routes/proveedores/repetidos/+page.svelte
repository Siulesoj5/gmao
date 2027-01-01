<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import SelectorProveedor from '#lib/features/proveedores/SelectorProveedor.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Proveedores que parecen la misma empresa. De cada pareja se dice por qué son dos, y deja de salir, o se juntan: se
   * elige cuál se queda, se ve antes lo que pasaría y se confirma diciendo por qué. No se puede deshacer.
   */
  let version = $state(0);
  const repetidos = $derived.by(() => {
    void version;
    return api('GET', '/api/proveedores/repetidos');
  });
  type Previa = Respuesta<'/api/proveedores/repetidos/juntar'>;
  const PORQUE = { nif: 'Mismo NIF', nombre: 'Mismo nombre', contacto: 'Mismo teléfono, correo o web' };

  let queda = $state(Number(page.url.searchParams.get('queda')) || 0);
  let quita = $state(Number(page.url.searchParams.get('quita')) || 0);
  let previa = $state.raw<Previa | null>(null);
  let motivo = $state('');
  const form = new EstadoForm();
  $effect(() => {
    const query = { queda, quita };
    previa = null;
    form.error = '';
    if (!queda || !quita) return;
    let sigue = true;
    api('GET', '/api/proveedores/repetidos/juntar', { query }).then(
      (p) => sigue && (previa = p),
      (err: unknown) => sigue && (form.error = mensajeDeError(err)),
    );
    return () => (sigue = false);
  });
  function elegir(a: number, b: number) {
    [queda, quita] = [a, b];
    motivo = '';
    separando = null;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function juntar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/proveedores/repetidos/juntar', {
        body: { queda_id: queda, quita_id: quita, motivo: motivo.trim() },
      });
      avisos.ok('Juntados');
      await goto(resolve('/proveedores/[id]', { id: String(queda) }));
    });
  }

  /** La pareja de la que se está diciendo por qué son dos. */
  let separando = $state.raw<{ a: number; b: number } | null>(null);
  let diferencia = $state('');
  const formDistinto = new EstadoForm();
  function separar(e: SubmitEvent) {
    e.preventDefault();
    void formDistinto.run(async () => {
      await api('POST', '/api/proveedores/repetidos/distintos', {
        body: { a_id: separando!.a, b_id: separando!.b, motivo: diferencia.trim() },
      });
      avisos.ok('Apuntado: ya no sale como repetido');
      separando = null;
      diferencia = '';
      version++;
    });
  }
</script>

{#snippet empresa(x: Previa['queda'])}
  <span class="pieza">
    <a href={resolve('/proveedores/[id]', { id: String(x.id) })}>{x.nombre}</a>
    <span class="muted">{[x.codigo, x.nif, x.telefono, x.email, x.web].filter(Boolean).join(' · ')}</span>
  </span>
{/snippet}

<p class="migas"><a href={resolve('/proveedores')}>Servicios externos</a> › Repetidos</p>
<div class="cabecera"><h1>Proveedores repetidos</h1></div>

<form class="formulario" onsubmit={juntar}>
  <h2 class="doc-seccion"><Icono nombre="externos" tamano={17} />Juntar dos en uno</h2>
  <div class="dos">
    <label class="campo">
      <span><Icono nombre="check" tamano={16} />Se queda</span>
      <SelectorProveedor bind:valor={queda} />
    </label>
    <label class="campo">
      <span><Icono nombre="arrow-right" tamano={16} />Se junta con él</span>
      <SelectorProveedor bind:valor={quita} />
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
      <p><strong>{previa.quita.nombre}</strong> queda de baja, con su historia.</p>
      {#if previa.pasa.length}
        <p>Pasa a <strong>{previa.queda.nombre}</strong>:</p>
        <ul>
          {#each previa.pasa as x (x.que)}<li>{x.que}: {numero(x.cuantos)}</li>{/each}
        </ul>
      {:else}
        <p>No hay nada abierto que pasar a <strong>{previa.queda.nombre}</strong>.</p>
      {/if}
      {#if previa.completa.length}
        <p>Se completa con lo que no tenía: {previa.completa.join(', ')}.</p>
      {/if}
      {#each previa.ojo as o (o)}
        <p class="aviso"><Icono nombre="circle-alert" tamano={15} /> {o}.</p>
      {/each}
      <p class="muted">Lo ya terminado sigue diciendo con quién se hizo. Esto no se puede deshacer.</p>
    </div>
    <label class="campo">
      <span><Icono nombre="info" tamano={16} />Por qué son el mismo</span>
      <input placeholder="Obligatorio" required maxlength="300" bind:value={motivo} />
    </label>
    <div class="fila">
      <button class="btn primario" disabled={form.ocupado}>Juntarlos en {previa.queda.nombre}</button>
    </div>
  {/if}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
</form>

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
            <div class="dos">{@render empresa(p.a)}{@render empresa(p.b)}</div>
            {#if separando?.a === p.a.id && separando.b === p.b.id}
              <form class="fila" onsubmit={separar}>
                <input
                  aria-label="Por qué {p.a.nombre} y {p.b.nombre} no son el mismo"
                  placeholder="Por qué no son el mismo"
                  required
                  maxlength="300"
                  bind:value={diferencia}
                />
                <button class="btn primario" disabled={formDistinto.ocupado}>Guardar</button>
                <button class="btn sutil" type="button" onclick={() => (separando = null)}>Cancelar</button>
                {#if formDistinto.error}<p class="error" role="alert">{formDistinto.error}</p>{/if}
              </form>
            {:else}
              <div class="fila">
                <button class="btn" type="button" onclick={() => elegir(p.a.id, p.b.id)}>Son el mismo</button>
                <button
                  class="btn sutil"
                  type="button"
                  onclick={() => {
                    separando = { a: p.a.id, b: p.b.id };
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
