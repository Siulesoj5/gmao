<script lang="ts">
  import PaginaFormulario from '#lib/ui/PaginaFormulario.svelte';
  import Interruptor from '#lib/ui/Interruptor.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { api } from '#lib/api/client.ts';
  import Condiciones from '#lib/features/almacen/Condiciones.svelte';
  import { type Peligro, PELIGROS, temperaturas } from '#lib/features/almacen/sitio.ts';
  import SelectorProveedor from '#lib/features/proveedores/SelectorProveedor.svelte';
  import CampoCodigo from '#lib/ui/CampoCodigo.svelte';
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
  let temp_min = $state<number | null>(null);
  let temp_max = $state<number | null>(null);
  let peligros = $state<Peligro[]>([]);
  const TIPOS = { propio: 'Propio', consigna: 'En consigna (del proveedor)', terceros: 'De terceros' };
  const form = new EstadoForm();
  const cuerpo = () => ({
    codigo: codigo.trim(),
    nombre: nombre.trim(),
    ubicacion_id: ubicacion_id || null,
    activo,
    tipo,
    propietario_id: tipo === 'propio' ? null : propietario_id || null,
    ...{ temp_min: temp_min ?? null, temp_max: temp_max ?? null, peligros: [...peligros] },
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
    temp_min: number | null;
    temp_max: number | null;
    peligros: Peligro[];
  }) {
    editando = a?.id ?? 0;
    tipo = a?.tipo ?? 'propio';
    propietario_id = a?.propietario_id ?? 0;
    codigo = a?.codigo ?? '';
    nombre = a?.nombre ?? '';
    ubicacion_id = a?.ubicacion_id ?? 0;
    activo = a ? Boolean(a.activo) : true;
    [temp_min, temp_max, peligros] = [a?.temp_min ?? null, a?.temp_max ?? null, [...(a?.peligros ?? [])]];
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
    {#if editando !== null}
      <PaginaFormulario
        icono="warehouse"
        dentro
        titulo={editando ? 'Cambiar el almacén' : 'Nuevo almacén'}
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
            placeholder="Nombre del almacén"
            aria-label="Nombre del almacén"
            bind:value={nombre}
          />
          <CampoCodigo
            existentes={lista}
            propio={lista.find((x) => x.id === editando)?.codigo ?? ''}
            bind:valor={codigo}
          />
        {/snippet}
        <SelectorUbicacion bind:valor={ubicacion_id} />
        <label class="campo">
          <span><Icono nombre="activity" tamano={16} />Existencias</span>
          <select bind:value={tipo}>
            {#each Object.entries(TIPOS) as [v, n] (v)}<option value={v}>{n}</option>{/each}
          </select>
        </label>
        {#if tipo !== 'propio'}
          <label class="campo">
            <span><Icono nombre="truck" tamano={16} />Propietario</span>
            <SelectorProveedor required bind:valor={propietario_id} />
          </label>
        {/if}
        <Condiciones bind:temp_min bind:temp_max bind:peligros titulo="Para qué peligros está preparado" />
        <div class="campo">
          <span><Icono nombre="circle-play" tamano={16} />En uso</span><Interruptor
            bind:marcado={activo}
            texto={activo ? 'Sí' : 'No'}
            etiqueta="En uso"
          />
        </div>
      </PaginaFormulario>
    {:else}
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
                {a.nombre}{#if temperaturas(a.temp_min, a.temp_max) || a.peligros.length}
                  <div class="muted">
                    {[temperaturas(a.temp_min, a.temp_max), ...a.peligros.map((p) => PELIGROS[p])]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                {/if}{#if !a.activo}<span class="muted"> · de baja</span>{/if}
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
      <p><button class="btn" type="button" onclick={() => empezar()}>Añadir un almacén</button></p>
    {/if}
  {/snippet}
</Cargando>
