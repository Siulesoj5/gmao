<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import { CRITICIDADES, ESTADOS_ACTIVO } from '#lib/features/activos/etiquetas.ts';
  import RegistrarUso from '#lib/features/activos/RegistrarUso.svelte';
  import { ESTADOS, fechaCorta, tonoEstado, TIPOS } from '#lib/features/ordenes/etiquetas.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';

  const sesion = leerSesion();
  const id = $derived(Number(page.params.id));
  let version = $state(0);
  const activo = $derived.by(() => {
    void version;
    return api('GET', '/api/activos/{id}', { params: { id } });
  });
  const ordenes = $derived(api('GET', '/api/ordenes', { query: { activo_id: id } }));
  /** La dirección que va en la etiqueta QR pegada a la máquina. */
  const enlaceQr = (codigo: string) => `${location.origin}${resolve('/m/[codigo]', { codigo })}`;
</script>

<p><a href={resolve('/activos')}>← Máquinas</a></p>
<Cargando promesa={activo}>
  {#snippet children(a)}
    <h1>{a.codigo} · {a.nombre}</h1>
    <div class="rejilla">
      <div class="panel">
        <div class="muted">Clase</div>
        {a.clase ?? 'Sin clase'}
      </div>
      <div class="panel">
        <div class="muted">Criticidad</div>
        {CRITICIDADES[a.criticidad]}
      </div>
      <div class="panel">
        <div class="muted">Estado</div>
        {ESTADOS_ACTIVO[a.estado]}
      </div>
      <div class="panel">
        <div class="muted">Horas de uso</div>
        {a.horas_uso.toLocaleString('es-ES')} h
      </div>
      <div class="panel">
        <div class="muted">Fabricante y modelo</div>
        {[a.fabricante, a.modelo, a.anio].filter(Boolean).join(' · ') || '—'}
      </div>
      <div class="panel">
        <div class="muted">Ubicación</div>
        {a.ubicacion || '—'}
      </div>
    </div>
    <p class="muted qr">
      Etiqueta QR: <a href={resolve('/m/[codigo]', { codigo: a.codigo })}>{enlaceQr(a.codigo)}</a>
    </p>

    {#if sesion.puede('uso.registrar')}
      <RegistrarUso activoId={a.id} alRegistrar={() => version++} />
    {/if}
  {/snippet}
</Cargando>

<h2>Órdenes de esta máquina</h2>
<Cargando promesa={ordenes}>
  {#snippet children(lista)}
    {#if lista.length === 0}
      <p class="muted">Ninguna.</p>
    {:else}
      <table>
        <thead><tr><th>N.º</th><th>Qué pasa</th><th>Tipo</th><th>Estado</th><th>Creada</th></tr></thead>
        <tbody>
          {#each lista as o (o.id)}
            <tr>
              <td><a href={resolve('/ordenes/[id]', { id: String(o.id) })}>{o.id}</a></td>
              <td>{o.titulo}</td>
              <td>{TIPOS[o.tipo]}</td>
              <td><span class="chapa {tonoEstado(o.estado)}">{ESTADOS[o.estado]}</span></td>
              <td>{fechaCorta(o.creada)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  {/snippet}
</Cargando>

<style>
  .qr {
    margin: 12px 0 16px;
    word-break: break-all;
  }
</style>
