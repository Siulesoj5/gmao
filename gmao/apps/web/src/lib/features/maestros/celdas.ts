import type { Respuesta } from '#lib/api/client.ts';
import { ACCIONES_AUDITORIA, nombrePermiso } from '#lib/features/organizaciones/vista.ts';
import { euros, fecha, fechaHora, numero } from '#lib/ui/formato.ts';

/** Cómo se lee cada celda de las tablas de datos de Maestros, en la pantalla y en el CSV. */

type Valor = Respuesta<'/api/datos/{tabla}'>['filas'][number]['celdas'][number];
export type TipoColumna = Respuesta<'/api/datos/{tabla}'>['columnas'][number]['tipo'];

const nombres = (v: Valor) => String(v).split(',').map(nombrePermiso).join(', ');

export function celda(v: Valor, tipo: TipoColumna): string {
  if (v === null || v === '') return '—';
  if (tipo === 'si_no') return v ? 'Sí' : 'No';
  if (tipo === 'numero' && typeof v === 'number') return numero(v);
  if (tipo === 'importe' && typeof v === 'number') return euros(v);
  if (tipo === 'fecha') return fecha(String(v));
  if (tipo === 'fecha_hora') return String(v).length > 10 ? fechaHora(String(v)) : fecha(String(v));
  if (tipo === 'accion') return ACCIONES_AUDITORIA[String(v)] ?? String(v);
  if (tipo === 'permisos') return nombres(v);
  return String(v);
}

/** En el CSV los números van como números (para sumarlos) y lo vacío, vacío. */
export const paraCsv = (v: Valor, tipo: TipoColumna): string | number =>
  v === null || v === '' ? '' : (tipo === 'numero' || tipo === 'importe') && typeof v === 'number' ? v : celda(v, tipo);
