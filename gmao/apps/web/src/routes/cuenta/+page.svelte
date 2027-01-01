<script lang="ts">
  import { resolve } from '$app/paths';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Contar from '#lib/features/entregas/Contar.svelte';
  import Cosas from '#lib/features/entregas/Cosas.svelte';
  import { deQue, type Ficha } from '#lib/features/entregas/vista.ts';
  import { estadoDe, type Maletin } from '#lib/features/maletines/vista.ts';
  import MisCompetencias from '#lib/features/competencias/MisCompetencias.svelte';
  import Papeles from '#lib/features/habilitaciones/Papeles.svelte';
  import MisTurnos from '#lib/features/turnos/MisTurnos.svelte';
  import EmergenciaCuenta from '#lib/features/sesion/EmergenciaCuenta.svelte';
  import SeguridadCuenta from '#lib/features/sesion/SeguridadCuenta.svelte';
  import { nombrePermiso } from '#lib/features/organizaciones/vista.ts';
  import { aplicarTema } from '#lib/features/tema/tema.ts';
  import { IDIOMAS, type Idioma } from '#lib/i18n/idiomas.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaHora, fechaLocal } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { conFicha } from '#lib/features/usuarios/ficha-breve.svelte.ts';

  /**
   * Mi cuenta: preferencias de presentación (no tocan la seguridad), segundo factor, acceso de emergencia y delegaciones. Cualquiera puede delegar en otra
   * persona de esta organización, por un tiempo y con un motivo, lo que tiene aquí por su rol o por sus permisos
   * propios; nunca la administración. Vale mientras quien delega lo siga teniendo.
   */
  const sesion = leerSesion();
  type Permiso = Awaited<typeof delegables>[number];
  let tema = $state(sesion.yo?.preferencias.tema ?? 'sistema');
  let densidad = $state(sesion.yo?.preferencias.densidad ?? 'normal');
  let idioma = $state<Idioma>(sesion.idioma);
  const t = (texto: string) => sesion.t(texto);

  async function guardarPreferencias() {
    try {
      const cambiaIdioma = idioma !== sesion.idioma;
      await api('PUT', '/api/yo/preferencias', { body: { tema, densidad, idioma } });
      if (tema !== 'sistema') aplicarTema(tema);
      // Con otro idioma cambian también los nombres que da el servidor (las tablas maestras): se vuelve a cargar.
      if (cambiaIdioma) return window.location.reload();
      avisos.ok(t('Preferencias guardadas'));
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }

  /** Herramientas y EPI que tengo a mi nombre. Sin el almacén activado no hay. */
  let mias = $state.raw<Ficha | null>(null);
  const leerMias = () =>
    api('GET', '/api/entregas/mias')
      .then((f) => (mias = f))
      .catch(() => undefined);
  void leerMias();
  let porContar = $state.raw<Respuesta<'/api/entregas/recuentos/mios'>>([]);
  const leerPorContar = () =>
    api('GET', '/api/entregas/recuentos/mios')
      .then((l) => (porContar = l))
      .catch(() => undefined);
  void leerPorContar();
  /** Los maletines que llevo. Quien lleva el almacén los recibe todos: aquí solo los suyos. */
  let maletines = $state.raw<Maletin[]>([]);
  void api('GET', '/api/maletines')
    .then((l) => (maletines = l.filter((m) => m.persona_id === sesion.yo?.id)))
    .catch(() => undefined);

  let version = $state(0);
  const delegaciones = $derived.by(() => {
    void version;
    return api('GET', '/api/delegaciones');
  });
  const delegables = api('GET', '/api/delegaciones/delegables').catch(() => [] as never[]);
  const personas = api('GET', '/api/delegaciones/personas').catch(() => []);

  let beneficiario = $state<number | null>(null);
  let elegidos = $state<Permiso[]>([]);
  let motivo = $state('');
  let hasta = $state('');
  const form = new EstadoForm();

  function delegar(e: SubmitEvent) {
    e.preventDefault();
    if (beneficiario === null) return;
    const id = beneficiario;
    void form.run(async () => {
      await api('POST', '/api/delegaciones', {
        body: { beneficiario_id: id, permisos: elegidos, motivo: motivo.trim(), hasta },
      });
      avisos.ok('Delegación hecha');
      elegidos = [];
      motivo = hasta = '';
      beneficiario = null;
      version++;
    });
  }

  async function revocar(id: number) {
    try {
      await api('POST', '/api/delegaciones/{id}/revocar', { params: { id } });
      avisos.ok('Delegación revocada');
      version++;
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }
</script>

<h1>{t('Mi cuenta')}</h1>

<MisTurnos />
<MisCompetencias />
{#if sesion.yo}
  <section class="panel">
    <h2>Mis títulos, carnés y autorizaciones</h2>
    <Papeles persona={sesion.yo.id} />
  </section>
{/if}

{#if mias?.entregas.length || mias?.dotacion.length}
  <section class="panel">
    <h2>Mis herramientas y EPI</h2>
    {#if mias.dotacion.some((d) => d.falta)}
      <p>
        Te falta: {mias.dotacion
          .filter((d) => d.falta)
          .map((d) => d.nombre)
          .join(', ')}. Pídeselo a quien lleva el almacén.
      </p>
    {/if}
    <Cosas ficha={mias} mias alCambiar={leerMias} />
  </section>
{/if}

{#if porContar.length}
  <section class="panel">
    <h2>Cuenta lo que tienes</h2>
    <p>Hay un recuento abierto. Di si sigues teniendo esto:</p>
    <ul class="contar">
      {#each porContar as l (l.id)}
        <li><span>{deQue(l)}</span><Contar linea={l} alGuardar={leerPorContar} /></li>
      {/each}
    </ul>
  </section>
{/if}

{#if maletines.length}
  <section class="panel">
    <h2>Los maletines que llevo</h2>
    <ul>
      {#each maletines as m (m.id)}
        <li>
          <a href={resolve('/maletines/[id]', { id: String(m.id) })}>{m.nombre}</a>
          {#each estadoDe(m, fechaLocal()) as c (c.texto)}<div class="muted">{c.texto}</div>{/each}
        </li>
      {/each}
    </ul>
  </section>
{/if}

<section class="panel">
  <h2>{t('Preferencias')}</h2>
  <div class="formulario">
    <label class="campo">
      <span><Icono nombre="globe" tamano={16} />{t('Idioma')}</span>
      <select bind:value={idioma}>
        {#each Object.entries(IDIOMAS) as [codigo, nombre] (codigo)}<option value={codigo}>{nombre}</option>{/each}
      </select>
    </label>
    <label class="campo">
      <span><Icono nombre="eye" tamano={16} />{t('Tema')}</span>
      <select bind:value={tema}>
        <option value="sistema">{t('Como el dispositivo')}</option>
        <option value="claro">{t('Claro')}</option>
        <option value="oscuro">{t('Oscuro')}</option>
      </select>
    </label>
    <label class="campo">
      <span><Icono nombre="list" tamano={16} />{t('Densidad')}</span>
      <select bind:value={densidad}>
        <option value="normal">{t('Normal')}</option>
        <option value="compacta">{t('Compacta')}</option>
      </select>
    </label>
  </div>
  <p class="muted">{t('Los códigos no cambian con el idioma: solo cambia lo que se lee.')}</p>
  <div><button class="btn" type="button" onclick={guardarPreferencias}>{t('Guardar')}</button></div>
</section>

<section class="panel">
  <h2>Segundo factor</h2>
  <SeguridadCuenta {sesion} />
</section>

{#if sesion.yo?.emergencia?.designada}
  <section class="panel">
    <h2>Acceso de emergencia</h2>
    <EmergenciaCuenta {sesion} />
  </section>
{/if}

<section class="panel">
  <h2>Delegaciones</h2>
  <p class="muted">
    Cede a otra persona de esta organización, durante un tiempo (como mucho 90 días), algo que puedes hacer aquí. Queda
    en la auditoría y deja de valer si tú lo pierdes.
  </p>
  {#await delegables then puede}
    {#if puede.length}
      <form class="formulario" onsubmit={delegar}>
        <div class="rejilla">
          <label class="campo">
            <span><Icono nombre="user" tamano={16} />En quién</span>
            <select required bind:value={beneficiario}>
              <option value={null}>—</option>
              {#await personas then l}
                {#each l as x (x.id)}<option value={x.id}>{x.nombre}</option>{/each}
              {/await}
            </select>
          </label>
          <label class="campo">
            <span><Icono nombre="calendar" tamano={16} />Hasta</span><CampoFecha required bind:value={hasta} />
          </label>
          <label class="campo">
            <span><Icono nombre="message-square" tamano={16} />Motivo</span><input
              placeholder="Obligatorio"
              required
              maxlength="300"
              bind:value={motivo}
            />
          </label>
        </div>
        <fieldset>
          <legend>Qué delegas</legend>
          {#each puede as p (p)}
            <label class="opcion"><input type="checkbox" value={p} bind:group={elegidos} />{nombrePermiso(p)}</label>
          {/each}
        </fieldset>
        {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
        <div><button class="btn primario" disabled={form.ocupado || !elegidos.length}>Delegar</button></div>
      </form>
    {:else}
      <p class="muted">Aquí no tienes nada que se pueda delegar.</p>
    {/if}
  {/await}

  <Cargando promesa={delegaciones}>
    {#snippet children(lista)}
      {#if lista.length}
        <div class="tabla-ancha">
          <table>
            <thead><tr><th>De</th><th>A</th><th>Qué</th><th>Hasta</th><th>Motivo</th><th></th></tr></thead>
            <tbody>
              {#each lista as d (d.id)}
                <tr class:baja={!d.vigente}>
                  <td><span {...conFicha(d.otorgante_id, d.otorgante)}>{d.otorgante}</span></td>
                  <td><span {...conFicha(d.beneficiario_id, d.beneficiario)}>{d.beneficiario}</span></td>
                  <td>{d.permisos.map(nombrePermiso).join(', ')}</td>
                  <td>{fechaHora(d.hasta)}{d.revocada ? ' · revocada' : d.vigente ? '' : ' · no vigente'}</td>
                  <td class="muted">{d.motivo}</td>
                  <td>
                    {#if !d.revocada && (d.otorgante_id === sesion.yo?.id || sesion.puede('usuarios.gestionar'))}
                      <button class="btn sutil" type="button" onclick={() => revocar(d.id)}>Revocar</button>
                    {/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}
        <p class="muted">No hay delegaciones.</p>
      {/if}
    {/snippet}
  </Cargando>
</section>

<style>
  .contar {
    list-style: none;
    padding: 0;
  }
  .contar li {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 8px 16px;
    padding: 8px 0;
  }
  .panel {
    display: grid;
    gap: 12px;
    margin: 12px 0 24px;
  }
  fieldset {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 16px;
    border: 0;
    padding: 0;
  }
  .opcion {
    display: inline-flex;
    gap: 6px;
    align-items: center;
  }
  .baja {
    opacity: 0.85;
  }
</style>
