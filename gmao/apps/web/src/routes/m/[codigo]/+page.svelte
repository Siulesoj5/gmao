<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api, mensajeDeError } from '#lib/api/client.ts';
  import RegistrarUso from '#lib/features/activos/RegistrarUso.svelte';
  import { mensaje } from '#lib/features/inventarios/etiquetas.ts';
  import NuevaOrden from '#lib/features/ordenes/NuevaOrden.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';

  /**
   * Ficha rápida de la máquina: la que se abre al escanear la etiqueta QR con el móvil, al pie de la máquina.
   * Lo justo para avisar de una avería o apuntar las horas de uso, sin pasar por los menús.
   */
  const sesion = leerSesion();
  const codigo = $derived(page.params.codigo ?? '');
  const activo = $derived(api('GET', '/api/activos/codigo/{codigo}', { params: { codigo } }));
  let hecho = $state('');
  let fallo = $state('');
  // Con un inventario abierto, basta escanear la etiqueta para apuntar que la máquina está.
  const inventarios =
    sesion.puede('activos.editar') || sesion.puede('ordenes.ejecutar')
      ? api('GET', '/api/inventarios').then(
          (l) => l.filter((i) => i.estado === 'abierto'),
          () => [],
        )
      : Promise.resolve([]);
  async function apuntar(id: number, cod: string) {
    fallo = '';
    try {
      hecho = mensaje(await api('POST', '/api/inventarios/{id}/comprobar', { params: { id }, body: { codigo: cod } }));
    } catch (e) {
      fallo = mensajeDeError(e);
    }
  }
</script>

<Cargando promesa={activo}>
  {#snippet children(a)}
    <h1>{a.codigo}</h1>
    <p>{a.nombre} <span class="muted">· {a.horas_uso.toLocaleString('es-ES')} h de uso</span></p>
    {#if hecho}<p class="panel" role="status">{hecho}</p>{/if}
    {#if fallo}<p class="error" role="alert">{fallo}</p>{/if}
    <div class="pila">
      {#await inventarios then abiertos}
        {#each abiertos as i (i.id)}
          <div class="panel">
            <p>Inventario abierto: {i.nombre}</p>
            <div class="fila">
              <button class="btn primario" type="button" onclick={() => apuntar(i.id, a.codigo)}>
                Está en su sitio
              </button>
              <a class="btn" href="{resolve('/inventarios/[id]', { id: String(i.id) })}?codigo={a.codigo}">
                Está en otro sitio
              </a>
            </div>
          </div>
        {/each}
      {/await}
      {#if sesion.puede('ordenes.avisar')}
        <NuevaOrden
          planifica={false}
          activos={[]}
          activoFijo={a.id}
          alCrear={(id) => (hecho = `Aviso n.º ${id} enviado. ¡Gracias!`)}
        />
      {/if}
      {#if sesion.puede('uso.registrar')}
        <RegistrarUso activoId={a.id} horasActuales={a.horas_uso} alRegistrar={() => (hecho = 'Horas apuntadas.')} />
      {/if}
    </div>
    <p><a href={resolve('/activos/[id]', { id: String(a.id) })}>Ver la ficha completa</a></p>
  {/snippet}
</Cargando>

<style>
  .pila {
    display: grid;
    gap: 16px;
    margin: 16px 0;
  }
</style>
