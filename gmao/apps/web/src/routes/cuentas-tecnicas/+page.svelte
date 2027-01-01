<script lang="ts">
  import Icono from '#lib/features/marco/Icono.svelte';
  import { resolve } from '$app/paths';
  import { api, mensajeDeError } from '#lib/api/client.ts';
  import { ROLES, type Rol } from '#lib/features/usuarios/personas.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaHora } from '#lib/ui/formato.ts';
  import { copiar } from '#lib/ui/portapapeles.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { conFicha } from '#lib/features/usuarios/ficha-breve.svelte.ts';

  /**
   * Cuentas técnicas: para que otro programa (un lector de contadores, un ERP…) use la API. Son independientes de las
   * cuentas personales: tienen su finalidad, su responsable y su rol, y no entran con contraseña sino con una
   * credencial que se enseña una sola vez. Rotarla anula la anterior al momento y no toca ninguna otra cuenta.
   */
  let version = $state(0);
  const cuentas = $derived.by(() => {
    void version;
    return api('GET', '/api/cuentas-tecnicas');
  });
  const personas = api('GET', '/api/usuarios')
    .then((l) => l.filter((p) => p.estado_cuenta === 'activa' && !p.tecnica && p.relacion_estado === 'activa'))
    .catch(() => []);

  let nombre = $state('');
  let finalidad = $state('');
  let rol = $state<Rol>('operador');
  let responsable_id = $state<number | null>(null);
  let credencial = $state<{ nombre: string; valor: string } | null>(null);
  const form = new EstadoForm();

  function crear(e: SubmitEvent) {
    e.preventDefault();
    if (responsable_id === null) return;
    void form.run(async () => {
      const r = await api('POST', '/api/cuentas-tecnicas', {
        body: { nombre: nombre.trim(), finalidad: finalidad.trim(), rol, responsable_id: responsable_id! },
      });
      credencial = { nombre, valor: r.credencial };
      nombre = finalidad = '';
      version++;
    });
  }

  async function rotar(id: number, quien: string) {
    try {
      const r = await api('POST', '/api/cuentas-tecnicas/{id}/rotar', { params: { id } });
      credencial = { nombre: quien, valor: r.credencial };
      avisos.ok('Credencial nueva: la anterior ya no vale');
      version++;
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }
</script>

<h1>Cuentas técnicas</h1>
<p class="muted">
  Para que otro programa use la API con un rol propio. Mandan la credencial en la cabecera
  <code>Authorization: Bearer …</code>. Lo que hacen queda en la auditoría como hecho por una cuenta técnica.
</p>

<form class="formulario" onsubmit={crear}>
  <div class="rejilla">
    <label class="campo">
      <span><Icono nombre="tag" tamano={16} />Nombre</span><input
        placeholder="Obligatorio"
        required
        maxlength="100"
        bind:value={nombre}
      />
    </label>
    <label class="campo">
      <span><Icono nombre="briefcase" tamano={16} />Finalidad</span><input
        placeholder="Obligatorio"
        required
        maxlength="300"
        bind:value={finalidad}
      />
    </label>
    <label class="campo">
      <span><Icono nombre="shield" tamano={16} />Rol</span>
      <select bind:value={rol}>
        {#each Object.entries(ROLES) as [v, n] (v)}<option value={v}>{n}</option>{/each}
      </select>
    </label>
    <label class="campo">
      <span><Icono nombre="user" tamano={16} />Responsable</span>
      <select required bind:value={responsable_id}>
        <option value={null}>—</option>
        {#await personas then l}
          {#each l as x (x.id)}<option value={x.id}>{x.nombre}</option>{/each}
        {/await}
      </select>
    </label>
  </div>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div><button class="btn primario" disabled={form.ocupado}>Crear la cuenta</button></div>
</form>

{#if credencial}
  <div class="panel" role="status">
    <p>Credencial de «{credencial.nombre}». Guárdala ahora: no se volverá a enseñar.</p>
    <code>{credencial.valor}</code>
    <div class="fila">
      <button class="btn" type="button" onclick={() => copiar(credencial!.valor, 'Credencial copiada')}>Copiar</button>
      <button class="btn sutil" type="button" onclick={() => (credencial = null)}>Ya la he guardado</button>
    </div>
  </div>
{/if}

<Cargando promesa={cuentas}>
  {#snippet children(lista)}
    {#if lista.length}
      <div class="tabla-ancha">
        <table>
          <thead>
            <tr>
              <th>Cuenta</th><th>Rol</th><th>Responsable</th><th>Credencial desde</th><th>Último uso</th><th></th>
            </tr>
          </thead>
          <tbody>
            {#each lista as k (k.id)}
              <tr class:baja={k.estado_cuenta !== 'activa'}>
                <td>
                  <a href={resolve('/usuarios/[id]', { id: String(k.id) })}><strong>{k.nombre}</strong></a>
                  <span class="sub">{k.finalidad}{k.estado_cuenta !== 'activa' ? ` · ${k.estado_cuenta}` : ''}</span>
                </td>
                <td>{ROLES[k.rol]}</td>
                <td><span {...conFicha(k.responsable_id, k.responsable)}>{k.responsable ?? '—'}</span></td>
                <td class="muted">{fechaHora(k.credencial_desde)}</td>
                <td class="muted">{fechaHora(k.ultima_conexion)}</td>
                <td>
                  {#if k.estado_cuenta !== 'baja'}
                    <button class="btn sutil" type="button" onclick={() => rotar(k.id, k.nombre)}>
                      Rotar credencial
                    </button>
                  {/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      <p class="muted">Para suspenderla o darla de baja, abre su ficha.</p>
    {:else}
      <p class="muted">No hay cuentas técnicas.</p>
    {/if}
  {/snippet}
</Cargando>

<style>
  .panel {
    display: grid;
    gap: 12px;
    margin: 12px 0 20px;
  }
  code {
    overflow-wrap: anywhere;
  }
  .sub {
    display: block;
    color: var(--muted);
    font-size: 0.9em;
  }
  .baja {
    opacity: 0.85;
  }
</style>
