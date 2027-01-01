<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { fechaLocal, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import VersionesPiezas from './VersionesPiezas.svelte';

  /** Los repuestos que lleva la máquina y cada una de sus partes: cuántos, dónde van y para qué. */
  type Activo = Respuesta<'/api/activos/{id}'>;
  type Nodo = Respuesta<'/api/activos/{id}/piezas'>[number];
  let { activo, puedeEditar, alGuardar }: { activo: Activo; puedeEditar: boolean; alGuardar: () => void } = $props();
  const arbol = $derived((void activo.version, api('GET', '/api/activos/{id}/piezas', { params: { id: activo.id } })));
  let lista = $state<Nodo['piezas'] | null>(null);
  let repuestos = $state.raw<{ id: number; codigo: string; descripcion: string; unidad: string }[]>([]);
  let habia = $state(false);
  let motivo = $state('');
  let desde = $state(fechaLocal());
  let versiones = $state(false);
  const form = new EstadoForm();

  function editar(n: Nodo) {
    lista = n.piezas.map((p) => ({ ...p }));
    habia = n.piezas.length > 0;
    motivo = '';
    desde = fechaLocal();
    versiones = false;
    void api('GET', '/api/almacen/repuestos').then(
      (l) => (repuestos = l),
      () => undefined,
    );
  }
  function anadir(e: Event & { currentTarget: HTMLSelectElement }) {
    const r = repuestos.find((x) => x.id === Number(e.currentTarget.value));
    e.currentTarget.value = '';
    if (!r || !lista) return;
    const { id, codigo, descripcion, unidad } = r;
    lista.push({
      ...{ repuesto_id: id, codigo, descripcion, unidad },
      ...{ cantidad: 1, posicion: '', funcion: '', notas: '', existencias: 0 },
    });
  }
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const piezas = $state.snapshot(lista!).map(({ repuesto_id, cantidad, posicion, funcion, notas }) => ({
        ...{ repuesto_id, cantidad, posicion, funcion, notas },
      }));
      await api('PUT', '/api/activos/{id}/piezas', {
        params: { id: activo.id },
        body: { version: activo.version, piezas, motivo: motivo.trim(), desde },
      });
      avisos.ok('Lista de piezas guardada');
      lista = null;
      alGuardar();
    });
  }
</script>

<section>
  <h2>Piezas <span class="muted sub">· los repuestos que lleva y dónde van</span></h2>
  <Cargando promesa={arbol}>
    {#snippet children(nodos)}
      {#if lista}
        <form onsubmit={guardar}>
          {#each lista as p, i (p.repuesto_id)}
            <fieldset>
              <legend>{p.codigo} · {p.descripcion}</legend>
              <label>
                Cuántos ({p.unidad})
                <input type="number" required min="0.001" step="any" bind:value={p.cantidad} />
              </label>
              <label>Dónde va <input maxlength="60" bind:value={p.posicion} /></label>
              <label>Para qué <input maxlength="120" bind:value={p.funcion} /></label>
              <label>Notas <input maxlength="300" bind:value={p.notas} /></label>
              <button
                class="btn sutil"
                type="button"
                aria-label="Quitar {p.codigo}"
                onclick={() => lista!.splice(i, 1)}
              >
                Quitar
              </button>
            </fieldset>
          {/each}
          <p>
            <select aria-label="Añadir un repuesto" onchange={anadir}>
              <option value="">Añadir un repuesto…</option>
              {#each repuestos.filter((r) => !lista!.some((p) => p.repuesto_id === r.id)) as r (r.id)}
                <option value={r.id}>{r.codigo} · {r.descripcion}</option>
              {/each}
            </select>
          </p>
          <div class="porque">
            {#if habia}
              <label>Por qué cambia <input required maxlength="300" bind:value={motivo} /></label>
            {/if}
            <label>Lleva esto desde <CampoFecha required max={fechaLocal()} bind:value={desde} /></label>
          </div>
          {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado}>Guardar</button>
            <button class="btn sutil" type="button" onclick={() => (lista = null)}>Cancelar</button>
          </div>
        </form>
      {:else}
        {#each nodos.filter((n) => n.nivel === 0 || n.piezas.length) as n (n.id)}
          {#if n.nivel}
            <h3 style:margin-left="{(n.nivel - 1) * 16}px">
              <a href={resolve('/activos/[id]', { id: String(n.id) })}>{n.codigo}</a> · {n.nombre}
            </h3>
          {/if}
          {#if n.piezas.length}
            <div class="tabla-ancha" style:margin-left="{Math.max(0, n.nivel - 1) * 16}px">
              <table>
                <thead>
                  <tr>
                    <th>Pieza</th><th class="num">Lleva</th><th>Dónde va</th><th>Para qué</th><th class="num">Hay</th>
                  </tr>
                </thead>
                <tbody>
                  {#each n.piezas as p (p.repuesto_id)}
                    <tr>
                      <td>
                        <a href={resolve('/almacen/[id]', { id: String(p.repuesto_id) })}>{p.descripcion}</a>
                        <span class="muted">{p.codigo}</span>
                      </td>
                      <td class="num">{numero(p.cantidad, 3)} {p.unidad}</td>
                      <td>{p.posicion || '—'}</td>
                      <td>
                        {p.funcion || '—'}{#if p.notas}<br /><span class="muted">{p.notas}</span>{/if}
                      </td>
                      <td class="num">
                        {#if p.existencias < p.cantidad}<span class="chapa aviso">{numero(p.existencias)}</span>
                        {:else}{numero(p.existencias)}{/if}
                      </td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
          {:else}<p class="muted">Todavía no se ha apuntado ninguna.</p>{/if}
        {/each}
        <div class="fila">
          {#if puedeEditar}
            <button class="btn" type="button" onclick={() => editar(nodos[0]!)}>Cambiar las piezas</button>
          {/if}
          <button class="btn sutil" type="button" aria-expanded={versiones} onclick={() => (versiones = !versiones)}>
            {versiones ? 'Ocultar los cambios' : 'Ver cómo ha cambiado'}
          </button>
        </div>
        {#if versiones}<VersionesPiezas activo={activo.id} />{/if}
      {/if}
    {/snippet}
  </Cargando>
</section>

<style>
  section {
    margin-top: 32px;
  }
  .fila {
    margin-top: 12px;
  }
  .sub {
    font-weight: 400;
    font-size: 15px;
  }
  h3 {
    font-size: 15px;
    margin: 18px 0 6px;
  }
  td {
    white-space: normal;
  }
  fieldset {
    display: grid;
    grid-template-columns: 130px repeat(3, minmax(0, 1fr)) auto;
    align-items: end;
    gap: 8px 12px;
    border: 0;
    border-bottom: 1px solid var(--border);
    margin: 0;
    padding: 8px 0 12px;
    min-width: 0;
  }
  label {
    display: grid;
    gap: 4px;
    font-size: 13px;
    color: var(--muted);
    min-width: 0;
  }
  input {
    width: 100%;
    min-width: 0;
  }
  form select {
    max-width: 100%;
  }
  .porque {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 8px 12px;
    max-width: 620px;
    margin-bottom: 12px;
  }
  @media (max-width: 900px) {
    fieldset {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
