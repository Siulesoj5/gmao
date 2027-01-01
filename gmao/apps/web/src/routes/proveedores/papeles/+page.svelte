<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Qué papeles se piden para venir a trabajar, y cómo los tiene cada proveedor. */
  type Tipo = Respuesta<'/api/papeles'>['tipos'][number];
  const DE = { empresa: 'De la empresa', persona: 'De cada persona que viene' } as const;
  const leer = () => api('GET', '/api/papeles');
  let datos = $state(leer());
  let abierto = $state<Tipo | 'nuevo' | null>(null);
  let nombre = $state('');
  let de = $state<keyof typeof DE>('empresa');
  let obligatorio = $state(true);
  let activo = $state(true);
  const form = new EstadoForm();
  function abrir(x: typeof abierto) {
    abierto = x;
    form.error = '';
    const t = x && x !== 'nuevo' ? x : null;
    [nombre, de, obligatorio, activo] = [
      t?.nombre ?? '',
      t?.de ?? 'empresa',
      t?.obligatorio ?? true,
      t?.activo ?? true,
    ];
  }
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      if (abierto && abierto !== 'nuevo')
        await api('PUT', '/api/papeles/tipos/{id}', {
          params: { id: abierto.id },
          body: { nombre: nombre.trim(), obligatorio, activo },
        });
      else await api('POST', '/api/papeles/tipos', { body: { nombre: nombre.trim(), de, obligatorio } });
      avisos.ok('Guardado');
      abrir(null);
      datos = leer();
    });
  }
</script>

<p><a href={resolve('/proveedores')}>← Servicios externos</a></p>
<h1>Papeles de los proveedores</h1>
<p class="muted">
  Lo que tienen que tener en regla para venir a trabajar. Mientras falte algo obligatorio, su visita no se puede
  confirmar.
</p>
<Cargando promesa={datos}>
  {#snippet children(d)}
    {#each Object.entries(DE) as [k, titulo] (k)}
      {@const suyos = d.tipos.filter((t) => t.de === k)}
      <h2>{titulo}</h2>
      {#if suyos.length}
        <ul>
          {#each suyos as t (t.id)}
            <li class:muted={!t.activo}>
              {t.nombre}
              <span class="chapa {t.activo && t.obligatorio ? '' : 'gris'}">
                {t.activo ? (t.obligatorio ? 'Obligatorio' : 'No obligatorio') : 'Ya no se pide'}
              </span>
              {#if d.puede && !abierto}
                <button class="btn sutil" type="button" onclick={() => abrir(t)}>Cambiar</button>
              {/if}
            </li>
          {/each}
        </ul>
      {:else}
        <p class="muted">No se pide nada.</p>
      {/if}
    {/each}
    {#if d.puede && !abierto}
      <button class="btn primario" type="button" onclick={() => abrir('nuevo')}>Pedir un papel</button>
    {/if}
    {#if abierto}
      <form class="formulario" onsubmit={guardar}>
        <label>
          Qué papel es
          <input required maxlength="120" placeholder="Seguro de responsabilidad civil" bind:value={nombre} />
        </label>
        {#if abierto === 'nuevo'}
          <label>
            De quién
            <select bind:value={de}>
              {#each Object.entries(DE) as [k, n] (k)}<option value={k}>{n}</option>{/each}
            </select>
          </label>
        {:else}
          <label class="marca"><input type="checkbox" bind:checked={activo} /> Se sigue pidiendo</label>
        {/if}
        <label class="marca">
          <input type="checkbox" bind:checked={obligatorio} /> Sin él no se puede confirmar una visita
        </label>
        {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
        <div class="fila">
          <button class="btn primario" disabled={form.ocupado}>Guardar</button>
          <button class="btn sutil" type="button" onclick={() => abrir(null)}>Cancelar</button>
        </div>
      </form>
    {/if}

    {#if d.proveedores.length}
      <h2>Cómo los tiene cada uno</h2>
      <div class="tabla-ancha">
        <table>
          <thead>
            <tr><th>Proveedor</th><th>La empresa</th><th>Por revisar</th><th>Lo primero que caduca</th></tr>
          </thead>
          <tbody>
            {#each d.proveedores as p (p.proveedor_id)}
              <tr>
                <td><a href={resolve('/proveedores/[id]', { id: String(p.proveedor_id) })}>{p.proveedor}</a></td>
                <td>
                  <span class="chapa {p.falta ? 'alerta' : 'bien'}">{p.falta ? 'Le falta algo' : 'En regla'}</span>
                </td>
                <td>{p.por_revisar || '—'}</td>
                <td>{p.caduca ? fecha(p.caduca) : '—'}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  {/snippet}
</Cargando>

<style>
  form {
    display: grid;
    gap: 12px;
    max-width: 480px;
    margin: 12px 0;
  }
  form label {
    display: grid;
    gap: 4px;
  }
  form label.marca {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  ul {
    padding-left: 20px;
  }
</style>
