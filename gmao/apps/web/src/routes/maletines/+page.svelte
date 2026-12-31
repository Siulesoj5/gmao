<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import FormMaletin from '#lib/features/maletines/FormMaletin.svelte';
  import { estadoDe, type Maletin } from '#lib/features/maletines/vista.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fechaLocal } from '#lib/ui/formato.ts';

  /** Los maletines, quién lleva cada uno y lo que les falta. */
  const sesion = leerSesion();
  let lista = $state.raw<Maletin[]>([]);
  let nuevo = $state(false);
  const hoy = fechaLocal();
  const carga = api('GET', '/api/maletines').then((l) => (lista = l));
</script>

<h1>Maletines</h1>
<p>Herramientas, aparatos y material que van juntos. Aquí se ve qué le falta a cada uno y cuándo toca contarlo.</p>
<Cargando promesa={carga}>
  {#if nuevo}
    <FormMaletin
      alGuardar={(id) => void goto(resolve('/maletines/[id]', { id: String(id) }))}
      alCancelar={() => (nuevo = false)}
    />
  {:else if sesion.puede('almacen.gestionar')}
    <button class="btn primario" type="button" onclick={() => (nuevo = true)}>Preparar un maletín</button>
  {/if}
  <div class="tabla-ancha">
    <table>
      <thead><tr><th>Maletín</th><th>Quién lo lleva</th><th>Cómo está</th></tr></thead>
      <tbody>
        {#each lista as m (m.id)}
          <tr>
            <td>
              <a href={resolve('/maletines/[id]', { id: String(m.id) })}>{m.nombre}</a>
              {#if m.donde}<div class="muted">{m.donde}</div>{/if}
            </td>
            <td>{m.persona ?? 'Nadie en concreto'}</td>
            <td>
              <span class="chapas">
                {#each estadoDe(m, hoy) as c (c.texto)}<span class="chapa {c.tono}">{c.texto}</span>{/each}
              </span>
            </td>
          </tr>
        {:else}
          <tr><td colspan="3" class="muted">No hay ninguno.</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
</Cargando>

<style>
  .tabla-ancha {
    margin-top: 16px;
  }
  .chapas {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .chapa {
    white-space: normal;
    border-radius: 14px;
  }
</style>
