<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import { fechaHora } from '#lib/ui/formato.ts';
  import FichaPersona from '#lib/features/usuarios/FichaPersona.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  type Rol = 'administrador' | 'responsable' | 'tecnico' | 'operador' | 'consulta' | 'soporte' | 'plataforma';
  /** Las mismas figuras que define el servidor (features/usuarios/domain/roles.ts). */
  const ROLES: Record<Rol, string> = {
    administrador: 'Administrador',
    responsable: 'Responsable de mantenimiento',
    tecnico: 'Técnico de mantenimiento',
    operador: 'Operador de máquina',
    consulta: 'Solo consulta',
    soporte: 'Soporte técnico (solo con acceso autorizado)',
    plataforma: 'Administración de la plataforma (sin ver datos de mantenimiento)',
  };
  const llevaEspecialidad = (r: Rol) => r === 'tecnico' || r === 'operador';

  /**
   * Personas que entran en la aplicación: rol (fija qué puede hacer cada una, ver docs/ingenieria/roles.md),
   * especialidad (de la tabla maestra) y sus datos: teléfono, puesto, coste por hora y notas.
   */
  const sesion = leerSesion();
  const especialidades = api('GET', '/api/maestros/{lista}', { params: { lista: 'especialidades' } }).then((m) =>
    m.filas.filter((f) => f.activo),
  );
  let abierta = $state(0);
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
  let especialidad = $state('general');
  let puesto = $state('');
  let telefono = $state('');
  let coste_hora = $state<number | null>(null);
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
          puesto,
          telefono,
          coste_hora,
        },
      });
      avisos.ok(`Alta hecha. ${nombre} cambiará la contraseña al entrar.`);
      nombre = email = password = puesto = telefono = '';
      coste_hora = null;
      alta = false;
      version++;
    });
  }

  async function cambiar(id: number, cambios: { rol?: Rol; especialidad?: string; activo?: boolean }) {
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
            {#await especialidades then lista}
              {#each lista as x (x.codigo)}<option value={x.codigo}>{x.nombre}</option>{/each}
            {/await}
          </select>
        </label>
      {/if}
      <label class="campo"><span>Puesto</span><input maxlength="80" bind:value={puesto} /></label>
      <label class="campo"><span>Teléfono</span><input type="tel" maxlength="40" bind:value={telefono} /></label>
      <label class="campo">
        <span>Coste por hora (€)</span><input type="number" min="0" step="0.01" bind:value={coste_hora} />
      </label>
    </div>
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <div><button class="btn primario" disabled={form.ocupado}>Dar de alta</button></div>
  </form>
{/if}

<Cargando promesa={personas}>
  {#snippet children(lista)}
    <table>
      <thead>
        <tr><th>Nombre</th><th>Rol</th><th>Especialidad</th><th>Última conexión</th><th>Activa</th><th></th></tr>
      </thead>
      <tbody>
        {#each lista as p (p.id)}
          <tr class:inactiva={!p.activo}>
            <td>
              <button class="enlace" type="button" onclick={() => (abierta = abierta === p.id ? 0 : p.id)}>
                {p.nombre}
              </button>
              <div class="muted">{p.puesto || p.email}</div>
            </td>
            <td>
              <select value={p.rol} onchange={(e) => cambiar(p.id, { rol: e.currentTarget.value as Rol })}>
                {#each Object.entries(ROLES) as [v, n] (v)}<option value={v}>{n}</option>{/each}
              </select>
            </td>
            <td>
              {#if llevaEspecialidad(p.rol)}
                <select value={p.especialidad} onchange={(e) => cambiar(p.id, { especialidad: e.currentTarget.value })}>
                  {#await especialidades then lista}
                    {#if !lista.some((x) => x.codigo === p.especialidad)}
                      <option value={p.especialidad}>{p.especialidad}</option>
                    {/if}
                    {#each lista as x (x.codigo)}<option value={x.codigo}>{x.nombre}</option>{/each}
                  {/await}
                </select>
              {:else}—{/if}
            </td>
            <td>{fechaHora(p.ultima_conexion)}</td>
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
          {#if abierta === p.id}
            <tr>
              <td colspan="6">
                <FichaPersona
                  persona={p}
                  alGuardar={() => {
                    abierta = 0;
                    version++;
                  }}
                  alCerrar={() => (abierta = 0)}
                />
              </td>
            </tr>
          {/if}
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
  .enlace {
    background: none;
    border: 0;
    padding: 0;
    color: var(--link);
    cursor: pointer;
    font: inherit;
    text-align: left;
  }
</style>
