<script lang="ts">
  import { resolve } from '$app/paths';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { api } from '#lib/api/client.ts';
  import TareasAutomaticas from '#lib/features/organizaciones/TareasAutomaticas.svelte';
  import CopiasSeguridad from '#lib/features/organizaciones/CopiasSeguridad.svelte';
  import PlanContinuidad from '#lib/features/organizaciones/PlanContinuidad.svelte';
  import CabeceraAdministracion from '#lib/features/organizaciones/CabeceraAdministracion.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { usarT } from '#lib/i18n/usar.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Ajustes del programa (solo administradores). */
  const t = usarT();
  const ajustes = api('GET', '/api/ajustes');
  let nombre_taller = $state('');
  let codigo_fuente = $state('');
  let validar_maestros = $state(false);
  const form = new EstadoForm();
  type Valores = { nombre_taller: string; codigo_fuente: string; validar_maestros: boolean };
  const rellenar = (a: Valores) => {
    nombre_taller = a.nombre_taller;
    codigo_fuente = a.codigo_fuente;
    validar_maestros = a.validar_maestros;
  };
  /** Lo último guardado, para poder deshacer. */
  let antes: Valores | null = null;
  void ajustes.then((a) => {
    rellenar(a);
    antes = { nombre_taller: a.nombre_taller, codigo_fuente: a.codigo_fuente, validar_maestros: a.validar_maestros };
  });

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const body = { nombre_taller: nombre_taller.trim(), codigo_fuente: codigo_fuente.trim(), validar_maestros };
      const previo = antes;
      await api('PUT', '/api/ajustes', { body });
      antes = body;
      if (previo)
        avisos.hecho(
          t('Guardado'),
          () => api('PUT', '/api/ajustes', { body: previo }),
          () => {
            rellenar(previo);
            antes = previo;
          },
        );
    });
  }
</script>

<CabeceraAdministracion actual="configuracion" />
<p class="muted">
  {t('Lo que vale para toda la instalación. Los módulos y ajustes de cada organización están en su ficha.')}
</p>
<Cargando promesa={ajustes}>
  <form class="formulario" onsubmit={guardar}>
    <label class="campo">
      <span><Icono nombre="building-2" tamano={16} />{t('Nombre del taller')}</span><input
        placeholder={t('Añadir')}
        maxlength="120"
        bind:value={nombre_taller}
      />
    </label>
    <label class="campo">
      <span><Icono nombre="link" tamano={16} />{t('Enlace al código fuente')}</span>
      <input type="url" placeholder="https://…" bind:value={codigo_fuente} /><small class="muted">
        {t('Licencia AGPL: quien usa el programa tiene derecho a verlo.')}
      </small>
    </label>
    <label class="casilla">
      <input type="checkbox" bind:checked={validar_maestros} />
      <span>
        {t('Los códigos nuevos de las tablas maestras comunes los valida otra persona')}
        <small class="muted">({t('hasta entonces quedan pendientes y no se ofrecen')})</small>
      </span>
    </label>
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <div><button class="btn primario" disabled={form.ocupado}>{t('Guardar')}</button></div>
  </form>
</Cargando>
<p class="muted">
  {t('Qué versión está instalada, si a la base de datos le falta alguna migración y lo que trae cada publicación:')}
  <a href={resolve('/version')}>{t('Versión y novedades')}</a>.
</p>
<TareasAutomaticas />
<CopiasSeguridad />
<PlanContinuidad />

<style>
  .casilla {
    display: flex;
    align-items: flex-start;
    gap: 8px;
  }
  .casilla input {
    margin-top: 3px;
  }
</style>
