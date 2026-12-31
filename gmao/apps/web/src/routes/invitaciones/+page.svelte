<script lang="ts">
  import Icono from '#lib/features/marco/Icono.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { api, mensajeDeError } from '#lib/api/client.ts';
  import { ROLES, type Rol } from '#lib/features/usuarios/personas.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { usarT } from '#lib/i18n/usar.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaHora } from '#lib/ui/formato.ts';
  import { copiar } from '#lib/ui/portapapeles.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { conFicha } from '#lib/features/usuarios/ficha-breve.svelte.ts';

  /**
   * Invitaciones a la organización en la que se trabaja. Sirven para dar de alta a alguien que pone él mismo su
   * contraseña y para añadir a esta organización a una persona que ya trabaja en otra (entonces entra con su cuenta
   * de siempre). El enlace se enseña una sola vez: el servidor solo guarda su resumen. Caduca y se puede anular.
   */
  const t = usarT();
  let version = $state(0);
  const invitaciones = $derived.by(() => {
    void version;
    return api('GET', '/api/invitaciones');
  });
  const tipologias = api('GET', '/api/maestros/{lista}', { params: { lista: 'tipologias' } })
    .then((m) => m.filas.filter((f) => f.activo && f.codigo !== 'tecnica'))
    .catch(() => []);
  const personas = api('GET', '/api/usuarios')
    .then((l) => l.filter((p) => p.estado_cuenta === 'activa' && !p.tecnica && p.relacion_estado === 'activa'))
    .catch(() => []);

  let email = $state('');
  let rol = $state<Rol>('operador');
  let tipologia = $state('interno');
  let hasta = $state('');
  let responsable_id = $state<number | null>(null);
  let dias = $state(7);
  let enlace = $state('');
  const form = new EstadoForm();

  const NOMBRE_ESTADO = { pendiente: 'Pendiente', aceptada: 'Aceptada', revocada: 'Anulada', caducada: 'Caducada' };
  const opcional = (n: string) => (tipologia === 'externo' ? t(n) : `${t(n)} (${t('opcional')})`);

  function invitar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const r = await api('POST', '/api/invitaciones', {
        body: { email: email.trim(), rol, tipologia, hasta: hasta || null, responsable_id, dias },
      });
      // El código va detrás de «#»: no sale en los registros del servidor ni en el «Referer».
      enlace = `${location.origin}/#invitacion=${r.codigo}`;
      email = hasta = '';
      responsable_id = null;
      version++;
    });
  }

  async function anular(id: number) {
    try {
      await api('POST', '/api/invitaciones/{id}/revocar', { params: { id } });
      avisos.ok(t('Invitación anulada'));
      version++;
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }
</script>

<h1>{t('Invitaciones')}</h1>
<p class="muted">
  {t(
    'Invita a una persona a esta organización. Si ya trabaja en otra, entrará con su cuenta de siempre y tendrá aquí su propio rol y su propia ficha; lo que tenga en las demás no cambia.',
  )}
</p>

<form class="formulario" onsubmit={invitar}>
  <div class="rejilla">
    <label class="campo">
      <span><Icono nombre="mail" tamano={16} />{t('Email')}</span><input
        placeholder={t('Obligatorio')}
        type="email"
        required
        bind:value={email}
      />
    </label>
    <label class="campo">
      <span><Icono nombre="shield" tamano={16} />{t('Rol aquí')}</span>
      <select bind:value={rol}>
        {#each Object.entries(ROLES) as [v, n] (v)}<option value={v}>{n}</option>{/each}
      </select>
    </label>
    <label class="campo">
      <span><Icono nombre="shapes" tamano={16} />{t('Tipología')}</span>
      <select bind:value={tipologia}>
        {#await tipologias then lista}
          {#each lista as x (x.codigo)}<option value={x.codigo}>{x.nombre}</option>{/each}
        {/await}
      </select>
    </label>
    <label class="campo">
      <span><Icono nombre="calendar" tamano={16} />{opcional('Fin de acceso')}</span>
      <CampoFecha required={tipologia === 'externo'} bind:value={hasta} />
    </label>
    <label class="campo">
      <span><Icono nombre="user" tamano={16} />{opcional('Responsable')}</span>
      <select bind:value={responsable_id} required={tipologia === 'externo'}>
        <option value={null}>—</option>
        {#await personas then l}
          {#each l as x (x.id)}<option value={x.id}>{x.nombre}</option>{/each}
        {/await}
      </select>
    </label>
    <label class="campo">
      <span><Icono nombre="timer" tamano={16} />{t('La invitación vale (días)')}</span>
      <input placeholder={t('Obligatorio')} type="number" min="1" max="30" required bind:value={dias} />
    </label>
  </div>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div><button class="btn primario" disabled={form.ocupado}>{t('Invitar')}</button></div>
  {#if enlace}
    <div class="enlace" role="status">
      <p>{t('Manda este enlace a la persona. No se volverá a enseñar.')}</p>
      <code>{enlace}</code>
      <button class="btn" type="button" onclick={() => copiar(enlace, t('Enlace copiado'))}>
        {t('Copiar el enlace')}
      </button>
    </div>
  {/if}
</form>

<Cargando promesa={invitaciones}>
  {#snippet children(lista)}
    {#if lista.length}
      <div class="tabla-ancha">
        <table>
          <thead>
            <tr>
              <th>{t('Email')}</th><th>{t('Rol')}</th><th>{t('Estado')}</th><th>{t('Caduca')}</th><th>
                {t('Invitó')}
              </th><th></th>
            </tr>
          </thead>
          <tbody>
            {#each lista as i (i.id)}
              <tr>
                <td>{i.email}</td>
                <td>{ROLES[i.rol]}{i.hasta ? ` · ${t('hasta')} ${i.hasta.slice(0, 10)}` : ''}</td>
                <td>{t(NOMBRE_ESTADO[i.estado])}{i.usada ? ` · ${fechaHora(i.usada)}` : ''}</td>
                <td class="muted">{fechaHora(i.caduca)}</td>
                <td class="muted"><span {...conFicha(i.creada_por_id, i.creada_por)}>{i.creada_por}</span></td>
                <td>
                  {#if i.estado === 'pendiente'}
                    <button class="btn sutil" type="button" onclick={() => anular(i.id)}>{t('Anular')}</button>
                  {/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else}
      <p class="muted">{t('Todavía no hay invitaciones.')}</p>
    {/if}
  {/snippet}
</Cargando>

<style>
  .enlace {
    margin-top: 14px;
    display: grid;
    gap: 8px;
  }
  .enlace code {
    overflow-wrap: anywhere;
  }
</style>
