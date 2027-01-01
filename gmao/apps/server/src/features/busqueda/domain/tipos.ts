/** Lo que encuentra la búsqueda general, en el orden en que se enseña. */
export const TIPOS_RESULTADO = [
  'maquina',
  'orden',
  'repuesto',
  'pedido',
  'proveedor',
  'plan',
  'gama',
  'punto',
  'ronda',
  'persona',
  'analisis',
  'no_conformidad',
  'auditoria',
  'control',
  'sugerencia',
  'documentacion',
  'documento',
] as const;
export type TipoResultado = (typeof TIPOS_RESULTADO)[number];

/**
 * Cuánto se parece un resultado a lo escrito, de más a menos: es su código, su código empieza así, su nombre empieza
 * así, está en su nombre o está en otro de sus datos.
 */
export const PARECIDO = { codigo: 0, empiezaCodigo: 1, empiezaTitulo: 2, titulo: 3, otro: 4 } as const;

/**
 * Los grupos, con los que tienen justo ese código primero: quien escribe «TOR-04» busca esa máquina, no las órdenes que
 * la nombran. El resto conserva su orden, para que la lista no baile al escribir.
 */
export const ordenarGrupos = <G extends { mejor: number }>(grupos: readonly G[]): G[] => [
  ...grupos.filter((g) => g.mejor === PARECIDO.codigo),
  ...grupos.filter((g) => g.mejor !== PARECIDO.codigo),
];
