<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  type Rol = 'administrador' | 'responsable' | 'tecnico' | 'operador' | 'consulta';
  type Especialidad = 'mecanica' | 'electrica' | 'automatizacion' | 'neumatica_hidraulica' | 'lubricacion' | 'general';

  /** Las mismas cinco figuras que define el servidor (features/usuarios/domain/roles.ts). */
  const ROLES: Record<Rol, string> = {
    administrador: 'Administrador',
    responsable: 'Responsable de mantenimiento',
    tecnico: 'Técnico de mantenimiento',
    operador: 'Operador de máquina',
    consulta: 'Solo consulta',
  };
  const ESPECIALIDADES: Record<Especialidad, string> = {
    mecanica: 'Mecánica',
    electrica: 'Eléctrica',
    automatizacion: 'Automatización',
    neumatica_hidraulica: 'Neumática e hidráulica',
    lubricacion: 'Lubricación',
    general: 'General',
  };
  const llevaEspecialidad = (r: Rol) => r === 'tecnico' || r === 'operador';

  const sesion = leerSesion();
  let version = $state(0);
  const personas = $derived.by(() => {
    void version;
    return api('GET', '/api/usuarios');
  });

  let alta = $state(false);
  let nombre = $state('');
  let email = $state('');
  let password = $state('');
  let rol = $state<Rol>('operador');
  let especialidad = $state<Especialidad>('mecanica');
  const form = new EstadoForm();

  function crear(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/usuarios', {
        body: {
          nombre: nombre.trim(),
          email: email.trim(),
          password,
          rol,
          ...(llevaEspecialidad(rol) ? { especialidad } : {}),
        },
      });
      avisos.ok(`Alta hecha. ${nombre} cambiará la contraseña al entrar.`);
      nombre = email = password = '';
      alta = false;
      version++;
    });
  }

  async function cambiar(id: number, cambios: { rol?: Rol; especialidad?: Especialidad; activo?: boolean }) {
    try {
      await api('PATCH', '/api/usuarios/{id}', { params: { id }, body: cambios });
      avisos.ok('Guardado');
    } catch (e) {
      avisos.error(e instanceof Error ? e.message : 'No se ha podido guardar');
    }
    version++;
  }
</script>

<div class="fila cabeza">
  <h1>Personas</h1>
  <button class="btn primario" type="button" onclick={() => (alta = !alta)}>Dar de alta</button>
</div>

{#if alta}
  <form class="panel alta" onsubmit={crear}>
    <div class="rejilla">
      <label class="campo"><span>Nombre</span><input required bind:value={nombre} /></label>
      <label class="campo"><span>Email</span><input type="email" required bind:value={email} /></label>
      <label class="campo">
        <span>Contraseña inicial</span><input required minlength="10" bind:value={password} />
      </label>
      <label class="campo">
        <span>Rol</span>
        <select bind:value={rol}>
          {#each Object.entries(ROLES) as [v, n] (v)}<option value={v}>{n}</option>{/each}
        </select>
      </label>
      {#if llevaEspecialidad(rol)}
        <label class="campo">
          <span>Especialidad</span>
          <select bind:value={especialidad}>
            {#each Object.entries(ESPECIALIDADES) as [v, n] (v)}<option value={v}>{n}</option>{/each}
          </select>
        </label>
      {/if}
    </div>
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <div><button class="btn primario" disabled={form.ocupado}>Dar de alta</button></div>
  </form>
{/if}

<Cargando promesa={personas}>
  {#snippet children(lista)}
    <table>
      <thead><tr><th>Nombre</th><th>Email</th><th>Rol</th><th>Especialidad</th><th>Activa</th><th></th></tr></thead>
      <tbody>
        {#each lista as p (p.id)}
          <tr class:inactiva={!p.activo}>
            <td>{p.nombre}</td>
            <td>{p.email}</td>
            <td>
              <select value={p.rol} onchange={(e) => cambiar(p.id, { rol: e.currentTarget.value as Rol })}>
                {#each Object.entries(ROLES) as [v, n] (v)}<option value={v}>{n}</option>{/each}
              </select>
            </td>
            <td>
              {#if llevaEspecialidad(p.rol)}
                <select
                  value={p.especialidad}
                  onchange={(e) => cambiar(p.id, { especialidad: e.currentTarget.value as Especialidad })}
                >
                  {#each Object.entries(ESPECIALIDADES) as [v, n] (v)}<option value={v}>{n}</option>{/each}
                </select>
              {:else}—{/if}
            </td>
            <td>
              <input
                type="checkbox"
                checked={Boolean(p.activo)}
                onchange={(e) => cambiar(p.id, { activo: e.currentTarget.checked })}
              />
            </td>
            <td>
              {#if p.id !== sesion.yo?.id && p.activo}
                <button class="btn sutil" type="button" onclick={() => sesion.verComo(p.id)}>Ver como</button>
              {/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/snippet}
</Cargando>

<style>
  .cabeza {
    justify-content: space-between;
  }
  .alta {
    display: grid;
    gap: 12px;
    margin-bottom: 16px;
  }
  .inactiva {
    opacity: 0.55;
  }
</style>
