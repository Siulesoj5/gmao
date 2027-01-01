<script lang="ts">
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { nombrePermiso, PERMISOS as NOMBRES } from '#lib/features/organizaciones/vista.ts';
  import { ROLES, type Rol } from '#lib/features/usuarios/personas.ts';
  import { fecha } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Roles propios de la organización: cada uno parte de un rol del programa y le añade o le quita permisos. Los de
   * las organizaciones de encima se ven y se dan, pero se cambian allí. Cambiar uno no cambia el rol del programa
   * ni el de otra organización.
   */
  type Datos = Respuesta<'/api/roles'>;
  type RolPropio = Datos['roles'][number];
  type Permiso = Datos['permisos'][number];
  let d = $state<Datos | null>(null);
  let error = $state('');
  const cargar = async () => {
    try {
      d = await api('GET', '/api/roles');
      error = '';
    } catch (e) {
      error = mensajeDeError(e);
    }
  };
  void cargar();

  /** El formulario: nuevo (id null) o uno que se cambia. */
  let f = $state<{
    id: number | null;
    nombre: string;
    plantilla: Rol;
    descripcion: string;
    permisos: Permiso[];
    personas: number;
    motivo: string;
  } | null>(null);
  const deLaPlantilla = (p: Rol): Permiso[] => d?.plantillas.find((x) => x.rol === p)?.permisos ?? [];
  const nuevo = () =>
    (f = {
      id: null,
      nombre: '',
      plantilla: 'tecnico',
      descripcion: '',
      permisos: [...deLaPlantilla('tecnico')],
      personas: 0,
      motivo: '',
    });
  const editar = (r: RolPropio) =>
    (f = {
      id: r.id,
      nombre: r.nombre,
      plantilla: r.plantilla,
      descripcion: r.descripcion,
      permisos: [...r.permisos],
      personas: r.personas,
      motivo: '',
    });
  const cambios = $derived.by(() => {
    if (!f) return [];
    const base = deLaPlantilla(f.plantilla);
    const sel = f.permisos;
    return [
      ...sel.filter((p) => !base.includes(p)).map((permiso) => ({ permiso, concedido: true })),
      ...base.filter((p) => !sel.includes(p)).map((permiso) => ({ permiso, concedido: false })),
    ] as { permiso: Datos['permisos'][number]; concedido: boolean }[];
  });
  const grupos = $derived.by(() => {
    const g: Record<string, Permiso[]> = {};
    for (const p of d?.permisos ?? []) {
      if (d?.centrales.includes(p)) continue;
      const n = NOMBRES[p]?.grupo ?? 'Otros';
      (g[n] ??= []).push(p);
    }
    return Object.entries(g);
  });

  async function guardar(e: SubmitEvent) {
    e.preventDefault();
    if (!f) return;
    try {
      if (f.id === null) {
        await api('POST', '/api/roles', {
          body: { nombre: f.nombre.trim(), plantilla: f.plantilla, descripcion: f.descripcion.trim(), cambios },
        });
        avisos.ok('Rol creado');
      } else {
        await api('PUT', '/api/roles/{id}', {
          params: { id: f.id },
          body: {
            nombre: f.nombre.trim(),
            descripcion: f.descripcion.trim(),
            cambios,
            ...(f.motivo.trim() ? { motivo: f.motivo.trim() } : {}),
          },
        });
        avisos.ok('Rol guardado');
      }
      f = null;
      await cargar();
    } catch (er) {
      avisos.error(mensajeDeError(er));
    }
  }

  /** Desactivar un rol que alguien tiene pide motivo: quien lo tiene vuelve a su rol del programa. */
  let desactivando = $state<{ r: RolPropio; motivo: string } | null>(null);
  async function activar(r: RolPropio, motivo = '') {
    if (r.activo && r.personas && !motivo) return (desactivando = { r, motivo: '' });
    desactivando = null;
    try {
      await api('PUT', '/api/roles/{id}', {
        params: { id: r.id },
        body: { activo: !r.activo, ...(motivo ? { motivo } : {}) },
      });
      await cargar();
    } catch (er) {
      avisos.error(mensajeDeError(er));
    }
  }

  async function borrar(r: RolPropio) {
    try {
      await api('DELETE', '/api/roles/{id}', { params: { id: r.id } });
      avisos.ok('Rol borrado');
      await cargar();
    } catch (er) {
      avisos.error(mensajeDeError(er));
    }
  }
</script>

<div class="cabecera">
  <h1>Roles propios</h1>
  <button class="btn primario" type="button" onclick={nuevo}><Icono nombre="plus" tamano={16} />Nuevo rol</button>
</div>
<p class="muted">
  Un rol propio parte de un rol del programa y le añade o le quita permisos. Lo ven y lo usan esta organización y las de
  debajo. Cambiarlo no cambia el rol del programa ni el de otras organizaciones. Se da desde la ficha de cada persona.
</p>
{#if error}<p class="error" role="alert">{error}</p>{/if}

{#if f && d}
  <form class="formulario hoja" onsubmit={guardar}>
    <div class="fila">
      <label class="campo">
        <span>Nombre</span><input bind:value={f.nombre} maxlength="60" required placeholder="Técnico sin almacén" />
      </label>
      <label class="campo">
        <span>Parte de</span>
        {#if f.id === null}
          <select bind:value={f.plantilla} onchange={() => f && (f.permisos = [...deLaPlantilla(f.plantilla)])}>
            {#each d.plantillas as p (p.rol)}<option value={p.rol}>{p.nombre}</option>{/each}
          </select>
        {:else}
          <strong class="plantilla">{ROLES[f.plantilla]}</strong>
        {/if}
      </label>
    </div>
    <label class="campo"><span>Para qué es</span><input bind:value={f.descripcion} maxlength="300" /></label>
    <div class="permisos">
      {#each grupos as [g, ps] (g)}
        <fieldset>
          <legend>{g}</legend>
          {#each ps as p (p)}
            {@const base = deLaPlantilla(f.plantilla).includes(p)}
            {@const marcado = f.permisos.includes(p)}
            <label class:cambiado={base !== marcado}>
              <input
                type="checkbox"
                checked={marcado}
                onchange={(e) =>
                  f && (f.permisos = e.currentTarget.checked ? [...f.permisos, p] : f.permisos.filter((x) => x !== p))}
              />
              {nombrePermiso(p)}
              {#if base !== marcado}<small>{marcado ? 'añadido' : 'quitado'}</small>{/if}
            </label>
          {/each}
        </fieldset>
      {/each}
    </div>
    <p class="muted">
      {cambios.length
        ? `${cambios.length} cambios sobre «${ROLES[f.plantilla]}».`
        : `Igual que «${ROLES[f.plantilla]}».`}
      No se puede añadir lo que tú no tienes.
    </p>
    {#if f.id !== null && f.personas}
      <label class="campo">
        <span>Motivo (lo tienen {f.personas} personas)</span>
        <input bind:value={f.motivo} maxlength="300" placeholder="Hace falta si les quitas algo" />
      </label>
    {/if}
    <div class="botones">
      <button class="btn primario">Guardar</button>
      <button class="btn" type="button" onclick={() => (f = null)}>Cancelar</button>
    </div>
  </form>
{/if}

{#if desactivando}
  {@const x = desactivando}
  <form
    class="formulario hoja"
    onsubmit={(e) => {
      e.preventDefault();
      void activar(x.r, x.motivo.trim());
    }}
  >
    <p>
      «{x.r.nombre}» lo tienen {x.r.personas} personas: al desactivarlo vuelven a «{ROLES[x.r.plantilla]}».
    </p>
    <label class="campo"><span>Motivo</span><input bind:value={x.motivo} required maxlength="300" /></label>
    <div class="botones">
      <button class="btn primario" disabled={!x.motivo.trim()}>Desactivar</button>
      <button class="btn" type="button" onclick={() => (desactivando = null)}>Cancelar</button>
    </div>
  </form>
{/if}

{#if d}
  {#if d.roles.length === 0}
    <p class="muted">Todavía no hay roles propios.</p>
  {:else}
    <table class="tabla">
      <thead>
        <tr><th>Rol</th><th>Parte de</th><th>Cambios</th><th>Personas</th><th>Cambiado</th><th></th></tr>
      </thead>
      <tbody>
        {#each d.roles as r (r.id)}
          <tr class:inactiva={!r.activo}>
            <td>
              <strong>{r.nombre}</strong>
              {#if !r.activo}<span class="chapa gris">Desactivado</span>{/if}
              {#if r.heredado}<span class="chapa violeta" title="Se cambia allí">De {r.organizacion}</span>{/if}
              {#if r.descripcion}<div class="muted">{r.descripcion}</div>{/if}
            </td>
            <td>{ROLES[r.plantilla]}</td>
            <td class="cambios">
              {#each r.anadidos as p (p)}<span class="mas">+ {nombrePermiso(p)}</span>{/each}
              {#each r.quitados as p (p)}<span class="menos">− {nombrePermiso(p)}</span>{/each}
              {#if !r.anadidos.length && !r.quitados.length}<span class="muted">Ninguno</span>{/if}
            </td>
            <td>{r.personas}</td>
            <td>{fecha(r.actualizado)}</td>
            <td class="acciones">
              {#if !r.heredado}
                <button class="btn sutil peq" title="Cambiar" onclick={() => editar(r)}>
                  <Icono nombre="pencil" tamano={14} />
                </button>
                <button class="btn sutil peq" onclick={() => activar(r)}>{r.activo ? 'Desactivar' : 'Activar'}</button>
                {#if !r.personas}
                  <button class="btn sutil peq" title="Borrar" onclick={() => borrar(r)}>
                    <Icono nombre="trash-2" tamano={14} />
                  </button>
                {/if}
              {/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
{/if}

<style>
  .cabecera {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .hoja {
    margin: 12px 0 18px;
    padding: 14px;
    border: 1px solid var(--border);
    border-radius: 8px;
  }
  .fila {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }
  .permisos {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
    gap: 10px;
  }
  fieldset {
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 6px 10px;
    display: grid;
    gap: 4px;
    font-size: 13px;
  }
  legend {
    font-weight: 600;
    font-size: 12.5px;
  }
  fieldset label {
    display: flex;
    gap: 6px;
    align-items: center;
  }
  .cambiado {
    font-weight: 600;
  }
  .cambiado small {
    font-weight: 400;
    color: var(--muted, #888);
  }
  .plantilla {
    padding: 8px 0;
  }
  .botones {
    display: flex;
    gap: 8px;
  }
  .cambios {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 10px;
    font-size: 13px;
  }
  .mas {
    color: var(--ok, #2e7d32);
  }
  .menos {
    color: var(--danger, #b42318);
  }
  .acciones {
    white-space: nowrap;
    text-align: right;
  }
  .inactiva td {
    opacity: 0.85;
  }
</style>
