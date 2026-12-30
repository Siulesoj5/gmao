<script lang="ts">
  import type { Snippet } from 'svelte';
  import { resolve } from '$app/paths';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import CabeceraPestanas from '#lib/ui/CabeceraPestanas.svelte';
  import { PESTANAS_CALIDAD, type PestanaCalidad } from './vistas.ts';

  /**
   * Cabecera común de Gestión de calidad: sus pestañas (lo pendiente, no conformidades, controles, auditorías, aparatos de medida, causa raíz, proyectos, acciones y buzón), que son páginas distintas.
   * Cada persona ve las que su permiso le deja.
   */
  let { actual, herramientas }: { actual: PestanaCalidad; herramientas?: Snippet } = $props();
  const sesion = leerSesion();
  const veMejora = sesion.puede('ordenes.ver_todas');
  const veBuzon = sesion.puede('sugerencias.enviar') || sesion.puede('sugerencias.gestionar');
  const enlace = (p: PestanaCalidad) =>
    p === 'sugerencias'
      ? resolve('/sugerencias')
      : p === 'instrumentos'
        ? resolve('/instrumentos')
        : p === 'controles'
          ? resolve('/controles')
          : p === 'autoevaluacion'
            ? resolve('/autoevaluacion')
            : p === 'sistema'
              ? resolve('/sistema-calidad')
              : p === 'amfe'
                ? resolve('/amfe')
                : p === 'panel'
                  ? resolve('/calidad')
                  : p === 'proyectos'
                    ? resolve('/proyectos')
                    : p === 'auditorias'
                      ? resolve('/auditorias')
                      : p === 'no_conformidades'
                        ? resolve('/no-conformidades')
                        : p === 'acciones'
                          ? `${resolve('/mejora')}?pestana=acciones`
                          : resolve('/mejora');
  const pestanas = PESTANAS_CALIDAD.filter((p) => (p.valor === 'sugerencias' ? veBuzon : veMejora)).map((p) => ({
    ...p,
    href: enlace(p.valor),
  }));
</script>

<CabeceraPestanas titulo="Gestión de calidad" {pestanas} {actual} {herramientas} />
