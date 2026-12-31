<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import Actualizaciones from '#lib/features/version/Actualizaciones.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';

  /**
   * Versión instalada y novedades: qué versión es, con qué versión de la API y de los conectores trabaja, si a la base
   * de datos le falta alguna migración (solo quien gestiona los ajustes) y lo que trae cada publicación.
   */
  const estado = api('GET', '/api/version');
  const sesion = leerSesion();
  const administra = $derived(
    sesion.puede('usuarios.gestionar') || sesion.yo?.rol === 'plataforma' || sesion.yo?.rol === 'soporte',
  );
  const TIPOS = {
    correctiva: 'Corrige errores',
    seguridad: 'Seguridad',
    evolutiva: 'Novedades',
    adaptativa: 'Adaptación',
    perfectiva: 'Mejoras',
    emergencia: 'Urgente',
  } as const;
  const ESQUEMA = {
    al_dia: 'Al día',
    faltan: 'Faltan migraciones por aplicar',
    desconocidas: 'La base de datos es más nueva que el programa',
    sin_registro: 'No se sabe: la base no tiene el registro de migraciones',
  } as const;
</script>

<h1>Versión y novedades</h1>
<Cargando promesa={estado}>
  {#snippet children(v)}
    <dl class="ficha">
      <dt>Versión</dt>
      <dd>{v.plataforma}</dd>
      <dt>API</dt>
      <dd>Versión {v.api.actual} (se puede llamar con /api/v{v.api.actual}/)</dd>
      <dt>Conectores</dt>
      <dd>{v.conectores.map((k) => `${k.nombre} (versión ${k.version})`).join(' · ')}</dd>
      {#if v.esquema}
        <dt>Base de datos</dt>
        <dd>
          <span class="chapa {v.esquema.estado === 'al_dia' ? 'bien' : 'alerta'}">{ESQUEMA[v.esquema.estado]}</span>
          {#if v.esquema.faltan.length}<div class="muted">Faltan: {v.esquema.faltan.join(', ')}</div>{/if}
          {#if v.esquema.desconocidas.length}<div class="muted">
              No las conoce: {v.esquema.desconocidas.join(', ')}
            </div>{/if}
        </dd>
      {/if}
    </dl>

    {#if v.obsolescencias.length}
      <h2 class="doc-seccion">En retirada</h2>
      <ul>
        {#each v.obsolescencias as o (o.que)}
          <li>{o.que}: funciona hasta el {o.retirada}. En su lugar, {o.sustituto}.</li>
        {/each}
      </ul>
    {/if}

    <h2 class="doc-seccion">Novedades</h2>
    {#each v.publicaciones as p (p.version)}
      <article>
        <h3>{p.version} <span class="muted">· {p.fecha}</span> <span class="chapa gris">{TIPOS[p.tipo]}</span></h3>
        <p>{p.resumen}</p>
        <ul>
          {#each p.cambios as cambio (cambio)}<li>{cambio}</li>{/each}
        </ul>
      </article>
    {/each}
  {/snippet}
</Cargando>

{#if administra}<Actualizaciones />{/if}
