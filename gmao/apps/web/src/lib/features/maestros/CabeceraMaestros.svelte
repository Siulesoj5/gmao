<script lang="ts">
  import type { Snippet } from 'svelte';
  import { resolve } from '$app/paths';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import CabeceraPestanas from '#lib/ui/CabeceraPestanas.svelte';

  /** Cabecera de Maestros: las tablas maestras y la carga desde Excel, cada una con su permiso. */
  let { actual, herramientas }: { actual: 'tablas' | 'codigos' | 'importar'; herramientas?: Snippet } = $props();
  const sesion = leerSesion();
  const pestanas = [
    ...(sesion.puede('maestros.gestionar') || sesion.puede('catalogos.gestionar')
      ? [{ valor: 'tablas', nombre: 'Tablas maestras', icono: 'layout-grid', href: resolve('/maestros') } as const]
      : []),
    ...(sesion.puede('maestros.gestionar')
      ? [{ valor: 'codigos', nombre: 'Códigos', icono: 'hash', href: resolve('/maestros/codigos') } as const]
      : []),
    ...(sesion.puede('activos.editar') || sesion.puede('almacen.gestionar')
      ? [
          {
            valor: 'importar',
            nombre: 'Cargar desde Excel',
            icono: 'file-spreadsheet',
            href: resolve('/importar'),
          } as const,
        ]
      : []),
  ];
</script>

<CabeceraPestanas titulo="Maestros" {pestanas} {actual} {herramientas} />
