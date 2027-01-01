<script lang="ts">
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import SelectorUbicacion from '#lib/features/maestros/SelectorUbicacion.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaHora } from '#lib/ui/formato.ts';
  import { copiar } from '#lib/ui/portapapeles.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { type BloquePantalla, BLOQUES_PANTALLA, enlaceDe } from './pantalla.ts';

  /** Las pantallas colgadas en el taller: qué enseña cada una y su enlace, que se abre sin la cuenta de nadie. */
  type Una = Respuesta<'/api/pantallas'>[number];
  const TODOS = Object.keys(BLOQUES_PANTALLA) as BloquePantalla[];
  let vez = $state(0);
  const lista = $derived((void vez, api('GET', '/api/pantallas')));
  let editando = $state(false);
  let cual = $state<Una | null>(null);
  let nombre = $state('');
  let ubicacion = $state(0);
  let bloques = $state<BloquePantalla[]>([]);
  /** El enlace recién hecho: no se vuelve a enseñar. */
  let enlace = $state<{ id: number; url: string } | null>(null);
  const form = new EstadoForm();

  function abrir(p: Una | null) {
    cual = p;
    nombre = p?.nombre ?? '';
    ubicacion = p?.ubicacion_id ?? 0;
    bloques = [...(p?.bloques ?? TODOS)];
    form.error = '';
    editando = true;
  }
  const cuerpo = () => ({
    nombre: nombre.trim(),
    ubicacion_id: ubicacion || null,
    bloques: TODOS.filter((b) => bloques.includes(b)),
  });
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      if (cual) {
        await api('PUT', '/api/pantallas/{id}', {
          params: { id: cual.id },
          body: { ...cuerpo(), encendida: cual.encendida },
        });
        avisos.ok('Guardado. Se verá en un minuto');
      } else {
        const r = await api('POST', '/api/pantallas', { body: cuerpo() });
        enlace = { id: r.id, url: enlaceDe(location.origin, r.codigo) };
      }
      editando = false;
      vez++;
    });
  }
  const encender = (p: Una) =>
    form.run(async () => {
      await api('PUT', '/api/pantallas/{id}', {
        params: { id: p.id },
        body: { nombre: p.nombre, bloques: p.bloques, ubicacion_id: p.ubicacion_id, encendida: !p.encendida },
      });
      avisos.ok(p.encendida ? 'Apagada' : 'Encendida');
      vez++;
    });
  const otroEnlace = (p: Una) =>
    form.run(async () => {
      const r = await api('POST', '/api/pantallas/{id}/codigo', { params: { id: p.id } });
      enlace = { id: p.id, url: enlaceDe(location.origin, r.codigo) };
      avisos.ok('El enlace de antes ya no vale');
    });
  const borrar = (p: Una) =>
    form.run(async () => {
      await api('DELETE', '/api/pantallas/{id}', { params: { id: p.id } });
      avisos.ok('Pantalla borrada');
      vez++;
    });
</script>

<div class="cabecera">
  <h2>Pantallas del taller</h2>
  {#if !editando}
    <button class="btn" type="button" onclick={() => abrir(null)}>
      <Icono nombre="plus" tamano={15} />Nueva pantalla
    </button>
  {/if}
</div>
<p class="muted">
  Para una tele colgada en el taller. Se abre con su enlace, sin entrar con la cuenta de nadie. No salen nombres de
  personas, ni textos, ni dinero.
</p>
{#if form.error}<p class="error" role="alert">{form.error}</p>{/if}

{#if editando}
  <form onsubmit={guardar}>
    <div class="datos">
      <label>Nombre de la pantalla<input required maxlength="60" bind:value={nombre} /></label>
      <SelectorUbicacion bind:valor={ubicacion} etiqueta="Qué máquinas" vacio="Todas" fijo />
    </div>
    <fieldset>
      <legend>Qué enseña</legend>
      {#each TODOS as b (b)}
        <label class="casilla">
          <input type="checkbox" value={b} bind:group={bloques} />
          <span>{BLOQUES_PANTALLA[b].nombre}<small class="muted">{BLOQUES_PANTALLA[b].que}</small></span>
        </label>
      {/each}
    </fieldset>
    <div class="fila">
      <button class="btn primario" disabled={form.ocupado || !bloques.length}>Guardar la pantalla</button>
      <button class="btn sutil" type="button" onclick={() => (editando = false)}>Cancelar</button>
    </div>
  </form>
{:else}
  <Cargando promesa={lista}>
    {#snippet children(l)}
      {#each l as p (p.id)}
        <section>
          <h3>
            {p.nombre}
            <span class="chapa {p.encendida ? 'bien' : 'gris'}">{p.encendida ? 'Encendida' : 'Apagada'}</span>
          </h3>
          <p>
            {p.bloques.map((b) => BLOQUES_PANTALLA[b].nombre).join(', ')}{p.ubicacion ? ` · Solo ${p.ubicacion}` : ''}
            <br />
            <span class="muted">
              {p.ultimo_uso ? `Se vio por última vez el ${fechaHora(p.ultimo_uso)}` : 'Todavía no se ha abierto'}
            </span>
          </p>
          {#if enlace?.id === p.id}
            <div class="enlace" role="status">
              <p>Abre este enlace en la pantalla. No se volverá a enseñar.</p>
              <code>{enlace.url}</code>
              <button class="btn" type="button" onclick={() => copiar(enlace?.url ?? '', 'Enlace copiado')}>
                Copiar el enlace
              </button>
            </div>
          {/if}
          <p class="fila">
            <button class="btn" type="button" onclick={() => abrir(p)}>Cambiar lo que enseña</button>
            <button class="btn" type="button" disabled={form.ocupado} onclick={() => void encender(p)}>
              {p.encendida ? 'Apagar' : 'Encender'}
            </button>
            <button class="btn" type="button" disabled={form.ocupado} onclick={() => void otroEnlace(p)}>
              Hacer otro enlace
            </button>
            <button class="btn sutil" type="button" disabled={form.ocupado} onclick={() => void borrar(p)}>
              Borrar
            </button>
          </p>
        </section>
      {:else}
        <p class="muted">Todavía no hay ninguna.</p>
      {/each}
    {/snippet}
  </Cargando>
{/if}

<style>
  .cabecera {
    margin-top: 36px;
  }
  .datos {
    display: flex;
    flex-wrap: wrap;
    gap: 12px 20px;
    margin: 12px 0;
  }
  .datos label {
    display: grid;
    gap: 4px;
    min-width: 220px;
  }
  fieldset {
    border: 0;
    padding: 0;
    margin: 16px 0;
    display: grid;
    gap: 10px;
  }
  .casilla {
    display: flex;
    align-items: flex-start;
    gap: 10px;
  }
  .casilla small {
    display: block;
  }
  h3 {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }
  .enlace {
    display: grid;
    justify-items: start;
    gap: 8px;
    margin: 12px 0;
  }
  .enlace p {
    margin: 0;
  }
  .enlace code {
    overflow-wrap: anywhere;
  }
</style>
