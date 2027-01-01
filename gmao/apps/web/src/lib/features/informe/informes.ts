export const PERIODOS = {
  dia: 'Cada día',
  semana: 'Cada semana',
  mes: 'Cada mes',
  trimestre: 'Cada trimestre',
  anio: 'Cada año',
} as const;

export const ESTADOS_INFORME = {
  borrador: { nombre: 'Borrador', tono: '' },
  revision: { nombre: 'Por aprobar', tono: 'aviso' },
  aprobado: { nombre: 'Aprobado', tono: 'bien' },
  sustituido: { nombre: 'Hay otro más nuevo', tono: 'gris' },
} as const;

/** Los puntos de partida al crear una plantilla: se pueden cambiar antes de guardar. */
export const MODELOS: { nombre: string; periodo: keyof typeof PERIODOS; apartados: string[] }[] = [
  { nombre: 'Repaso de la semana', periodo: 'semana', apartados: ['ordenes', 'paradas', 'preventivo', 'almacen'] },
  {
    nombre: 'Informe para dirección',
    periodo: 'mes',
    apartados: ['indicadores', 'ordenes', 'paradas', 'costes', 'calidad', 'mejora', 'datos'],
  },
  {
    nombre: 'Informe para una auditoría',
    periodo: 'anio',
    apartados: ['indicadores', 'preventivo', 'calidad', 'mejora'],
  },
  { nombre: 'Almacén y proveedores', periodo: 'mes', apartados: ['almacen', 'proveedores', 'costes'] },
];
