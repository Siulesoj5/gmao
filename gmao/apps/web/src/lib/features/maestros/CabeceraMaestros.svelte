<script lang="ts">
  import type { Snippet } from 'svelte';
  import { resolve } from '$app/paths';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import CabeceraPestanas from '#lib/ui/CabeceraPestanas.svelte';

  /** Cabecera de Maestros: las tablas maestras y la carga desde Excel, cada una con su permiso. */
  let { actual, herramientas }: { actual: 'tablas' | 'codigos' | 'repaso' | 'importar'; herramientas?: Snippet } =
    $props();
  const sesion = leerSesion();
  const pestanas = [
    ...(sesion.puede('maestros.gestionar') || sesion.puede('catalogos.gestionar')
      ? ([
          { valor: 'tablas', nombre: 'Tablas maestras', icono: 'layout-grid', href: resolve('/maestros') },
          { valor: 'repaso', nombre: 'Por repasar', icono: 'list-checks', href: resolve('/maestros/repaso') },
        ] as const)
      : []),
    ...(sesion.puede('maestros.gestionar')
      ? [{ valor: 'codigos', nombre: 'Códigos', icono: 'hash', href: resolve('/maestros/codigos') } as const]
      : []),
    ...((['activos.editar', 'almacen.gestionar', 'preventivo.gestionar', 'usuarios.gestionar'] as const).some((p) =>
      sesion.puede(p),
    )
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
