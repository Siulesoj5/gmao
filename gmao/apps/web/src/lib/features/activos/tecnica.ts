import { fecha } from '#lib/ui/formato.ts';

/** Nombres de los datos técnicos y cómo se enseña cada valor. */
export const TIPOS_CAMPO = {
  numero: 'Número',
  texto: 'Texto',
  fecha: 'Fecha',
  si_no: 'Sí o no',
  opcion: 'Una de una lista',
} as const;

export function valorTecnico(x: { tipo: keyof typeof TIPOS_CAMPO; unidad: string }, valor: string): string {
  if (x.tipo === 'numero')
    return `${Number(valor).toLocaleString('es-ES', { maximumFractionDigits: 4 })} ${x.unidad}`.trim();
  if (x.tipo === 'fecha') return fecha(valor);
  if (x.tipo === 'si_no') return valor === '1' ? 'Sí' : 'No';
  return valor;
}
