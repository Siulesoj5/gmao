<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import Grupo from '#lib/ui/Grupo.svelte';
  import { Plegados } from '#lib/ui/recordar.svelte.ts';
  import { chapaDescartado, chapaOrigen, nombrePermiso, porGrupoPermiso, type FilaPermiso } from './vista.ts';

  /**
   * Simulación de permisos: qué puede hacer una persona en esta organización y de dónde sale cada permiso (rol,
   * permiso propio, alcance de administración o acceso de soporte), y qué se le descarta y por qué. Usa el mismo
   * cálculo que el servidor en cada petición.
   */
  let { id }: { id: number } = $props();
  type Simulacion = Respuesta<'/api/organizaciones/{id}/permisos'>;
  const personas = api('GET', '/api/usuarios').catch(() => []);
  let usuario = $state('');
  let resultado = $state<Simulacion | null>(null);
  let error = $state('');

  async function simular() {
    error = '';
    resultado = null;
    if (!usuario) return;
    try {
      resultado = await api('GET', '/api/organizaciones/{id}/permisos', {
        params: { id },
        query: { usuario_id: Number(usuario) },
      });
    } catch (e) {
      error = mensajeDeError(e);
    }
  }
  $effect(() => {
    void id;
    void simular();
  });
  const plegados = new Plegados('administracion.permisos');
  // La vista de usuario (ver el programa como esa persona, sin poder cambiar nada) es solo para administradores.
  const sesion = leerSesion();
  const puedeVerComo = sesion.yo?.rol === 'administrador';
  async function verComo() {
    try {
      await sesion.verComo(Number(usuario));
      await goto(resolve('/'));
    } catch (e) {
      error = mensajeDeError(e);
    }
  }
  const filas = $derived.by((): FilaPermiso[] =>
    resultado
      ? [
          ...resultado.permisos.map((p) => ({ permiso: p.permiso, tiene: true, origenes: p.origenes })),
          ...resultado.descartados.map((d) => ({
            permiso: d.permiso,
            tiene: false,
            origenes: [],
            motivo: d.motivo,
            texto: d.texto,
          })),
        ]
      : [],
  );
  const grupos = $derived(porGrupoPermiso(filas));
  const temporales = $derived(
    resultado?.permisos.filter((p) => p.origenes.some((o) => o.tipo === 'propio' && o.hasta)).length ?? 0,
  );
  const prohibidos = $derived(resultado?.descartados.filter((d) => d.motivo === 'prohibido').length ?? 0);
</script>

<div class="barra">
  <label class="elegir-persona">
    <Icono nombre="user-search" tamano={16} />
    <select bind:value={usuario} onchange={simular} aria-label="Persona">
      <option value="">Elige una persona…</option>
      {#await personas then lista}
        {#each lista.filter((p) => p.activo) as p (p.id)}<option value={String(p.id)}>{p.nombre}</option>{/each}
      {/await}
    </select>
  </label>
  {#if usuario && puedeVerComo && Number(usuario) !== sesion.yo?.id}
    <button class="btn" type="button" onclick={verComo}>
      <Icono nombre="eye" tamano={15} />Ver el programa como esta persona
    </button>
  {/if}
  <span class="muted pequeno">
    Qué podría hacer si trabajara en esta organización. Se calcula igual que al entrar en el programa.
  </span>
</div>
{#if error}<p class="error" role="alert">{error}</p>{/if}
{#if resultado}
  {#if !resultado.acceso}
    <p class="aviso-fila">
      <span class="chapa alerta">Sin acceso</span> No puede entrar en esta organización: no tiene ningún permiso aquí.
    </p>
  {:else}
    <p class="resumen">
      <span><b>{resultado.permisos.length}</b> permisos</span>
      {#if temporales}<span><b>{temporales}</b> temporales</span>{/if}
      {#if prohibidos}<span class="rojo"><b>{prohibidos}</b> prohibidos</span>{/if}
      {#if resultado.soporte}<span class="muted">
          Entra por un acceso de soporte: solo consulta y queda auditado.
        </span>{/if}
      {#if resultado.activos_limitados !== null}
        <span class="muted">Limitada a {resultado.activos_limitados} máquinas.</span>
      {/if}
    </p>
  {/if}
  {#each grupos as g (g.grupo)}
    <Grupo
      nombre={g.grupo}
      n={g.filas.length}
      plegado={plegados.plegado(g.grupo)}
      alternar={() => plegados.alternar(g.grupo)}
    >
      <div class="tabla-ancha">
        <table class="fija">
          <colgroup><col style:width="36%" /><col style:width="200px" /><col /></colgroup>
          <thead><tr><th>Permiso</th><th>De dónde sale</th><th>Detalle</th></tr></thead>
          <tbody>
            {#each g.filas as f (f.permiso)}
              <tr>
                <td>
                  <span class="permiso" class:quitado={!f.tiene} title={f.permiso}>
                    <Icono nombre={f.tiene ? 'check' : 'x'} tamano={15} />{nombrePermiso(f.permiso)}
                  </span>
                </td>
                <td>
                  {#if f.tiene}
                    {#each f.origenes as o, i (i)}
                      {@const c = chapaOrigen(o)}<span class="chapa sin-punto {c.tono}">{c.nombre}</span>
                    {/each}
                  {:else}
                    {@const c = chapaDescartado(f.motivo ?? '')}<span class="chapa sin-punto {c.tono}">{c.nombre}</span>
                  {/if}
                </td>
                <td class="muted">
                  {f.tiene ? f.origenes.map((o) => o.texto).join(' · ') : f.texto}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </Grupo>
  {/each}
{/if}

<style>
  .barra {
    display: flex;
    align-items: center;
    gap: 14px;
    flex-wrap: wrap;
    margin: 0 0 14px;
  }
  .elegir-persona {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 0 0 0 10px;
    background: var(--hoja);
  }
  .elegir-persona select {
    border: 0;
    background: transparent;
    min-width: 240px;
  }
  .pequeno {
    font-size: 13px;
  }
  .resumen {
    display: flex;
    flex-wrap: wrap;
    gap: 18px;
    margin: 0 0 14px;
  }
  .resumen b {
    font-weight: 650;
  }
  .rojo {
    color: var(--danger);
  }
  .fija {
    table-layout: fixed;
    width: 100%;
  }
  .permiso {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  .permiso > :global(svg) {
    color: var(--ok);
    flex: none;
  }
  .permiso.quitado {
    color: var(--muted);
    text-decoration: line-through;
  }
  .permiso.quitado > :global(svg) {
    color: var(--muted);
  }
  td .chapa + .chapa {
    margin-left: 4px;
  }
  .aviso-fila {
    display: flex;
    align-items: center;
    gap: 10px;
  }
</style>
