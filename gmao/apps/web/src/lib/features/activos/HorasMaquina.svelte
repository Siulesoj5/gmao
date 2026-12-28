<script lang="ts">
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  type Activo = Respuesta<'/api/activos/{id}'>;
  type Uso = Respuesta<'/api/activos/{id}/usos'>[number];

  /** Las últimas horas apuntadas, corregir las que están mal y decir que se ha cambiado el cuentahoras. */
  let { activo, puedeEditar, alGuardar }: { activo: Activo; puedeEditar: boolean; alGuardar: () => void } = $props();
  const usos = $derived.by(() => {
    void activo.horas_uso;
    return api('GET', '/api/activos/{id}/usos', { params: { id: activo.id } });
  });
  let corrige = $state.raw<Uso | null>(null);
  let cambiaContador = $state(false);
  let horas = $state<number | null>(null);
  let final = $state<number | null>(null);
  let inicial = $state<number | null>(null);
  let motivo = $state('');
  let dia = $state(fechaLocal());
  const form = new EstadoForm();

  function cerrar() {
    corrige = null;
    cambiaContador = false;
    motivo = '';
    form.error = '';
  }
  function abrirCorreccion(u: Uso) {
    cerrar();
    corrige = u;
    horas = u.horas;
  }
  function abrirContador() {
    cerrar();
    final = Math.round((activo.horas_uso - activo.contador_desfase) * 100) / 100;
    inicial = 0;
    dia = fechaLocal();
    cambiaContador = true;
  }
  function corregir(e: SubmitEvent) {
    e.preventDefault();
    const u = corrige!;
    void form.run(async () => {
      const r = await api('POST', '/api/activos/{id}/usos/{uso}/corregir', {
        params: { id: activo.id, uso: u.id },
        body: { horas: horas ?? 0, motivo: motivo.trim() },
      });
      avisos.ok(
        `Corregido: la máquina lleva ${numero(r.horas_uso)} h` +
          (r.planes ? `. Revisa sus planes por horas (${r.planes}): cambia cuándo tocan` : ''),
      );
      cerrar();
      alGuardar();
    });
  }
  function cambiar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/activos/{id}/contador', {
        params: { id: activo.id },
        body: { final: final ?? 0, inicial: inicial ?? 0, motivo: motivo.trim(), fecha: dia },
      });
      avisos.ok('Cuentahoras cambiado. Las horas de la máquina siguen contando');
      cerrar();
      alGuardar();
    });
  }
</script>

{#snippet porque()}
  <label class="campo">
    <span><Icono nombre="file-text" tamano={16} />Por qué</span>
    <input required maxlength="300" bind:value={motivo} />
  </label>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>Guardar</button>
    <button class="btn sutil" type="button" onclick={cerrar}>Cancelar</button>
  </div>
{/snippet}

<section>
  <h2>Horas apuntadas <span class="muted sub">· {numero(activo.horas_uso)} h en total</span></h2>
  <Cargando promesa={usos}>
    {#snippet children(lista)}
      {#if lista.length}
        <table>
          <thead><tr><th>Día</th><th class="num">Horas</th><th>Trabajo</th><th>Quién</th><th></th></tr></thead>
          <tbody>
            {#each lista as u (u.id)}
              <tr>
                <td>{fecha(u.fecha)}</td>
                <td class="num">{numero(u.horas, 2)}</td>
                <td>
                  {u.trabajo || (u.lectura === null ? '' : `Marcaba ${numero(u.lectura)} h`)}
                  {#if u.correccion}
                    <span class="muted">Se apuntaron {numero(u.apuntadas, 2)} h. {u.correccion}</span>
                  {/if}
                </td>
                <td>{u.persona ?? ''}</td>
                <td>
                  {#if puedeEditar}
                    <button
                      class="btn sutil"
                      type="button"
                      aria-label="Corregir las horas del {fecha(u.fecha)}"
                      onclick={() => abrirCorreccion(u)}
                    >
                      Corregir
                    </button>
                  {/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      {:else}
        <p class="muted">Ninguna todavía.</p>
      {/if}
    {/snippet}
  </Cargando>
  {#if corrige}
    <form class="formulario" onsubmit={corregir}>
      <p>El apunte del {fecha(corrige.fecha)} se conserva y se añade la corrección.</p>
      <label class="campo">
        <span><Icono nombre="timer" tamano={16} />Las horas buenas</span>
        <input type="number" required min="0" max="10000" step="0.01" bind:value={horas} />
      </label>
      {@render porque()}
    </form>
  {:else if cambiaContador}
    <form class="formulario" onsubmit={cambiar}>
      <p>Úsalo si le han puesto otro cuentahoras o si ha vuelto a cero. Las horas de la máquina no se pierden.</p>
      <label class="campo">
        <span><Icono nombre="timer" tamano={16} />Lo que marcaba el viejo (h)</span>
        <input type="number" required min="0" max="10000000" step="0.01" bind:value={final} />
      </label>
      <label class="campo">
        <span><Icono nombre="timer" tamano={16} />Lo que marca ahora (h)</span>
        <input type="number" required min="0" max="10000000" step="0.01" bind:value={inicial} />
      </label>
      <label class="campo">
        <span><Icono nombre="calendar" tamano={16} />Día</span><CampoFecha
          max={fechaLocal()}
          required
          bind:value={dia}
        />
      </label>
      {@render porque()}
    </form>
  {:else if puedeEditar}
    <p><button class="btn" type="button" onclick={abrirContador}>Se ha cambiado el cuentahoras</button></p>
  {/if}
</section>

<style>
  .sub {
    font-weight: 400;
    font-size: 15px;
  }
</style>
