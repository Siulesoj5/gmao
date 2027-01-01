import type { Respuesta } from '#lib/api/client.ts';
import { fecha, fechaLocal } from '#lib/ui/formato.ts';

export type Salida = Respuesta<'/api/activos/{id}/salidas'>[number];
export const MOTIVOS_SALIDA: Record<Salida['motivo'], string> = {
  prestada: 'Prestada',
  reparacion: 'En reparación fuera',
  almacen: 'Guardada en el almacén',
  traslado: 'De traslado',
  obra: 'En otra obra o centro',
  otro: 'Fuera de su sitio',
};

export const tarda = (x: Pick<Salida, 'vuelve'>): boolean => x.vuelve !== null && x.vuelve < fechaLocal();

/** «Prestada, en la nave 2. Responde Ana. Vuelve el 12/01/2027.» */
export const dondeEsta = (x: Pick<Salida, 'motivo' | 'donde' | 'quien' | 'vuelve'>): string =>
  [
    `${MOTIVOS_SALIDA[x.motivo]}: ${x.donde}.`,
    x.quien ? `Responde ${x.quien}.` : '',
    x.vuelve ? `${tarda(x) ? 'Tenía que volver' : 'Vuelve'} el ${fecha(x.vuelve)}.` : 'No se sabe cuándo vuelve.',
  ]
    .filter(Boolean)
    .join(' ');
