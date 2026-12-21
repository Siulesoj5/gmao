<script lang="ts">
  import type { Snippet } from 'svelte';
  import { resolve } from '$app/paths';
  import CabeceraPestanas from '#lib/ui/CabeceraPestanas.svelte';

  /** Cabecera de Indicadores e informes: los indicadores, el análisis de averías y el informe mensual. */
  let { actual, herramientas }: { actual: 'indicadores' | 'analisis' | 'informe'; herramientas?: Snippet } = $props();
  const pestanas = [
    { valor: 'indicadores', nombre: 'Indicadores', icono: 'gauge', href: resolve('/indicadores') },
    {
      valor: 'analisis',
      nombre: 'Análisis de averías',
      icono: 'chart-bar-big',
      href: `${resolve('/indicadores')}?pestana=analisis`,
    },
    { valor: 'informe', nombre: 'Informe mensual', icono: 'file-text', href: resolve('/informe') },
  ] as const;
</script>

<CabeceraPestanas titulo="Indicadores e informes" {pestanas} {actual} {herramientas} />
