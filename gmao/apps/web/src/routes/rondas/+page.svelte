<script lang="ts">
  import Interruptor from '#lib/ui/Interruptor.svelte';
  import PaginaFormulario from '#lib/ui/PaginaFormulario.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Rondas de medida: recorridos por la planta con varios puntos de medida en orden (por ejemplo, «vibraciones del
   * lunes»). Se hacen desde el móvil, punto a punto.
   */
  const sesion = leerSesion();
  const gestiona = sesion.puede('preventivo.gestionar');
  let version = $state(0);
  const rondas = $derived.by(() => {
    void version;
    return api('GET', '/api/rondas');
  });
  const puntos = gestiona ? api('GET', '/api/puntos').then((l) => l.filter((p) => p.activo)) : Promise.resolve([]);

  let editando = $state<number | 'nueva' | null>(null);
  let nombre = $state('');
  let descripcion = $state('');
  let activo = $state(true);
  let elegidos = $state<number[]>([]);
  const form = new EstadoForm();
  const cuerpo = () => ({ nombre: nombre.trim(), descripcion, activo, puntos: [...elegidos] });
  /** Lo que había al abrir el formulario, para poder deshacer. */
  let antes = cuerpo();

  async function abrir(id: number | 'nueva') {
    if (id === 'nueva') [nombre, descripcion, activo, elegidos] = ['', '', true, []];
    else {
      const r = await api('GET', '/api/rondas/{id}', { params: { id } });
      [nombre, descripcion, activo, elegidos] = [r.nombre, r.descripcion, Boolean(r.activo), r.puntos.map((p) => p.id)];
    }
    antes = cuerpo();
    editando = id;
  }
  function alternar(id: number) {
    elegidos = elegidos.includes(id) ? elegidos.filter((x) => x !== id) : [...elegidos, id];
  }
  function mover(i: number, d: -1 | 1) {
    const j = i + d;
    if (j < 0 || j >= elegidos.length) return;
    const l = [...elegidos];
    [l[i], l[j]] = [l[j]!, l[i]!];
    elegidos = l;
  }
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const body = cuerpo();
      if (editando === 'nueva') {
        await api('POST', '/api/rondas', { body });
        avisos.ok('Ronda guardada');
      } else if (editando !== null) {
        const params = { id: editando };
        const previo = antes;
        await api('PUT', '/api/rondas/{id}', { params, body });
        avisos.hecho(
          'Ronda guardada',
          () => api('PUT', '/api/rondas/{id}', { params, body: previo }),
          () => version++,
        );
      }
      editando = null;
      version++;
    });
  }
</script>

{#if editando !== null}
  <PaginaFormulario
    icono="route"
    seccion="Rondas de medida"
    titulo={editando === 'nueva' ? 'Nueva ronda' : 'Cambiar la ronda'}
    accion="Guardar"
    ocupado={form.ocupado}
    error={form.error}
    onsubmit={guardar}
    alCancelar={() => (editando = null)}
  >
    {#snippet cabeza()}
      <input
        class="nombre-ficha"
        required
        maxlength="120"
        placeholder="Nombre de la ronda"
        aria-label="Nombre de la ronda"
        bind:value={nombre}
      />
    {/snippet}
    <label class="campo">
      <span><Icono nombre="file-text" tamano={16} />Descripción</span><textarea
        placeholder="Añadir"
        bind:value={descripcion}></textarea><small class="muted">Por dónde empezar, qué llevar…</small>
    </label>
    {#if editando !== 'nueva'}
      <div class="campo">
        <span><Icono nombre="circle-play" tamano={16} />En uso</span><Interruptor
          bind:marcado={activo}
          texto={activo ? 'Sí' : 'No'}
          etiqueta="En uso"
        />
      </div>
    {/if}
    {#await puntos then lista}
      <div class="dos">
        <div>
          <h3>Puntos de medida</h3>
          {#each lista as p (p.id)}
            <label class="fila">
              <input type="checkbox" checked={elegidos.includes(p.id)} onchange={() => alternar(p.id)} />
              {p.activo_codigo} · {p.nombre}
            </label>
          {:else}
            <p class="muted">Primero crea puntos de medida en Preventivo › Condicional y predictivo.</p>
          {/each}
        </div>
        <div>
          <h3>Orden del recorrido</h3>
          <ol>
            {#each elegidos as id, i (id)}
              {@const p = lista.find((x) => x.id === id)}
              <li class="fila">
                <span class="crece">{p ? `${p.activo_codigo} · ${p.nombre}` : id}</span>
                <button class="btn sutil" type="button" aria-label="Subir" onclick={() => mover(i, -1)}>↑</button>
                <button class="btn sutil" type="button" aria-label="Bajar" onclick={() => mover(i, 1)}>↓</button>
              </li>
            {/each}
          </ol>
        </div>
      </div>
    {/await}
  </PaginaFormulario>
{:else}
  <div class="fila cabeza">
    <h1>Rondas de medida</h1>
    {#if gestiona}
      <button class="btn primario" type="button" onclick={() => abrir('nueva')}>Nueva ronda</button>
    {/if}
  </div>

  <Cargando promesa={rondas}>
    {#snippet children(lista)}
      <ul class="rondas">
        {#each lista as r (r.id)}
          <li class:inactiva={!r.activo}>
            <div>
              <strong>{r.nombre}</strong>
              <div class="muted">{r.puntos} puntos{r.descripcion ? ` · ${r.descripcion}` : ''}</div>
            </div>
            <span class="fila">
              {#if r.toca_medir}<span class="chapa aviso">{r.toca_medir} toca medir</span>{:else}<span
                  class="chapa bien"
                >
                  Al día
                </span>{/if}
              <a class="btn primario" href={resolve('/rondas/[id]', { id: String(r.id) })}>Hacer la ronda</a>
              {#if gestiona}<button class="btn sutil" type="button" onclick={() => abrir(r.id)}>Editar</button>{/if}
            </span>
          </li>
        {:else}
          <li class="vacia muted">No hay rondas todavía.</li>
        {/each}
      </ul>
    {/snippet}
  </Cargando>
{/if}

<style>
  .cabeza {
    justify-content: space-between;
  }
  .dos {
    margin-top: 20px;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
    gap: 24px;
  }
  .crece {
    flex: 1;
  }
  .rondas {
    list-style: none;
    padding: 0;
    display: grid;
    gap: 10px;
  }
  .rondas li {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    padding: 10px 12px;
    background: var(--panel-2);
    border-radius: var(--radius);
  }
  .rondas li.vacia {
    justify-content: center;
    padding: 24px 12px;
    background: none;
    border: 1px dashed var(--linea);
  }
</style>
