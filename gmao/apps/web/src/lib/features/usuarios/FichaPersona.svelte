<script lang="ts">
  import { untrack } from 'svelte';
  import { api, mensajeDeError, type Esquema } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import AccesosPersona from './AccesosPersona.svelte';

  /**
   * Los datos de una persona que el administrador puede cambiar: nombre, email, teléfono, puesto, coste por hora
   * (con el que se valora la mano de obra de las órdenes) y notas. También ponerle una contraseña temporal, que
   * tendrá que cambiar al entrar.
   */
  let { persona, alGuardar, alCerrar }: { persona: Esquema<'Persona'>; alGuardar: () => void; alCerrar: () => void } =
    $props();

  const p = untrack(() => persona);
  let nombre = $state(p.nombre);
  let email = $state(p.email);
  let telefono = $state(p.telefono);
  let puesto = $state(p.puesto);
  let coste_hora = $state<number | null>(p.coste_hora);
  let horas_semana = $state<number | null>(p.horas_semana);
  let notas = $state(p.notas);
  let temporal = $state('');
  const form = new EstadoForm();
  const formClave = new EstadoForm();

  const cuerpo = () => ({
    nombre: nombre.trim(),
    email: email.trim(),
    telefono,
    puesto,
    coste_hora,
    horas_semana: horas_semana ?? 40,
    notas,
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
</script>

<div class="ficha">
  <form class="formulario" onsubmit={guardar}>
    <div class="rejilla">
      <label class="campo"><span>Nombre</span><input required maxlength="120" bind:value={nombre} /></label>
      <label class="campo"><span>Email</span><input type="email" required bind:value={email} /></label>
      <label class="campo"><span>Teléfono</span><input type="tel" maxlength="40" bind:value={telefono} /></label>
      <label class="campo"><span>Puesto</span><input maxlength="80" bind:value={puesto} /></label>
      <label class="campo">
        <span>Coste por hora (€)</span>
        <input type="number" min="0" step="0.01" bind:value={coste_hora} />
      </label>
      <label class="campo">
        <span>Horas a la semana para mantenimiento</span>
        <input type="number" min="0" max="80" step="0.5" bind:value={horas_semana} />
      </label>
    </div>
    <label class="campo"><span>Notas</span><textarea bind:value={notas}></textarea></label>
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <div class="fila">
      <button class="btn primario" disabled={form.ocupado}>Guardar</button>
      <button class="btn sutil" type="button" onclick={alCerrar}>Cerrar</button>
    </div>
  </form>
  <form class="fila clave" onsubmit={ponerClave}>
    <label class="campo">
      <span>Contraseña temporal (si la ha olvidado)</span>
      <input required minlength="10" autocomplete="new-password" bind:value={temporal} />
    </label>
    <button class="btn" disabled={formClave.ocupado}>Poner</button>
    <button class="btn" type="button" onclick={cerrarSesiones}>Cerrar todas sus sesiones</button>
  </form>
  {#if formClave.error}<p class="error" role="alert">{formClave.error}</p>{/if}
  <AccesosPersona id={p.id} />
</div>

<style>
  .ficha {
    display: grid;
    gap: 16px;
    padding: 8px 0 16px;
  }
  .clave {
    align-items: end;
  }
</style>
