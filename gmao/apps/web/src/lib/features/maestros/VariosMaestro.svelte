<script lang="ts">
  import Icono from '#lib/features/marco/Icono.svelte';
  import SelectorMaestro from './SelectorMaestro.svelte';
  import { leerLista, type ListaMaestra } from './listas.ts';

  /** Elegir varias filas de una tabla maestra (riesgos, EPI, habilitaciones): las puestas, con su aspa, y añadir más. */
  let {
    lista,
    valores = $bindable([]),
    guarda = 'codigo',
    anadir,
    alCambiar,
  }: {
    lista: ListaMaestra;
    valores?: string[];
    guarda?: 'codigo' | 'nombre';
    /** El texto del desplegable: «Añadir un riesgo…». */
    anadir: string;
    alCambiar?: (valores: string[]) => void;
  } = $props();
  let nuevo = $state('');
  let nombres = $state.raw(new Map<string, string>());
  $effect(() => {
    void valores;
    void leerLista(lista)
      .then((t) => (nombres = new Map(t.filas.map((f) => [f[guarda], f.nombre]))))
      .catch(() => undefined);
  });
  function poner(v: string[]) {
    valores = v;
    alCambiar?.(v);
  }
</script>

<div class="varios">
  {#each valores as v (v)}
    <span class="chapa sin-punto">
      {nombres.get(v) ?? v}
      <button
        type="button"
        aria-label="Quitar {nombres.get(v) ?? v}"
        onclick={() => poner(valores.filter((x) => x !== v))}
      >
        <Icono nombre="x" tamano={13} />
      </button>
    </span>
  {/each}
  <SelectorMaestro
    {lista}
    {guarda}
    etiqueta={anadir}
    vacio={anadir}
    quitar={valores}
    bind:valor={nuevo}
    alElegir={(v) => {
      nuevo = '';
      if (v && !valores.includes(v)) poner([...valores, v]);
    }}
  />
</div>

<style>
  .varios {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .varios :global(select) {
    max-width: 100%;
  }
  button {
    display: inline-flex;
    padding: 2px;
    border: 0;
    background: transparent;
    color: inherit;
    cursor: pointer;
  }
</style>
