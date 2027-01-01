<script lang="ts">
  import { untrack } from 'svelte';
  import { api } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { APTITUD, type Instrumento, sirve } from './vista.ts';

  /** Con qué se mide. Solo se pueden elegir los que valen hoy; si no hay ninguno de esa magnitud, no sale. */
  let {
    magnitud = '',
    unidad = '',
    valor = $bindable(0),
    etiqueta = 'Con qué se mide',
  }: {
    magnitud?: string;
    /** Cuando no se sabe qué se mide, solo en qué unidad. */
    unidad?: string;
    valor?: number;
    etiqueta?: string;
  } = $props();
  let lista = $state.raw<Instrumento[]>([]);
  if (leerSesion().tieneModulo('mejora'))
    void api('GET', '/api/instrumentos', { query: untrack(() => (magnitud ? { magnitud } : { unidad })) }).then(
      (l) => {
        lista = l.filter((x) => x.aptitud !== 'retirado');
        if (valor && !lista.some((x) => x.id === valor && sirve(x))) valor = 0;
      },
      () => (valor = 0),
    );
  const elegido = $derived(lista.find((x) => x.id === valor));
</script>

{#if lista.length}
  <select aria-label={etiqueta} bind:value={valor}>
    <option value={0}>Con qué se mide…</option>
    {#each lista as x (x.id)}
      <option value={x.id} disabled={!sirve(x)}>
        {x.codigo} · {x.nombre}{sirve(x) ? '' : ` (${APTITUD[x.aptitud].nombre.toLowerCase()})`}
      </option>
    {/each}
  </select>
  {#if elegido?.restriccion}<span class="muted">Ojo: {elegido.restriccion}</span>{/if}
{/if}
