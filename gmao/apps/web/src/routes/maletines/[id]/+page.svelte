<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import FormMaletin from '#lib/features/maletines/FormMaletin.svelte';
  import Meter from '#lib/features/maletines/Meter.svelte';
  import { estadoDe, type Ficha } from '#lib/features/maletines/vista.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaHora, fechaLocal, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Un maletín: lo que tiene que llevar, lo que lleva y las veces que se ha contado. */
  const sesion = leerSesion();
  const gestiona = sesion.puede('almacen.gestionar');
  const id = $derived(Number(page.params.id));
  const hoy = fechaLocal();
  let m = $state.raw<Ficha | null>(null);
  let abierto = $state<'datos' | 'contar' | `meter${number}` | `sacar${number}` | null>(null);
  let cuenta = $state<Record<number, number | null>>({});
  let nota = $state('');
  let cantidad = $state<number | null>(1);
  let almacen_id = $state<number | null>(null);
  const almacenes = gestiona
    ? api('GET', '/api/almacen/almacenes')
        .then((l) => l.filter((a) => a.activo))
        .catch(() => [])
    : Promise.resolve([]);
  const form = new EstadoForm();
  const leer = async () => {
    m = await api('GET', '/api/maletines/{id}', { params: { id } });
  };
  const carga = $derived((void id, leer()));
  const hecho = () => {
    abierto = null;
    void leer();
  };
  function contar() {
    cuenta = Object.fromEntries(m!.contenido.map((x) => [x.id, x.cantidad]));
    nota = '';
    form.error = '';
    abierto = 'contar';
  }
  const apuntarCuenta = (e: SubmitEvent) => {
    e.preventDefault();
    void form.run(async () => {
      const { falta } = await api('POST', '/api/maletines/{id}/revisiones', {
        params: { id },
        body: { cuenta: m!.contenido.map((x) => ({ contenido_id: x.id, hay: cuenta[x.id] ?? 0 })), nota: nota.trim() },
      });
      avisos.ok(falta ? 'Apuntado. Se ha avisado al almacén de lo que falta' : 'Apuntado: está completo');
      hecho();
    });
  };
  function abrirSacar(x: Ficha['contenido'][number]) {
    cantidad = x.cantidad;
    form.error = '';
    abierto = `sacar${x.id}`;
    void almacenes.then((as) => (almacen_id ??= as[0]?.id ?? null));
  }
  const sacar = (e: SubmitEvent, x: Ficha['contenido'][number]) => {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/maletines/{id}/sacar', {
        params: { id },
        body: {
          contenido_id: x.id,
          ...(x.repuesto_id === null ? {} : { almacen_id, cantidad: cantidad ?? x.cantidad }),
        },
      });
      avisos.ok('Sacado');
      hecho();
    });
  };
  const retirar = () =>
    form.run(async () => {
      await api('DELETE', '/api/maletines/{id}', { params: { id } });
      avisos.ok('Ya no se usa');
      await goto(resolve('/maletines'));
    });
  const cuantos = (n: number, unidad: string) => `${numero(n)} ${unidad}`;
</script>

<p><a href={resolve(gestiona ? '/maletines' : '/cuenta')}>← {gestiona ? 'Maletines' : 'Mi cuenta'}</a></p>
<Cargando promesa={carga}>
  {#if m}
    <h1>{m.nombre}</h1>
    <p class="muted">
      {m.persona ? `Lo lleva ${m.persona}` : 'No lo lleva nadie en concreto'}{m.donde ? `. ${m.donde}` : ''}. Se cuenta
      cada
      {m.cada_meses === 1 ? 'mes' : `${m.cada_meses} meses`}.
    </p>
    <p class="chapas">
      {#each estadoDe(m, hoy) as c (c.texto)}<span class="chapa {c.tono}">{c.texto}</span>{/each}
    </p>
    {#if abierto === 'datos'}
      <FormMaletin maletin={m} alGuardar={hecho} alCancelar={() => (abierto = null)} />
    {:else if abierto !== 'contar'}
      <div class="chapas">
        <button class="btn primario" type="button" onclick={contar}>Contar lo que hay</button>
        {#if gestiona}
          <button class="btn" type="button" onclick={() => (abierto = 'datos')}>Cambiar</button>
          <button class="btn sutil" type="button" disabled={form.ocupado} onclick={() => void retirar()}>
            Dejar de usarlo
          </button>
        {/if}
      </div>
      {#if form.error && abierto === null}<p class="error" role="alert">{form.error}</p>{/if}
    {/if}

    {#if abierto === 'contar'}
      <form class="formulario" onsubmit={apuntarCuenta}>
        <h2>¿Cuántos hay de cada cosa?</h2>
        {#each m.contenido as x (x.id)}
          <label class="cuenta">
            <span>{x.nombre}{x.lote ? ` (${x.lote})` : ''}</span>
            <span>
              <input
                type="number"
                required
                min="0"
                max={x.cantidad}
                step={x.instrumento_id === null && x.unidad !== 'ud' ? 'any' : 1}
                bind:value={cuenta[x.id]}
              />
              de {cuantos(x.cantidad, x.unidad)}
            </span>
          </label>
        {:else}<p class="muted">No consta nada dentro. Si es así, guárdalo.</p>{/each}
        <label class="campo">Nota <input maxlength="300" placeholder="Se gastó en…" bind:value={nota} /></label>
        <p class="muted">
          Lo que no esté deja de constar. Un aparato de medida que no aparezca queda fuera de servicio.
        </p>
        {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
        <div class="chapas">
          <button class="btn primario" disabled={form.ocupado}>Guardar</button>
          <button class="btn" type="button" onclick={() => (abierto = null)}>Cancelar</button>
        </div>
      </form>
    {:else}
      <h2>Lo que tiene que llevar</h2>
      <ul>
        {#each m.lineas as n (n.id)}
          <li>
            <span>
              <span class="chapa {n.falta ? 'alerta' : 'bien'}">
                {n.falta ? `Falta${n.falta === 1 ? '' : 'n'} ${numero(n.falta)}` : 'Está'}
              </span>
              {n.nombre}<span class="muted">: {numero(n.hay)} de {cuantos(n.cantidad, n.unidad)}</span>
            </span>
            {#if abierto === `meter${n.id}`}
              <Meter {id} linea={n} alGuardar={hecho} alCancelar={() => (abierto = null)} />
            {:else if gestiona && n.falta}
              <button
                class="btn"
                type="button"
                aria-label="Meter {n.nombre}"
                onclick={() => (abierto = `meter${n.id}`)}
              >
                Meter
              </button>
            {/if}
          </li>
        {/each}
      </ul>
      <h2>Lo que lleva</h2>
      <ul>
        {#each m.contenido as x (x.id)}
          <li>
            <span>
              {x.nombre}
              <span class="muted">· {[cuantos(x.cantidad, x.unidad), x.lote].filter(Boolean).join(' · ')}</span>
              {#if x.caduca}
                <span class="chapa {x.caduca < hoy ? 'alerta' : ''}">
                  {x.caduca < hoy ? 'Caducó' : 'Caduca'} el {fecha(x.caduca)}
                </span>
              {/if}
            </span>
            {#if abierto === `sacar${x.id}`}
              <form class="formulario sacar" onsubmit={(e) => sacar(e, x)}>
                {#if x.repuesto_id !== null}
                  <label class="campo">
                    Cuántos <input
                      type="number"
                      required
                      min="0.001"
                      step="any"
                      max={x.cantidad}
                      bind:value={cantidad}
                    />
                  </label>
                  <label class="campo">
                    A qué almacén vuelve
                    <select required bind:value={almacen_id}>
                      {#await almacenes then as}
                        {#each as as a (a.id)}<option value={a.id}>{a.nombre}</option>{/each}
                      {/await}
                    </select>
                  </label>
                  <p class="muted">Solo si se puede volver a usar. Lo gastado o roto se quita al contarlo.</p>
                {/if}
                {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
                <div class="chapas">
                  <button class="btn primario" disabled={form.ocupado}>Sacarlo</button>
                  <button class="btn" type="button" onclick={() => (abierto = null)}>Cancelar</button>
                </div>
              </form>
            {:else if gestiona}
              <button class="btn sutil" type="button" aria-label="Sacar {x.nombre}" onclick={() => abrirSacar(x)}>
                Sacar
              </button>
            {/if}
          </li>
        {:else}<li class="muted">Está vacío.</li>{/each}
      </ul>
      <h2>Veces que se ha contado</h2>
      <ul>
        {#each m.revisiones as v (v.id)}
          <li>
            <div>
              <strong>{fechaHora(v.creado)}</strong>{v.quien ? `, ${v.quien}` : ''}
              <div>
                {v.no_estaba ? `No estaba: ${v.no_estaba}.` : 'Estaba todo lo que constaba.'}
                {v.falta ? `Faltaba para completarlo: ${v.falta}.` : ''}
              </div>
              {#if v.nota}<div class="muted">{v.nota}</div>{/if}
            </div>
          </li>
        {:else}<li class="muted">Ninguna todavía.</li>{/each}
      </ul>
    {/if}
  {/if}
</Cargando>

<style>
  h2 {
    margin-top: 28px;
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
  .chapas {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .chapa {
    white-space: normal;
    border-radius: 14px;
  }
  .formulario {
    max-width: 560px;
  }
  .sacar {
    width: 100%;
    max-width: 420px;
  }
  .cuenta {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 6px 16px;
  }
  .cuenta input {
    width: 80px;
  }
</style>
