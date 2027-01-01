<script lang="ts">
  import type { Snippet } from 'svelte';
  import { resolve } from '$app/paths';
  import CabeceraPestanas from '#lib/ui/CabeceraPestanas.svelte';

  /** Cabecera de Indicadores e informes: los indicadores, el análisis de averías y el informe mensual. */
  let {
    actual,
    herramientas,
  }: {
    actual:
      'indicadores' | 'iguales' | 'catalogo' | 'propios' | 'analisis' | 'cierres' | 'datos' | 'informe' | 'informes';
    herramientas?: Snippet;
  } = $props();
  const pestanas = [
    { valor: 'indicadores', nombre: 'Indicadores', icono: 'gauge', href: resolve('/indicadores') },
    {
      valor: 'analisis',
      nombre: 'Análisis de averías',
      icono: 'chart-bar-big',
      href: `${resolve('/indicadores')}?pestana=analisis`,
    },
    {
      valor: 'iguales',
      nombre: 'Máquinas iguales',
      icono: 'arrow-left-right',
      href: resolve('/indicadores/iguales'),
    },
    { valor: 'catalogo', nombre: 'Todos', icono: 'list-checks', href: resolve('/indicadores/catalogo') },
    { valor: 'propios', nombre: 'Propios', icono: 'pencil', href: resolve('/indicadores/propios') },
    { valor: 'cierres', nombre: 'Meses cerrados', icono: 'calendar-check', href: resolve('/indicadores/cierres') },
    { valor: 'datos', nombre: 'Datos por revisar', icono: 'list-checks', href: resolve('/indicadores/datos') },
    { valor: 'informe', nombre: 'Informe mensual', icono: 'file-text', href: resolve('/informe') },
    { valor: 'informes', nombre: 'Informes a medida', icono: 'file-text', href: resolve('/informes') },
  ] as const;
</script>

<CabeceraPestanas titulo="Indicadores e informes" {pestanas} {actual} {herramientas} />
