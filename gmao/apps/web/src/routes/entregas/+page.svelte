<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import Dotaciones from '#lib/features/entregas/Dotaciones.svelte';
  import { pendientesDe, type Persona } from '#lib/features/entregas/vista.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { normalizar } from '#lib/ui/texto.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Qué herramientas y EPI tiene cada persona, qué le falta y qué no ha devuelto. */
  let lista = $state.raw<Persona[]>([]);
  let buscar = $state('');
  let solo = $state(false);
  const leer = async () => {
    lista = await api('GET', '/api/entregas');
  };
  const carga = leer();
  const form = new EstadoForm();
  const visibles = $derived(
    lista.filter((p) => normalizar(p.nombre).includes(normalizar(buscar)) && (!solo || pendientesDe(p).length > 0)),
  );
  const comprobar = () =>
    form.run(async () => {
      const { personas } = await api('POST', '/api/entregas/comprobar');
      avisos.ok(
        personas
          ? `Se lo hemos pedido a ${personas} ${personas === 1 ? 'persona' : 'personas'}`
          : 'Ya se ha pedido hoy',
      );
    });
</script>

<h1>Herramientas y EPI</h1>
<p>Entra en una persona para darle algo o apuntar que lo devuelve. Cada uno ve lo suyo en «Mi cuenta».</p>
<Cargando promesa={carga}>
  <div class="barra">
    <input type="search" aria-label="Buscar a una persona" placeholder="Buscar a una persona" bind:value={buscar} />
    <label class="opcion"><input type="checkbox" bind:checked={solo} />Solo con algo pendiente</label>
    <button class="btn" type="button" disabled={form.ocupado} onclick={() => void comprobar()}>
      Pedir a todos que miren si lo tienen
    </button>
    <a class="btn" href={resolve('/entregas/recuentos')}>Recuentos</a>
  </div>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="tabla-ancha">
    <table>
      <thead><tr><th>Persona</th><th>Tiene</th><th>Pendiente</th></tr></thead>
      <tbody>
        {#each visibles as p (p.id)}
          <tr>
            <td><a href={resolve('/entregas/[id]', { id: String(p.id) })}>{p.nombre}</a></td>
            <td>{p.tiene ? `${p.tiene} ${p.tiene === 1 ? 'cosa' : 'cosas'}` : 'Nada'}</td>
            <td>
              <span class="chapas">
                {#each pendientesDe(p) as c (c.texto)}<span class="chapa {c.tono}">{c.texto}</span>{:else}
                  <span class="muted">Nada</span>
                {/each}
              </span>
            </td>
          </tr>
        {:else}
          <tr><td colspan="3" class="muted">Nadie.</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
  <h2>Lo que hace falta en cada trabajo</h2>
  <Dotaciones personas={lista} alCambiar={leer} />
</Cargando>

<style>
  .barra {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 16px;
    margin: 12px 0;
  }
  .opcion {
    display: inline-flex;
    gap: 6px;
    align-items: center;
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
  h2 {
    margin-top: 32px;
  }
</style>
