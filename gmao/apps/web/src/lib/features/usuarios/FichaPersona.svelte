<script lang="ts">
  import { restricciones } from '#lib/features/restricciones/mias.svelte.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { untrack } from 'svelte';
  import { api, mensajeDeError, type Esquema } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import AccesosPersona from './AccesosPersona.svelte';
  import { ROLES } from './personas.ts';

  /**
   * Los datos de una persona que se pueden cambiar desde esta organización.
   * - Su ficha aquí (teléfono, puesto, email de contacto, funciones y notas) y, si no es su organización principal,
   *   hasta cuándo dura la relación. No cambia la ficha que tenga en otras organizaciones.
   * - Su cuenta (nombre, email, coste por hora, tipología, fin de acceso, responsable, estado, contraseña temporal y
   *   baja): solo desde su organización principal.
   */
  let { persona, alGuardar, alCerrar }: { persona: Esquema<'Persona'>; alGuardar: () => void; alCerrar: () => void } =
    $props();

  const p = untrack(() => persona);
  const principal = p.principal === 1;
  let nombre = $state(p.nombre);
  let email = $state(p.email);
  let telefono = $state(p.telefono);
  let puesto = $state(p.puesto);
  let email_contacto = $state(p.email_contacto);
  let funciones = $state(p.funciones);
  let coste_hora = $state<number | null>(p.coste_hora);
  let horas_semana = $state<number | null>(p.horas_semana);
  let notas = $state(p.notas);
  let tipologia = $state(p.tipologia);
  let vigente_hasta = $state(p.vigente_hasta?.slice(0, 10) ?? '');
  let responsable_id = $state<number | null>(p.responsable_id);
  let relacion_hasta = $state(p.relacion_hasta?.slice(0, 10) ?? '');
  let temporal = $state('');
  let motivo = $state('');
  let reasignar = $state<number | null>(null);
  const form = new EstadoForm();
  const formClave = new EstadoForm();
  const formCuenta = new EstadoForm();

  const tipologias = api('GET', '/api/maestros/{lista}', { params: { lista: 'tipologias' } })
    .then((m) => m.filas.filter((f) => f.activo || f.codigo === p.tipologia))
    .catch(() => []);
  const companeros = api('GET', '/api/usuarios')
    .then((l) =>
      l.filter((x) => x.id !== p.id && x.estado_cuenta === 'activa' && !x.tecnica && x.relacion_estado === 'activa'),
    )
    .catch(() => []);
  const relaciones = api('GET', '/api/usuarios/{id}/relaciones', { params: { id: p.id } }).catch(() => []);

  const cuerpo = () => ({
    telefono,
    puesto,
    email_contacto,
    funciones,
    notas,
    ...(principal
      ? {
          nombre: nombre.trim(),
          email: email.trim(),
          coste_hora,
          horas_semana: horas_semana ?? 40,
          ...(p.tecnica ? {} : { tipologia, vigente_hasta: vigente_hasta || null, responsable_id }),
        }
      : { relacion_hasta: relacion_hasta || null }),
  });
  /** Lo que había al abrir el formulario, para poder deshacer. */
  const antes = cuerpo();

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    const recargar = alGuardar;
    void form.run(async () => {
      await api('PATCH', '/api/usuarios/{id}', {
        params: { id: p.id },
        body: cuerpo(),
      });
      avisos.hecho(
        'Datos guardados',
        () => api('PATCH', '/api/usuarios/{id}', { params: { id: p.id }, body: antes }),
        recargar,
      );
      alGuardar();
    });
  }

  function ponerClave(e: SubmitEvent) {
    e.preventDefault();
    void formClave.run(async () => {
      await api('POST', '/api/usuarios/{id}/contrasena', { params: { id: p.id }, body: { password: temporal } });
      avisos.ok(`Contraseña temporal puesta: ${p.nombre} tendrá que cambiarla al entrar`);
      temporal = '';
    });
  }

  /** Cierra todas sus sesiones abiertas (por ejemplo, si ha perdido el móvil). Queda en la auditoría. */
  async function cerrarSesiones() {
    try {
      const r = await api('POST', '/api/usuarios/{id}/cerrar-sesiones', { params: { id: p.id } });
      avisos.ok(
        r.cerradas ? `Cerradas ${r.cerradas} sesiones de ${p.nombre}` : `${p.nombre} no tenía sesiones abiertas`,
      );
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }

  /** Ha perdido el móvil y los códigos: se le quita el segundo factor y lo configura otra vez al entrar. */
  function restablecerFactor() {
    void formCuenta.run(async () => {
      await api('POST', '/api/usuarios/{id}/segundo-factor/restablecer', { params: { id: p.id }, body: { motivo } });
      avisos.ok(`Segundo factor de ${p.nombre} restablecido: sus sesiones se han cerrado`);
      motivo = '';
    });
  }

  function estado(nuevo: 'activa' | 'suspendida' | 'bloqueada') {
    void formCuenta.run(async () => {
      await api('POST', '/api/usuarios/{id}/estado', { params: { id: p.id }, body: { estado: nuevo, motivo } });
      avisos.ok(nuevo === 'activa' ? 'Cuenta activada' : `Cuenta ${nuevo}: ya no puede entrar`);
      motivo = '';
      alGuardar();
    });
  }

  function darDeBaja() {
    void formCuenta.run(async () => {
      await api('POST', '/api/usuarios/{id}/baja', { params: { id: p.id }, body: { motivo, reasignar_a: reasignar } });
      avisos.ok(`${p.nombre} está de baja. Su historial se conserva.`);
      alGuardar();
    });
  }

  function terminarRelacion() {
    void formCuenta.run(async () => {
      await api('POST', '/api/usuarios/{id}/relacion/baja', { params: { id: p.id }, body: { motivo } });
      avisos.ok(`${p.nombre} ya no trabaja en esta organización. Sus otras organizaciones no cambian.`);
      alGuardar();
    });
  }
  void restricciones.cargar();
</script>

<div class="ficha">
  <form class="formulario" onsubmit={guardar}>
    {#if !principal}
      <p class="aviso">
        Su organización principal es otra: aquí solo se cambian su rol y su ficha en esta organización. Su nombre, su
        email y su cuenta los cambia quien administra su organización principal.
      </p>
    {/if}
    <div class="rejilla">
      <label class="campo">
        <span><Icono nombre="tag" tamano={16} />Nombre</span><input
          data-solo={p.tecnica ? undefined : 'nombre'}
          placeholder="Obligatorio"
          required
          maxlength="120"
          disabled={!principal}
          bind:value={nombre}
        />
      </label>
      <label class="campo">
        <span><Icono nombre="mail" tamano={16} />Email para entrar</span>
        <input
          placeholder="Obligatorio"
          type="email"
          required
          disabled={!principal || Boolean(p.tecnica)}
          bind:value={email}
        />
      </label>
      <label class="campo">
        <span><Icono nombre="phone" tamano={16} />Teléfono aquí</span><input
          placeholder="Añadir"
          type="tel"
          maxlength="40"
          bind:value={telefono}
        />
      </label>
      <label class="campo">
        <span><Icono nombre="briefcase" tamano={16} />Puesto aquí</span><input
          placeholder="Añadir"
          maxlength="120"
          bind:value={puesto}
        />
      </label>
      <label class="campo">
        <span><Icono nombre="mail" tamano={16} />Email de contacto aquí</span><input
          placeholder="Añadir"
          type="email"
          maxlength="200"
          bind:value={email_contacto}
        />
      </label>
      <label class="campo">
        <span><Icono nombre="euro" tamano={16} />Coste por hora (€)</span>
        <input
          type="number"
          max="1000"
          min="0"
          step="0.01"
          disabled={!principal || restricciones.fijo('personas', 'coste_hora')}
          placeholder={restricciones.oculto('personas', 'coste_hora') ? 'Restringido' : 'Añadir'}
          bind:value={coste_hora}
        />
      </label>
      <label class="campo">
        <span><Icono nombre="timer" tamano={16} />Horas a la semana</span>
        <input
          placeholder="Añadir"
          type="number"
          min="0"
          max="80"
          step="0.5"
          disabled={!principal}
          bind:value={horas_semana}
        /><small class="muted">Las que dedica a mantenimiento.</small>
      </label>
      {#if principal && !p.tecnica}
        <label class="campo">
          <span><Icono nombre="shapes" tamano={16} />Tipología</span>
          <select bind:value={tipologia}>
            {#await tipologias then lista}
              {#each lista.filter((x) => x.codigo !== 'tecnica') as x (x.codigo)}
                <option value={x.codigo}>{x.nombre}</option>
              {/each}
            {/await}
          </select>
        </label>
        <label class="campo">
          <span>
            <Icono nombre="calendar" tamano={16} />Fin de acceso{tipologia === 'externo' ? '' : ' (opcional)'}
          </span>
          <CampoFecha required={tipologia === 'externo'} bind:value={vigente_hasta} />
        </label>
        <label class="campo">
          <span><Icono nombre="user" tamano={16} />Responsable de la cuenta</span>
          <select bind:value={responsable_id} required={tipologia === 'externo'}>
            <option value={null}>—</option>
            {#await companeros then l}
              {#each l as x (x.id)}<option value={x.id}>{x.nombre}</option>{/each}
            {/await}
          </select>
        </label>
      {:else if !principal}
        <label class="campo">
          <span><Icono nombre="calendar" tamano={16} />Fin de la relación</span>
          <CampoFecha bind:value={relacion_hasta} /><small class="muted">
            Cuándo deja de trabajar en esta organización, si se sabe.
          </small>
        </label>
      {/if}
    </div>
    <label class="campo">
      <span><Icono nombre="briefcase" tamano={16} />Funciones aquí</span><textarea
        placeholder="Añadir"
        maxlength="1000"
        bind:value={funciones}></textarea>
    </label>
    <label class="campo">
      <span><Icono nombre="file-text" tamano={16} />Notas</span><textarea placeholder="Añadir" bind:value={notas}
      ></textarea>
    </label>
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <div class="fila">
      <button class="btn primario" disabled={form.ocupado}>Guardar</button>
      <button class="btn sutil" type="button" onclick={alCerrar}>Cerrar</button>
    </div>
  </form>

  {#if principal && !p.tecnica}
    <form class="formulario" onsubmit={ponerClave}>
      <label class="campo">
        <span><Icono nombre="lock" tamano={16} />Contraseña temporal</span>
        <input
          placeholder="Obligatorio"
          required
          minlength="10"
          autocomplete="new-password"
          bind:value={temporal}
        /><small class="muted">Por si la ha olvidado.</small>
      </label>
      <div class="fila">
        <button class="btn" disabled={formClave.ocupado}>Poner la contraseña</button>
        <button class="btn" type="button" onclick={cerrarSesiones}>Cerrar todas sus sesiones</button>
      </div>
    </form>
    {#if formClave.error}<p class="error" role="alert">{formClave.error}</p>{/if}
  {/if}

  {#await relaciones then lista}
    {#if lista.length > 1}
      <section>
        <h3>Organizaciones en las que trabaja (de las que administras)</h3>
        <ul class="relaciones">
          {#each lista as r (r.organizacion_id)}
            <li class:baja={r.estado === 'baja'}>
              <strong>{r.organizacion}</strong> · {ROLES[r.rol]}
              {#if r.principal}<span class="chapa">principal</span>{/if}
              {#if r.estado === 'baja'}<span class="muted">· terminó {fechaHora(r.baja)}</span>
              {:else if r.hasta}<span class="muted">· hasta {fechaHora(r.hasta)}</span>{/if}
            </li>
          {/each}
        </ul>
      </section>
    {/if}
  {/await}

  {#if p.estado_cuenta !== 'baja'}
    <section class="cuenta">
      <h3>{principal ? 'Cuenta' : 'Relación con esta organización'}</h3>
      <p class="muted">
        {#if principal}
          Estado: <strong>{p.estado_cuenta}</strong>. Suspender o bloquear cierra sus sesiones al momento. La baja
          revoca todo lo suyo (sesiones, relaciones, permisos, delegaciones) y conserva su nombre en el historial.
        {:else}
          Terminar la relación le quita su rol, sus permisos y sus delegaciones aquí. Su cuenta y sus otras
          organizaciones no cambian.
        {/if}
      </p>
      <div class="formulario">
        <label class="campo">
          <span><Icono nombre="message-square" tamano={16} />Motivo</span><input
            placeholder="Añadir"
            maxlength="300"
            bind:value={motivo}
          />
        </label>
        {#if principal}
          <label class="campo">
            <span><Icono nombre="arrow-left-right" tamano={16} />Su trabajo pasa a</span>
            <select bind:value={reasignar}>
              <option value={null}>—</option>
              {#await companeros then l}
                {#each l as x (x.id)}<option value={x.id}>{x.nombre}</option>{/each}
              {/await}
            </select><small class="muted">Sus órdenes abiertas y lo que tiene a su cargo, al darla de baja.</small>
          </label>
        {/if}
      </div>
      {#if formCuenta.error}<p class="error" role="alert">{formCuenta.error}</p>{/if}
      <div class="fila">
        {#if principal}
          {#if p.estado_cuenta === 'activa'}
            <button class="btn" type="button" disabled={formCuenta.ocupado} onclick={() => estado('suspendida')}>
              Suspender
            </button>
            <button class="btn" type="button" disabled={formCuenta.ocupado} onclick={() => estado('bloqueada')}>
              Bloquear
            </button>
          {:else}
            <button class="btn" type="button" disabled={formCuenta.ocupado} onclick={() => estado('activa')}>
              Reactivar
            </button>
          {/if}
          {#if !p.tecnica}
            <button
              class="btn"
              type="button"
              title="Si ha perdido el móvil y los códigos de recuperación. Pide motivo."
              disabled={formCuenta.ocupado || !motivo}
              onclick={restablecerFactor}
            >
              Restablecer el segundo factor
            </button>
          {/if}
          <button class="btn peligro" type="button" disabled={formCuenta.ocupado || !motivo} onclick={darDeBaja}>
            Dar de baja
          </button>
        {:else}
          <button class="btn peligro" type="button" disabled={formCuenta.ocupado || !motivo} onclick={terminarRelacion}>
            Terminar la relación aquí
          </button>
        {/if}
      </div>
    </section>
  {/if}

  <AccesosPersona id={p.id} />
</div>

<style>
  .ficha {
    display: grid;
    gap: 16px;
    padding: 0 0 16px;
  }
  .cuenta {
    display: grid;
    gap: 10px;
  }
  .relaciones {
    margin: 0;
    padding-left: 18px;
  }
  .relaciones .baja {
    opacity: 0.85;
  }
  .aviso {
    margin: 0;
    color: var(--muted);
  }
</style>
