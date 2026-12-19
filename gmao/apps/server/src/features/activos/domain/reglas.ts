import { fail } from '../../../shared/errors.ts';
import { oneOf, optionalDate, optionalId, optionalNumber, optionalText, text } from '../../../shared/http.ts';

/** Reglas de los activos (máquinas e instalaciones), sin base de datos. */

export const CRITICIDADES = ['A', 'B', 'C'] as const;
export const ESTADOS_ACTIVO = ['servicio', 'parada', 'baja'] as const;

/** Código en mayúsculas, sin espacios: es lo que va en la etiqueta QR de la máquina. */
export function codigoActivo(v: unknown): string {
  const codigo = text(v, 'el código', 40).toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9._-]*$/.test(codigo))
    fail(400, 'El código solo puede llevar letras, números, puntos y guiones');
  return codigo;
}

export const camposActivo = (b: Record<string, unknown>) => ({
  codigo: codigoActivo(b.codigo),
  nombre: text(b.nombre, 'el nombre', 120),
  clase_id: optionalNumber(b.clase_id, 'Clase', 1, Number.MAX_SAFE_INTEGER),
  fabricante: optionalText(b.fabricante, 120),
  modelo: optionalText(b.modelo, 120),
  anio: optionalNumber(b.anio, 'Año', 1900, 2100),
  ubicacion_id: optionalId(b.ubicacion_id, 'Ubicación'),
  criticidad: oneOf(b.criticidad ?? 'B', CRITICIDADES, 'Criticidad'),
  estado: oneOf(b.estado ?? 'servicio', ESTADOS_ACTIVO, 'Estado'),
  notas: optionalText(b.notas, 2000),
  numero_serie: optionalText(b.numero_serie, 80),
  fecha_puesta_servicio: optionalDate(b.fecha_puesta_servicio, 'Puesta en servicio'),
  garantia_hasta: optionalDate(b.garantia_hasta, 'Garantía'),
  proveedor_id: optionalId(b.proveedor_id, 'Servicio técnico'),
  valor_reposicion: optionalNumber(b.valor_reposicion, 'Valor de reposición', 0, 100_000_000),
});

/** Las columnas que se guardan, en el orden de INSERT y UPDATE. */
export const COLUMNAS_ACTIVO = [
  'codigo',
  'nombre',
  'clase_id',
  'fabricante',
  'modelo',
  'anio',
  'ubicacion_id',
  'criticidad',
  'estado',
  'notas',
  'numero_serie',
  'fecha_puesta_servicio',
  'garantia_hasta',
  'proveedor_id',
  'valor_reposicion',
] as const;

/** Horas de uso de una sesión de trabajo: de 0,1 a 24 h. */
export function horasDeUso(v: unknown): number {
  const h = optionalNumber(v, 'Horas', 0.1, 24) ?? fail(400, 'Faltan las horas');
  return Math.round(h * 100) / 100;
}
