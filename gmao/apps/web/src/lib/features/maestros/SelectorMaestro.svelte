<script lang="ts">
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { conAlta } from '#lib/ui/desplegable.ts';
  import { normalizar } from '#lib/ui/texto.ts';
  import { creadorPara } from './alta-rapida.svelte.ts';
  import { type FilaMaestra, leerLista, type ListaMaestra } from './listas.ts';

  /**
   * Desplegable de una tabla maestra. Se busca escribiendo y, si falta lo que se quiere, se añade sin salir. Lo que
   * está de baja no se ofrece, salvo que sea lo que ya había.
   */
  let {
    lista,
    valor = $bindable(''),
    vacio,
    guarda = 'codigo',
    texto = (f) => f.nombre,
    quitar = [],
    etiqueta,
    required = false,
    disabled = false,
    fijo = false,
    alElegir,
  }: {
    lista: ListaMaestra;
    valor?: string;
    /** Cómo se llama no elegir ninguna («Cualquiera»). Sin él, sale «Elige…». */
    vacio?: string;
    /** Qué se guarda de la fila: su código, su nombre (EPI) o su dato de más (el símbolo de la unidad). */
    guarda?: 'codigo' | 'nombre' | 'detalle';
    texto?: (f: FilaMaestra) => string;
    /** Los que no se ofrecen porque ya están puestos. */
    quitar?: readonly string[];
    etiqueta?: string;
    required?: boolean;
    disabled?: boolean;
    /** Sin la opción de añadir (dentro de la propia ventana de añadir). */
    fijo?: boolean;
    alElegir?: (valor: string, fila: FilaMaestra | undefined) => void;
  } = $props();
  const sesion = leerSesion();
  let filas = $state.raw<FilaMaestra[]>([]);
  let leida = $state(false);
  const de = (f: FilaMaestra) => f[guarda] ?? f.nombre;
  async function cargar() {
    filas = (await leerLista(lista).catch(() => null))?.filas ?? filas;
    leida = true;
  }
  void cargar();
  const visibles = $derived(filas.filter((f) => (f.activo || de(f) === valor) && !quitar.includes(de(f))));
  const suelto = $derived(valor && !visibles.some((f) => de(f) === valor) ? valor : '');

  const poner = (v: string) => {
    valor = v;
    alElegir?.(
      v,
      filas.find((f) => de(f) === v),
    );
  };
  const creador = () =>
    creadorPara(
      sesion,
      { tipo: 'maestro', lista },
      async (x) => {
        await cargar();
        const nueva = filas.find((f) => normalizar(f.nombre) === normalizar(x.nombre));
        if (nueva) poner(de(nueva));
      },
      cargar,
    );
  const alta = $derived(fijo ? undefined : conAlta(creador));
</script>

<select
  {required}
  {disabled}
  aria-label={etiqueta}
  value={valor}
  onchange={(e) => poner(e.currentTarget.value)}
  {@attach alta}
>
  <option value="" disabled={vacio === undefined && required}>{vacio ?? 'Elige…'}</option>
  {#if suelto}<option value={suelto}>{leida ? suelto : '…'}</option>{/if}
  {#each visibles as f (f.codigo)}<option value={de(f)} data-otros={f.sinonimos.join('\n') || undefined}>
      {texto(f)}
    </option>{/each}
</select>
