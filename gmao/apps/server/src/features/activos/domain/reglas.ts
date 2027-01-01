import { fail } from '../../../shared/errors.ts';
import {
  oneOf,
  optionalDate,
  optionalId,
  optionalInteger,
  optionalNumber,
  optionalText,
  text,
} from '../../../shared/http.ts';

/** Reglas de los activos (máquinas e instalaciones), sin base de datos. */

export const CRITICIDADES = ['A', 'B', 'C'] as const;
/** De quién es la máquina: «» es que no se sabe o no se ha dicho. */
export const TITULARIDADES = ['', 'propia', 'alquilada', 'leasing', 'cedida'] as const;
export const ESTADOS_ACTIVO = ['servicio', 'parada', 'baja'] as const;

/** Código en mayúsculas, sin espacios: es lo que va en la etiqueta QR de la máquina. */
export function codigoActivo(v: unknown): string {
  const codigo = text(v, 'el código', 40).toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9._-]*$/.test(codigo))
    fail(400, 'El código solo puede llevar letras, números, puntos y guiones');
  return codigo;
}

export function camposActivo(b: Record<string, unknown>) {
  const f = leerActivo(b);
  if (f.anio !== null && !Number.isInteger(f.anio)) fail(400, 'El año de fabricación no es válido');
  if (f.anio !== null && f.anio > new Date().getUTCFullYear() + 1)
    fail(400, 'El año de fabricación no puede ser posterior al año que viene');
  if (f.anio !== null && f.fecha_puesta_servicio && Number(f.fecha_puesta_servicio.slice(0, 4)) < f.anio)
    fail(400, 'La puesta en servicio no puede ser anterior al año de fabricación');
  if (f.garantia_hasta && f.fecha_puesta_servicio && f.garantia_hasta < f.fecha_puesta_servicio)
    fail(400, 'La garantía no puede acabar antes de la puesta en servicio');
  // De lo que es de la empresa no hay nada que devolver.
  if (f.titularidad === '' || f.titularidad === 'propia')
    Object.assign(f, { titularidad_hasta: null, titularidad_notas: '' });
  return f;
}

const leerActivo = (b: Record<string, unknown>) => ({
  codigo: codigoActivo(b.codigo),
  nombre: text(b.nombre, 'el nombre', 120),
  clase_id: optionalNumber(b.clase_id, 'Clase', 1, Number.MAX_SAFE_INTEGER),
  fabricante: optionalText(b.fabricante, 120),
  modelo: optionalText(b.modelo, 120),
  anio: optionalInteger(b.anio, 'Año', 1900, 2100),
  ubicacion_id: optionalId(b.ubicacion_id, 'Ubicación'),
  criticidad: oneOf(b.criticidad ?? 'B', CRITICIDADES, 'Criticidad'),
  estado: oneOf(b.estado ?? 'servicio', ESTADOS_ACTIVO, 'Estado'),
  notas: optionalText(b.notas, 2000),
  numero_serie: optionalText(b.numero_serie, 80),
  fecha_puesta_servicio: optionalDate(b.fecha_puesta_servicio, 'Puesta en servicio'),
  garantia_hasta: optionalDate(b.garantia_hasta, 'Garantía'),
  proveedor_id: optionalId(b.proveedor_id, 'Servicio técnico'),
  valor_reposicion: optionalNumber(b.valor_reposicion, 'Valor de reposición', 0, 100_000_000),
  ciclo_ideal_s: optionalNumber(b.ciclo_ideal_s, 'Tiempo de ciclo ideal', 0.01, 1_000_000),
  padre_id: optionalId(b.padre_id, 'Máquina de la que cuelga'),
  centro_coste: optionalText(b.centro_coste, 20) || null,
  modelo_id: optionalId(b.modelo_id, 'Modelo'),
  responsable_id: optionalId(b.responsable_id, 'Quién la mantiene'),
  operativo_id: optionalId(b.operativo_id, 'Quién responde de su uso'),
  titularidad: oneOf(b.titularidad ?? '', TITULARIDADES, 'De quién es'),
  fecha_compra: optionalDate(b.fecha_compra, 'Fecha de compra'),
  vendedor_id: optionalId(b.vendedor_id, 'A quién se compró'),
  coste_compra: optionalNumber(b.coste_compra, 'Lo que costó', 0, 100_000_000),
  serie_motivo: optionalText(b.serie_motivo, 300),
  titularidad_hasta: optionalDate(b.titularidad_hasta, 'Hasta cuándo'),
  titularidad_notas: optionalText(b.titularidad_notas, 500),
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
  'ciclo_ideal_s',
  'padre_id',
  'centro_coste',
  'modelo_id',
  'responsable_id',
  'operativo_id',
  'titularidad',
  'fecha_compra',
  'vendedor_id',
  'coste_compra',
  'serie_motivo',
  'titularidad_hasta',
  'titularidad_notas',
] as const;

/** Los campos de la ficha de una máquina que se apuntan en el historial, con su nombre. */
export const CAMPOS_HISTORIAL_ACTIVO: Record<string, string> = {
  codigo: 'Código',
  nombre: 'Nombre',
  fabricante: 'Fabricante',
  modelo: 'Modelo',
  anio: 'Año',
  ubicacion: 'Ubicación',
  conjunto: 'Conjunto',
  criticidad: 'Criticidad',
  estado: 'Estado',
  notas: 'Notas',
  numero_serie: 'Número de serie',
  fecha_puesta_servicio: 'Puesta en servicio',
  garantia_hasta: 'Garantía hasta',
  valor_reposicion: 'Valor de reposición',
  ciclo_ideal_s: 'Ciclo ideal (s)',
  centro_coste: 'Centro de coste',
  responsable: 'Quién la mantiene',
  operativo: 'Quién responde de su uso',
  titularidad: 'De quién es',
  titularidad_hasta: 'Hasta cuándo',
  titularidad_notas: 'Quién la tiene que mantener',
  fecha_compra: 'Fecha de compra',
  coste_compra: 'Lo que costó',
  serie_motivo: 'Por qué tiene el mismo número de serie que otra',
};

/** Horas de uso de una sesión de trabajo: de 0,1 a 24 h. */
export function horasDeUso(v: unknown): number {
  const h = optionalNumber(v, 'Horas', 0.1, 24) ?? fail(400, 'Faltan las horas');
  return Math.round(h * 100) / 100;
}

/**
 * Horas desde una lectura del contador de horas (horómetro) de la máquina: lo que marca ahora menos lo que se tenía
 * apuntado. Tiene que haber avanzado, y no más de 10 000 h (un error al teclear).
 */
export function horasDesdeContador(lectura: unknown, horasActuales: number): number {
  const l =
    optionalNumber(lectura, 'Lectura del contador', 0, 10_000_000) ?? fail(400, 'Falta la lectura del contador');
  const h = Math.round((l - horasActuales) * 100) / 100;
  if (h <= 0)
    fail(
      400,
      `El contador tiene que marcar más de ${horasActuales.toLocaleString('es-ES')} h, lo que ya estaba apuntado`,
    );
  if (h > 10_000) fail(400, 'La lectura está muy por encima de lo apuntado: revísala');
  return h;
}

/**
 * Cambio de cuentahoras: `final` es lo que marcaba el viejo al quitarlo e `inicial` lo que marca el nuevo. Las horas de la
 * máquina no se pierden: horas = lo que marca + desfase.
 */
export function cambioDeContador(final: unknown, inicial: unknown, marcaba: number, horas: number) {
  const f = optionalNumber(final, 'Lo que marcaba', 0, 10_000_000) ?? fail(400, 'Falta lo que marcaba el viejo');
  const i = optionalNumber(inicial, 'Lo que marca ahora', 0, 10_000_000) ?? fail(400, 'Falta lo que marca el nuevo');
  const sumar = f === marcaba ? 0 : horasDesdeContador(f, marcaba);
  const total = Math.round((horas + sumar) * 100) / 100;
  return { final: f, inicial: i, sumar, horas: total, desfase: Math.round((total - i) * 100) / 100 };
}
