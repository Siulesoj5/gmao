<script lang="ts">
  import { api, type Esquema } from '#lib/api/client.ts';
  import { creadorPara } from '#lib/features/maestros/alta-rapida.svelte.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { conAlta } from '#lib/ui/desplegable.ts';

  /** Desplegable de repuestos, por código o descripción. El que no está en el catálogo se añade sin salir. */
  let {
    valor = $bindable(0),
    lista = $bindable(),
    quitar = [],
    vacio = 'Elige…',
    texto = (r) => `${r.codigo} · ${r.descripcion}`,
  }: {
    valor?: number;
    /** La lista es de quien lo usa, porque varias líneas la comparten. */
    lista: Esquema<'Repuesto'>[];
    /** Los que ya están en otras líneas. */
    quitar?: readonly number[];
    vacio?: string;
    texto?: (r: Esquema<'Repuesto'>) => string;
  } = $props();
  const sesion = leerSesion();
  const visibles = $derived(lista.filter((r) => r.id === valor || (r.activo && !quitar.includes(r.id))));
  const cargar = async () => {
    lista = await api('GET', '/api/almacen/repuestos').catch(() => lista);
  };
  const alta = conAlta(() =>
    creadorPara(
      sesion,
      { tipo: 'repuesto' },
      async (x) => {
        await cargar();
        valor = x.id;
      },
      cargar,
    ),
  );
</script>

<select aria-label="Repuesto" bind:value={valor} {@attach alta}>
  <option value={0}>{vacio}</option>
  {#each visibles as r (r.id)}<option value={r.id}>{texto(r)}</option>{/each}
</select>
