<script lang="ts">
  import type { Snippet } from 'svelte';
  import { resolve } from '$app/paths';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import CabeceraPestanas from '#lib/ui/CabeceraPestanas.svelte';

  /**
   * Cabecera común de Administración: las organizaciones, la configuración general y la auditoría. Cada persona ve las
   * que su permiso le deja.
   */
  type Pestana = 'organizaciones' | 'configuracion' | 'auditoria';
  let { actual, herramientas }: { actual: Pestana; herramientas?: Snippet } = $props();
  const sesion = leerSesion();
  const pestanas = [
    ...(sesion.puede('organizaciones.gestionar')
      ? [
          {
            valor: 'organizaciones',
            nombre: 'Organizaciones',
            icono: 'network',
            href: resolve('/administracion'),
          } as const,
        ]
      : []),
    ...(sesion.puede('ajustes.gestionar')
      ? [
          {
            valor: 'configuracion',
            nombre: 'Configuración general',
            icono: 'sliders-horizontal',
            href: resolve('/configuracion'),
          } as const,
        ]
      : []),
    ...(sesion.puede('organizaciones.gestionar') || sesion.puede('auditoria.ver')
      ? [
          {
            valor: 'auditoria',
            nombre: 'Auditoría',
            icono: 'history',
            href: `${resolve('/administracion')}?pestana=auditoria`,
          } as const,
        ]
      : []),
  ];
</script>

<CabeceraPestanas titulo="Administración" {pestanas} {actual} {herramientas} />
