<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import SelectorUbicacion from './SelectorUbicacion.svelte';

  /**
   * Los almacenes de repuestos (tabla maestra) de la organización: código, nombre, dónde están, si siguen en uso y de
   * quién son las existencias (propias, en consigna del proveedor o de terceros, que no se valoran como propias).
   */
  let version = $state(0);
  const almacenes = $derived.by(() => {
    void version;
    return api('GET', '/api/almacen/almacenes');
  });
  let editando = $state<number | null>(null);
  let codigo = $state('');
  let nombre = $state('');
  let ubicacion_id = $state(0);
  let activo = $state(true);
  let tipo = $state<'propio' | 'consigna' | 'terceros'>('propio');
  let propietario_id = $state(0);
  const TIPOS = { propio: 'Propio', consigna: 'En consigna (del proveedor)', terceros: 'De terceros' };
  const proveedores = api('GET', '/api/proveedores').catch(() => []);
  const form = new EstadoForm();
  const cuerpo = () => ({
    codigo: codigo.trim(),
    nombre: nombre.trim(),
    ubicacion_id: ubicacion_id || null,
    activo,
    tipo,
    propietario_id: tipo === 'propio' ? null : propietario_id || null,
  });
  /** Lo que había al abrir el formulario, para poder deshacer. */
  let antes = cuerpo();

  function empezar(a?: {
    id: number;
    codigo: string;
    nombre: string;
    ubicacion_id: number | null;
    activo: 0 | 1;
    tipo: 'propio' | 'consigna' | 'terceros';
    propietario_id: number | null;
  }) {
    editando = a?.id ?? 0;
    tipo = a?.tipo ?? 'propio';
    propietario_id = a?.propietario_id ?? 0;
    codigo = a?.codigo ?? '';
    nombre = a?.nombre ?? '';
    ubicacion_id = a?.ubicacion_id ?? 0;
    activo = a ? Boolean(a.activo) : true;
    antes = cuerpo();
  }

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const body = cuerpo();
      if (editando) {
        const params = { id: editando };
        const previo = antes;
        await api('PUT', '/api/almacen/almacenes/{id}', { params, body });
        avisos.hecho(
          'Guardado',
          () => api('PUT', '/api/almacen/almacenes/{id}', { params, body: previo }),
          () => version++,
        );
      } else {
        await api('POST', '/api/almacen/almacenes', { body });
        avisos.ok('Guardado');
      }
      editando = null;
      version++;
    });
  }
</script>

<Cargando promesa={almacenes}>
  {#snippet children(lista)}
    <table>
      <thead>
        <tr>
          <th>Código</th><th>Nombre</th><th>Ubicación</th><th>Existencias</th><th class="num">Artículos</th><th
            class="num"
          >
            Valor
          </th><th></th>
        </tr>
      </thead>
      <tbody>
        {#each lista as a (a.id)}
          <tr class:inactiva={!a.activo}>
            <td><strong>{a.codigo}</strong></td>
            <td>
              {a.nombre}{#if !a.activo}<span class="muted"> · de baja</span>{/if}
            </td>
            <td>{a.ubicacion ?? '—'}</td>
            <td>{TIPOS[a.tipo]}{a.propietario ? ` · ${a.propietario}` : ''}</td>
            <td class="num">{a.articulos}</td>
            <td class="num">{euros(a.valor)}</td>
            <td><button class="btn" type="button" onclick={() => empezar(a)}>Cambiar</button></td>
          </tr>
        {/each}
      </tbody>
    </table>
    {#if editando === null}
      <p><button class="btn" type="button" onclick={() => empezar()}>Añadir un almacén</button></p>
    {:else}
      <form class="formulario" onsubmit={guardar}>
        <h2>{editando ? 'Cambiar el almacén' : 'Nuevo almacén'}</h2>
        <div class="rejilla">
          <label class="campo"><span>Código</span><input required maxlength="20" bind:value={codigo} /></label>
          <label class="campo"><span>Nombre</span><input required maxlength="120" bind:value={nombre} /></label>
          <SelectorUbicacion bind:valor={ubicacion_id} />
          <label class="campo">
            <span>Existencias</span>
            <select bind:value={tipo}>
              {#each Object.entries(TIPOS) as [v, n] (v)}<option value={v}>{n}</option>{/each}
            </select>
          </label>
          {#if tipo !== 'propio'}
            <label class="campo">
              <span>Propietario</span>
              <select bind:value={propietario_id} required>
                <option value={0}>Elige…</option>
                {#await proveedores then lista}
                  {#each lista as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
                {/await}
              </select>
            </label>
          {/if}
          <label class="fila"><input type="checkbox" bind:checked={activo} /> En uso</label>
        </div>
        {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
        <div class="fila">
          <button class="btn primario" disabled={form.ocupado}>Guardar</button>
          <button class="btn sutil" type="button" onclick={() => (editando = null)}>Cancelar</button>
        </div>
      </form>
    {/if}
  {/snippet}
</Cargando>
