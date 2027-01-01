/** Cuánto trabaja una máquina, en qué sitio y qué energías hay que dejar a cero antes de tocarla. */
export const REGIMENES = {
  '': 'Sin decir',
  continuo: 'Sin parar, día y noche',
  turnos: 'A turnos',
  jornada: 'Una jornada al día',
  ratos: 'A ratos',
  reserva: 'De reserva, por si falla otra',
} as const;
export const AMBIENTES = {
  polvo: 'Polvo o virutas',
  humedad: 'Humedad o salpicaduras',
  calor: 'Mucho calor',
  frio: 'Mucho frío',
  corrosivo: 'Ambiente corrosivo',
  vibraciones: 'Vibraciones de otras máquinas',
  intemperie: 'Al aire libre',
  explosivo: 'Puede haber atmósfera explosiva',
} as const;
/** Las fuentes de energía que se separan al consignar (RD 1215/1997, anexo I; NTP 1117 del INSST, 2018). */
export const ENERGIAS = {
  electrica: 'Eléctrica',
  neumatica: 'Aire comprimido',
  hidraulica: 'Hidráulica',
  mecanica: 'Muelles o masas en movimiento',
  gravedad: 'Cargas en alto',
  termica: 'Calor o frío',
  vapor: 'Vapor u otros gases a presión',
  quimica: 'Productos químicos',
} as const;

/** Las marcadas de una lista, sin repetir y en su orden. Lo que no está en la lista no se guarda. */
export const marcadas = <K extends string>(lista: Readonly<Record<K, string>>, v: unknown): K[] =>
  (Object.keys(lista) as K[]).filter((k) => Array.isArray(v) && v.includes(k));
