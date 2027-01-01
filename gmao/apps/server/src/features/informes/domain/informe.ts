import { fail } from '../../../shared/errors.ts';
import { sumarDias, sumarMeses } from '../../preventivo/domain/vencimiento.ts';
import type { Permiso } from '../../usuarios/domain/roles.ts';

export const PERIODOS = ['dia', 'semana', 'mes', 'trimestre', 'anio'] as const;
export type Periodo = (typeof PERIODOS)[number];

/** Los apartados que puede llevar un informe y qué hay que poder ver para leer cada uno. */
export const APARTADOS: Record<string, { nombre: string; permiso: Permiso }> = {
  indicadores: { nombre: 'Indicadores', permiso: 'indicadores.ver' },
  ordenes: { nombre: 'Órdenes de trabajo', permiso: 'indicadores.ver' },
  paradas: { nombre: 'Máquinas con más horas de parada', permiso: 'indicadores.ver' },
  preventivo: { nombre: 'Preventivo fuera de plazo', permiso: 'preventivo.ver' },
  costes: { nombre: 'Costes', permiso: 'costes.ver' },
  almacen: { nombre: 'Repuestos por debajo de su mínimo', permiso: 'almacen.ver' },
  proveedores: { nombre: 'Trabajos de proveedores', permiso: 'proveedores.ver' },
  calidad: { nombre: 'No conformidades', permiso: 'ordenes.ver_todas' },
  mejora: { nombre: 'Acciones de mejora abiertas', permiso: 'ordenes.ver_todas' },
  datos: { nombre: 'Datos por revisar', permiso: 'indicadores.ver' },
};

/** Primer y último día del periodo en el que cae una fecha. Las semanas empiezan en lunes (ISO 8601). */
export function periodoDe(tipo: Periodo, dia: string): { desde: string; hasta: string } {
  if (tipo === 'dia') return { desde: dia, hasta: dia };
  if (tipo === 'semana') {
    const desde = sumarDias(dia, -((new Date(`${dia}T00:00:00Z`).getUTCDay() + 6) % 7));
    return { desde, hasta: sumarDias(desde, 6) };
  }
  const mes = Number(dia.slice(5, 7));
  const [primero, meses] = tipo === 'mes' ? [mes, 1] : tipo === 'trimestre' ? [mes - ((mes - 1) % 3), 3] : [1, 12];
  const desde = `${dia.slice(0, 4)}-${String(primero).padStart(2, '0')}-01`;
  return { desde, hasta: sumarDias(sumarMeses(desde, meses), -1) };
}

/** El último periodo que ya ha acabado. */
export const ultimoAcabado = (tipo: Periodo, hoy: string): { desde: string; hasta: string } =>
  periodoDe(tipo, sumarDias(periodoDe(tipo, hoy).desde, -1));

export type EstadoInforme = 'borrador' | 'revision' | 'aprobado' | 'sustituido';
export const PASOS = {
  revisar: { desde: 'borrador', a: 'revision' },
  devolver: { desde: 'revision', a: 'borrador' },
  aprobar: { desde: 'revision', a: 'aprobado' },
} as const;
export type Paso = keyof typeof PASOS;

/** A qué estado pasa, o por qué no puede. Si la organización lo pide, lo aprueba otra persona. */
export function pasar(
  estado: EstadoInforme,
  paso: Paso,
  quien: { esAutor: boolean; otraPersona: boolean },
): EstadoInforme {
  const p = PASOS[paso];
  if (estado !== p.desde) fail(409, 'El informe ya no está en ese paso');
  if (paso === 'aprobar' && quien.esAutor && quien.otraPersona)
    fail(403, 'Lo has preparado tú: lo aprueba otra persona');
  return p.a;
}
