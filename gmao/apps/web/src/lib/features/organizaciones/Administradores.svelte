<script lang="ts">
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import type { Permiso } from '#lib/features/sesion/sesion.svelte.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import Avatar from '#lib/ui/Avatar.svelte';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { menuContextual } from '#lib/ui/clic-derecho.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { accionesPersona } from '#lib/features/usuarios/acciones-persona.ts';
  import { menuPersona } from '#lib/features/usuarios/menu-persona.ts';
  import { PERMISOS_ADMINISTRACION } from './etiquetas.ts';
  import { conFicha } from '#lib/features/usuarios/ficha-breve.svelte.ts';

  /**
   * Administradores con alcance: personas que administran esta organización (y las que cuelgan de ella) con unos
   * permisos concretos. Solo se dan permisos que tiene quien los da.
   */
  let { id }: { id: number } = $props();
  const sesion = leerSesion();
  const accPersona = accionesPersona((u) => sesion.verComo(u));
  const quien = $derived({ yo: sesion.yo?.id, administrador: sesion.yo?.rol === 'administrador' });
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
    const params = { id };
    const antes = actual();
    try {
      await api('PUT', '/api/organizaciones/{id}/administradores', { params, body: { administradores: lista } });
      avisos.hecho(
        'Guardado',
        () => api('PUT', '/api/organizaciones/{id}/administradores', { params, body: { administradores: antes } }),
        cargar,
      );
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

<p class="muted">
  Personas que administran esta organización (y las que cuelgan de ella) con unos permisos concretos. Solo se dan
  permisos que tiene quien los da.
</p>
<div class="tabla-ancha">
  <table class="fija">
    <colgroup><col style:width="260px" /><col /></colgroup>
    <thead><tr><th>Persona</th><th>Qué puede hacer aquí</th></tr></thead>
    <tbody>
      {#each admins as a (a.usuario_id)}
        <tr
          use:menuContextual={() =>
            menuPersona({ id: a.usuario_id, nombre: a.nombre, email: a.email }, quien, accPersona)}
        >
          <td>
            <span class="persona" {...conFicha(a.usuario_id, a.nombre)}>
              <Avatar nombre={a.nombre} tamano={28} />
              <span><span class="nombre">{a.nombre}</span><span class="muted correo">{a.email}</span></span>
            </span>
          </td>
          <td>
            <div class="permisos">
              {#each PERMISOS_ADMINISTRACION as [p, n] (p)}
                <label class="casilla">
                  <input
                    type="checkbox"
                    aria-label="{n}: {a.nombre}"
                    checked={a.permisos.includes(p)}
                    onchange={(e) => cambiar(a.usuario_id, p, e.currentTarget.checked)}
                  />
                  {n}
                </label>
              {/each}
            </div>
          </td>
        </tr>
      {:else}
        <tr><td colspan="2" class="muted">Nadie tiene alcance puesto en esta organización.</td></tr>
      {/each}
    </tbody>
  </table>
</div>
<div class="anadir">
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
    <Icono nombre="plus" tamano={15} />Dar alcance
  </button>
  <span class="muted pequeno">Se pueden añadir las personas de la organización en la que estás trabajando.</span>
</div>

<style>
  .fija {
    table-layout: fixed;
    width: 100%;
  }
  .persona {
    display: inline-flex;
    align-items: center;
    gap: 10px;
  }
  .nombre {
    display: block;
    font-weight: 550;
  }
  .correo {
    display: block;
    font-size: 13px;
  }
  .permisos {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
    gap: 6px 16px;
  }
  .casilla {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    font-size: 13.5px;
  }
  .casilla input {
    margin-top: 3px;
  }
  .anadir {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    margin-top: 12px;
  }
  .pequeno {
    font-size: 13px;
  }
</style>
