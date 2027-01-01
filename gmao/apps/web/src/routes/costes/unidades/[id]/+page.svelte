<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import FormUnidad from '#lib/features/costes/FormUnidad.svelte';
  import { CLASES, ESTADOS, nombreDe, type Unidad, type Version } from '#lib/features/costes/unidades.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros, fechaHora, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Una unidad de obra: lo que vale ahora, el cambio que espera y cómo era antes. */
  const sesion = leerSesion();
  const gestiona = sesion.puede('costes.gestionar');
  const params = $derived({ id: Number(page.params.id) });
  let u = $state.raw<Unidad | null>(null);
  let editando = $state(false);
  let copiando = $state(false);
  let codigo = $state('');
  let nombre = $state('');
  const form = new EstadoForm();
  let oficios = $state.raw<Record<string, string>>({});
  void api('GET', '/api/maestros/{lista}', { params: { lista: 'especialidades' } })
    .then((l) => (oficios = Object.fromEntries(l.filas.map((o) => [o.codigo, o.nombre]))))
    .catch(() => {});
  const oficio = (c: string) => (c ? (oficios[c] ?? c) : 'Cualquier especialidad');
  const leer = async () => {
    u = await api('GET', '/api/costes/unidades/{id}', { params });
  };
  const carga = $derived((void params, leer()));
  const aprobar = () =>
    form.run(async () => {
      await api('POST', '/api/costes/unidades/{id}/aprobar', { params });
      avisos.ok('Aprobada');
      await leer();
    });
  const poner = (x: Unidad, activo: boolean) =>
    form.run(async () => {
      const body = { nombre: x.nombre, alcance: x.alcance, gama_id: x.gama_id, activo };
      await api('PUT', '/api/costes/unidades/{id}', { params, body });
      await leer();
    });
  function copiar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const { id } = await api('POST', '/api/costes/unidades/{id}/copiar', { params, body: { codigo, nombre } });
      copiando = false;
      await goto(resolve('/costes/unidades/[id]', { id: String(id) }));
    });
  }
</script>

{#snippet lleva(v: Version, medida: string)}
  {#if v.recursos.length}
    <div class="tabla-ancha">
      <table>
        <thead><tr><th>Lleva</th><th>Cantidad</th><th>Precio</th><th>Por {medida}</th></tr></thead>
        <tbody>
          {#each v.recursos as r, i (i)}
            <tr>
              <td>{nombreDe(r, oficio)}<span class="sub">{CLASES[r.clase]}</span></td>
              <td>{numero(r.cantidad, 4)} {r.unidad}{r.merma ? ` y un ${numero(r.merma)} % que se pierde` : ''}</td>
              <td>
                {#if r.precio === null}<span class="chapa aviso">No se sabe</span>{:else}{euros(r.precio)}{/if}
              </td>
              <td>{r.importe === null ? '' : euros(r.importe)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
  {#if v.precio_manual !== null}
    <p>
      Precio puesto a mano por {v.creado_por ?? 'alguien'}: «{v.motivo_precio}».
      {#if v.calculado !== null}La suma daría {euros(v.calculado)}.{/if}
    </p>
  {/if}
{/snippet}

{#if editando && u}
  <FormUnidad
    unidad={u}
    alGuardar={() => {
      editando = false;
      void leer();
    }}
    alCancelar={() => (editando = false)}
  />
{:else}
  <p><a href={resolve('/costes/unidades')}>← Unidades de obra</a></p>
  <Cargando promesa={carga}>
    {#if u}
      {@const x = u}
      {@const borrador = x.versiones.find((v) => v.estado === 'borrador')}
      {@const vigente = x.versiones.find((v) => v.estado === 'vigente')}
      <h1>{x.nombre}</h1>
      <p>
        {x.codigo}
        {#if !x.activo}<span class="chapa gris">De baja</span>{/if}
        {#if x.gama_id}
          · Se hace como dice <a href={resolve('/procedimientos/[id]', { id: String(x.gama_id) })}>{x.gama}</a>
        {/if}
      </p>
      {#if x.alcance}<p class="alcance">{x.alcance}</p>{/if}
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      {#if gestiona}
        {#if copiando}
          <form class="copiar" onsubmit={copiar}>
            <label>Código<input required maxlength="20" bind:value={codigo} /></label>
            <label>Qué trabajo es<input required maxlength="160" bind:value={nombre} /></label>
            <div class="fila">
              <button class="btn primario" disabled={form.ocupado}>Copiar</button>
              <button class="btn sutil" type="button" onclick={() => (copiando = false)}>Cancelar</button>
            </div>
          </form>
        {:else}
          <p class="fila">
            <button class="btn" type="button" onclick={() => (editando = true)}>Cambiar</button>
            <button
              class="btn"
              type="button"
              onclick={() => {
                [copiando, codigo, nombre] = [true, '', x.nombre];
              }}
            >
              Hacer otra igual
            </button>
            <button class="btn sutil" type="button" disabled={form.ocupado} onclick={() => void poner(x, !x.activo)}>
              {x.activo ? 'Dar de baja' : 'Volver a usarla'}
            </button>
          </p>
        {/if}
      {/if}

      {#if borrador}
        <h2>{vigente ? 'Cambio sin aprobar' : 'Sin aprobar'}</h2>
        <p>
          <span class="grande">{borrador.precio === null ? 'Falta algún precio' : euros(borrador.precio)}</span>
          {#if borrador.precio !== null}por {x.unidad}{/if}
          {#if vigente?.precio != null}<span class="muted">(ahora {euros(vigente.precio)})</span>{/if}
        </p>
        {#if borrador.motivo}<p class="muted">{borrador.motivo}</p>{/if}
        {@render lleva(borrador, x.unidad)}
        {#if gestiona}
          <p>
            <button
              class="btn primario"
              type="button"
              disabled={form.ocupado || borrador.precio === null}
              onclick={() => void aprobar()}
            >
              Aprobar
            </button>
            <span class="muted">Al aprobarla, estos precios se quedan fijos.</span>
          </p>
        {/if}
      {/if}
      {#if vigente}
        <h2>En vigor</h2>
        <p><span class="grande">{euros(vigente.precio)}</span> por {x.unidad}</p>
        {@render lleva(vigente, x.unidad)}
        <p class="muted">
          Versión {vigente.version}, aprobada el {fechaHora(vigente.aprobado)}{vigente.aprobado_por
            ? ` por ${vigente.aprobado_por}`
            : ''}.
        </p>
      {/if}
      {#if x.usada_en.length}
        <h2>Va dentro de</h2>
        <ul>
          {#each x.usada_en as k (k.id)}
            <li><a href={resolve('/costes/unidades/[id]', { id: String(k.id) })}>{k.codigo} · {k.nombre}</a></li>
          {/each}
        </ul>
      {/if}
      {#each x.versiones.filter((v) => v.estado === 'sustituida') as v (v.id)}
        <details>
          <summary>
            Versión {v.version}: {euros(v.precio)} por {x.unidad}
            <span class="chapa {ESTADOS[v.estado].tono}">{ESTADOS[v.estado].nombre}</span>
          </summary>
          {@render lleva(v, x.unidad)}
        </details>
      {/each}
    {/if}
  </Cargando>
{/if}

<style>
  .alcance {
    max-width: 75ch;
    white-space: pre-line;
  }
  .grande {
    font-size: 1.5rem;
    font-weight: 600;
  }
  .copiar {
    display: grid;
    gap: 12px;
    max-width: 420px;
  }
  .copiar label {
    display: grid;
    gap: 4px;
  }
  .fila {
    flex-wrap: wrap;
  }
  details {
    margin-top: 16px;
  }
</style>
