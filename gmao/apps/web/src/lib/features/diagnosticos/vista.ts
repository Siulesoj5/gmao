export const TECNICAS = {
  vibraciones: 'Vibraciones',
  termografia: 'Termografía',
  aceite: 'Aceite y lubricantes',
  ultrasonidos: 'Ultrasonidos',
  electrico: 'Medidas eléctricas',
  otra: 'Otra',
} as const;
export type Tecnica = keyof typeof TECNICAS;

export const RESULTADOS = {
  bien: { nombre: 'Está bien', tono: 'bien' },
  vigilar: { nombre: 'Seguir mirándolo', tono: 'aviso' },
  actuar: { nombre: 'Hay que actuar', tono: 'alerta' },
} as const;
export type Resultado = keyof typeof RESULTADOS;

export const CONFIANZAS = { alta: 'Alta', media: 'Media', baja: 'Baja' } as const;
export type Confianza = keyof typeof CONFIANZAS;
