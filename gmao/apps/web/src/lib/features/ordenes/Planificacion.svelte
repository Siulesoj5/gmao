<script lang="ts">
  import { noEsta } from '#lib/features/usuarios/personas.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { untrack } from 'svelte';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { pideMotivo } from '#lib/features/plan/cambio.ts';
  import MotivoCambio from '#lib/features/plan/MotivoCambio.svelte';
  import { PERMISOS_TRABAJO } from './etiquetas.ts';
  import { conFicha } from '#lib/features/usuarios/ficha-breve.svelte.ts';

  type Detalle = Respuesta<'/api/ordenes/{id}'>;
  type Persona = Respuesta<'/api/asignables'>[number];

  /** Lo que decide quien planifica: el día, las horas, el permiso de trabajo y quién ayuda. */
  let { orden, personas, alCambiar }: { orden: Detalle; personas: Persona[]; alCambiar: () => void } = $props();
  const inicial = untrack(() => orden);
  let fecha_programada = $state(inicial.fecha_programada ?? '');
  let horas_estimadas = $state<number | null>(inicial.horas_estimadas);
  let permiso = $state(inicial.permiso);
  let ayudantes = $state<number[]>(inicial.ayudantes.map((a) => a.id));
  const form = new EstadoForm();
  let cambio = $state<MotivoCambio>();
  const cuerpo = () => ({ fecha_programada: fecha_programada || null, horas_estimadas, permiso });
  /** Lo último guardado, para poder deshacer. */
  let antes = { plan: cuerpo(), ayudantes: inicial.ayudantes.map((a) => a.id) };

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    const params = { id: orden.id };
    const recargar = alCambiar;
    let dicho = { motivo: '', nota: '' };
    const poner = async (v: typeof antes) => {
      await api('PUT', '/api/ordenes/{id}/planificacion', { params, body: { ...v.plan, ...dicho } });
      await api('PUT', '/api/ordenes/{id}/ayudantes', { params, body: { usuarios: v.ayudantes } });
      antes = v;
    };
    void form.run(async () => {
      const previo = antes;
      const { acordadas } = await api('GET', '/api/ordenes/{id}/fechas', { params });
      const [de, a] = [previo.plan.fecha_programada, cuerpo().fecha_programada];
      const r = await cambio?.preguntar({ avisos: [], obligatorio: de !== a && pideMotivo(acordadas, de, a) });
      if (!r) return;
      dicho = r;
      await poner({ plan: cuerpo(), ayudantes: [...ayudantes] });
      avisos.hecho(
        'Planificación guardada',
        async () => {
          await poner(previo);
          fecha_programada = previo.plan.fecha_programada ?? '';
          horas_estimadas = previo.plan.horas_estimadas;
          permiso = previo.plan.permiso;
          ayudantes = [...previo.ayudantes];
        },
        recargar,
      );
      recargar();
    });
  }
  const carga = (p: Persona) =>
    `${p.ordenes_abiertas} ${p.ordenes_abiertas === 1 ? 'orden' : 'órdenes'}${p.horas_pendientes ? `, ${numero(p.horas_pendientes)} h` : ''}`;
</script>

<MotivoCambio bind:this={cambio} />
<details class="planificacion">
  <summary>Planificación{orden.fecha_programada ? '' : ' (sin programar)'}</summary>
  <form class="formulario" onsubmit={guardar}>
    <div class="rejilla">
      <label class="campo">
        <span><Icono nombre="calendar" tamano={16} />Día programado</span><CampoFecha bind:value={fecha_programada} />
      </label>
      <label class="campo">
        <span><Icono nombre="timer" tamano={16} />Horas estimadas</span><input
          placeholder="Añadir"
          type="number"
          max="1000"
          min="0"
          step="0.25"
          bind:value={horas_estimadas}
        />
      </label>
      <label class="campo">
        <span><Icono nombre="shield" tamano={16} />Permiso de trabajo</span>
        <select bind:value={permiso}>
          {#each Object.entries(PERMISOS_TRABAJO) as [v, n] (v)}<option value={v}>{n}</option>{/each}
        </select>
      </label>
    </div>
    <fieldset>
      <legend>
        Ayudan además de <span {...conFicha(orden.asignado_id, orden.asignado)}>
          {orden.asignado ?? 'la persona asignada'}
        </span>
      </legend>
      <div class="ayudantes">
        {#each personas.filter((p) => p.id !== orden.asignado_id) as p (p.id)}
          <label>
            <input type="checkbox" value={p.id} bind:group={ayudantes} />
            {p.nombre} <span class="muted">· {carga(p)}{noEsta(p.no_esta)}</span>
          </label>
        {/each}
      </div>
    </fieldset>
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <div><button class="btn" disabled={form.ocupado}>Guardar planificación</button></div>
  </form>
</details>

<style>
  .planificacion {
    margin: 16px 0;
  }
  summary {
    cursor: pointer;
    font-weight: 600;
  }
  fieldset {
    border: 0;
    padding: 0;
    margin: 8px 0;
  }
  .ayudantes {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
    gap: 4px 16px;
  }
</style>
