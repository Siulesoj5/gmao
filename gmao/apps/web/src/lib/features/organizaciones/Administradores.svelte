<script lang="ts">
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import type { Permiso } from '#lib/features/sesion/sesion.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { PERMISOS_ADMINISTRACION } from './etiquetas.ts';

  /**
   * Administradores con alcance: personas que administran esta organización (y las que cuelgan de ella) con unos
   * permisos concretos. Solo se dan permisos que tiene quien los da.
   */
  let { id }: { id: number } = $props();
  type Admin = Respuesta<'/api/organizaciones/{id}/administradores'>[number];
  let admins = $state<Admin[]>([]);
  const personas = api('GET', '/api/usuarios').catch(() => []);
  let nuevo = $state('');
  const cargar = async () => {
    admins = await api('GET', '/api/organizaciones/{id}/administradores', { params: { id } }).catch(() => []);
  };
  $effect(() => {
    void id;
    void cargar();
  });

  async function guardar(lista: { usuario_id: number; permisos: Permiso[] }[]) {
    try {
      await api('PUT', '/api/organizaciones/{id}/administradores', {
        params: { id },
        body: { administradores: lista },
      });
      avisos.ok('Guardado');
      await cargar();
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }
  const actual = () => admins.map((a) => ({ usuario_id: a.usuario_id, permisos: [...a.permisos] }));
  function cambiar(usuario: number, permiso: Permiso, si: boolean) {
    const lista = actual().map((a) =>
      a.usuario_id === usuario
        ? { ...a, permisos: si ? [...a.permisos, permiso] : a.permisos.filter((p) => p !== permiso) }
        : a,
    );
    void guardar(lista.filter((a) => a.permisos.length));
  }
</script>

<table>
  <thead>
    <tr>
      <th>Persona</th>
      {#each PERMISOS_ADMINISTRACION as [p, n] (p)}<th title={n}>{n}</th>{/each}
    </tr>
  </thead>
  <tbody>
    {#each admins as a (a.usuario_id)}
      <tr>
        <td>{a.nombre}<br /><span class="muted">{a.email}</span></td>
        {#each PERMISOS_ADMINISTRACION as [p, n] (p)}
          <td>
            <input
              type="checkbox"
              aria-label="{n}: {a.nombre}"
              checked={a.permisos.includes(p)}
              onchange={(e) => cambiar(a.usuario_id, p, e.currentTarget.checked)}
            />
          </td>
        {/each}
      </tr>
    {:else}
      <tr>
        <td colspan={PERMISOS_ADMINISTRACION.length + 1} class="muted">
          Nadie tiene alcance puesto en esta organización.
        </td>
      </tr>
    {/each}
  </tbody>
</table>
<div class="fila">
  <select bind:value={nuevo} aria-label="Persona">
    <option value="">Añadir una persona…</option>
    {#await personas then ps}
      {#each ps.filter((p) => p.activo && !admins.some((a) => a.usuario_id === p.id)) as p (p.id)}
        <option value={String(p.id)}>{p.nombre}</option>
      {/each}
    {/await}
  </select>
  <button
    class="btn"
    type="button"
    disabled={!nuevo}
    onclick={() => {
      void guardar([...actual(), { usuario_id: Number(nuevo), permisos: ['organizaciones.gestionar'] }]);
      nuevo = '';
    }}
  >
    Dar alcance
  </button>
</div>
<p class="muted">Las personas que se pueden añadir son las de la organización en la que estás trabajando.</p>
