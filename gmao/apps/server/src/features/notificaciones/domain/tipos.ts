/** De más a menos urgente. Este es también el orden en que salen los que no se han leído. */
export const GRAVEDADES = ['critica', 'alta', 'advertencia', 'informativa'] as const;
export type Gravedad = (typeof GRAVEDADES)[number];

/** Los tipos de aviso: cómo se llaman y cómo de urgentes son. */
export const TIPOS = {
  averia_urgente: { nombre: 'Avería urgente', gravedad: 'critica' },
  plazo: { nombre: 'Plazo de una avería', gravedad: 'alta' },
  alarma: { nombre: 'Alarma', gravedad: 'alta' },
  copia: { nombre: 'Copias de seguridad', gravedad: 'alta' },
  asignada: { nombre: 'Orden asignada', gravedad: 'advertencia' },
  stock: { nombre: 'Existencias', gravedad: 'advertencia' },
  pedido_tarde: { nombre: 'Pedido con retraso', gravedad: 'advertencia' },
  inspeccion: { nombre: 'Inspección', gravedad: 'advertencia' },
  accion: { nombre: 'Acciones y calidad', gravedad: 'advertencia' },
  contrato: { nombre: 'Contratos y proveedores', gravedad: 'advertencia' },
  indicador: { nombre: 'Indicadores e informes', gravedad: 'advertencia' },
  material: { nombre: 'Entregas de material', gravedad: 'advertencia' },
  expediente: { nombre: 'Soporte', gravedad: 'advertencia' },
  parte_por_validar: { nombre: 'Parte por validar', gravedad: 'informativa' },
  documento: { nombre: 'Documentos', gravedad: 'informativa' },
  conversacion: { nombre: 'Sobre un aviso', gravedad: 'informativa' },
  compra: { nombre: 'Compras', gravedad: 'informativa' },
  plan: { nombre: 'Planes y formación', gravedad: 'informativa' },
  actualizacion: { nombre: 'Actualizaciones del programa', gravedad: 'informativa' },
} as const satisfies Record<string, { nombre: string; gravedad: Gravedad }>;
export type TipoNotificacion = keyof typeof TIPOS;

export const gravedadDe = (tipo: string): Gravedad =>
  (TIPOS as Record<string, { gravedad: Gravedad } | undefined>)[tipo]?.gravedad ?? 'informativa';
/** Lo más urgente no se puede dejar para más tarde ni quitar de la campana. */
export const sePuedeAplazar = (tipo: string): boolean => gravedadDe(tipo) !== 'critica';
export const tiposDe = (g: Gravedad): string[] => Object.keys(TIPOS).filter((t) => gravedadDe(t) === g);

export const DIAS_MAXIMOS = 90;
