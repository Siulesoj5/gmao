<script lang="ts">
  import type { HTMLInputAttributes } from 'svelte/elements';
  import { api } from '#lib/api/client.ts';
  import CampoSugerido from '#lib/ui/CampoSugerido.svelte';
  import { juntarOpciones } from './marcas.ts';

  /**
   * La marca de una máquina o un repuesto: propone las que tienen ficha y las ya escritas. Si se escribe de otra forma
   * conocida («S.K.F.»), se queda el nombre de su ficha.
   */
  let {
    valor = $bindable(''),
    opciones = [],
    ...resto
  }: { valor?: string; opciones?: readonly string[] } & Omit<HTMLInputAttributes, 'value'> = $props();
  let fichas = $state.raw<{ nombre: string; nombres: string[]; activo: 0 | 1 }[]>([]);
  void api('GET', '/api/marcas')
    .then((d) => (fichas = d.marcas))
    .catch(() => undefined);
  const todo = $derived(juntarOpciones(opciones, fichas));
</script>

<CampoSugerido {...resto} opciones={todo.opciones} otros={todo.otros} bind:valor />
