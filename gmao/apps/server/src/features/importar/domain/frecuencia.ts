import { fail } from '../../../shared/errors.ts';
import type { Frecuencia } from '../../preventivo/domain/vencimiento.ts';

/** Una unidad escrita en la hoja: cuántos días, meses u horas vale. */
type Unidad = readonly [tipo: Frecuencia, veces: number];

const UNIDADES = new Map<string, Unidad>(
  Object.entries({
    d: ['dias', 1],
    dia: ['dias', 1],
    dias: ['dias', 1],
    semana: ['dias', 7],
    semanas: ['dias', 7],
    mes: ['meses', 1],
    meses: ['meses', 1],
    trimestre: ['meses', 3],
    trimestres: ['meses', 3],
    semestre: ['meses', 6],
    semestres: ['meses', 6],
    ano: ['meses', 12],
    anos: ['meses', 12],
    h: ['horas', 1],
    hora: ['horas', 1],
    horas: ['horas', 1],
  }),
);

/**
 * Las que ya dicen cada cuánto: no llevan número delante. «Bimensual» no está a propósito: unos la usan para dos veces
 * al mes y otros para cada dos meses.
 */
const YA_DICHAS = new Map<string, Unidad>(
  Object.entries({
    diario: ['dias', 1],
    diaria: ['dias', 1],
    semanal: ['dias', 7],
    quincenal: ['dias', 15],
    mensual: ['meses', 1],
    bimestral: ['meses', 2],
    trimestral: ['meses', 3],
    cuatrimestral: ['meses', 4],
    semestral: ['meses', 6],
    anual: ['meses', 12],
    bienal: ['meses', 24],
  }),
);

const limpio = (v: unknown): string =>
  (typeof v === 'number' ? String(v) : typeof v === 'string' ? v : '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Cada cuánto toca un plan, escrito en dos columnas (3 y «meses») o en una («3 meses», «cada 500 h», «semanal»). Los
 * años se pasan a meses y las semanas a días, que es como los guarda el plan. Lo que no se entiende es un error de la
 * fila: no se adivina una frecuencia.
 */
export function leerFrecuencia(
  cada: unknown,
  unidad: unknown,
): { frecuencia_tipo: Frecuencia; frecuencia_valor: number } {
  const c = limpio(cada);
  const u = limpio(unidad);
  if (!c && !u) fail(400, 'Falta cada cuánto toca');
  const noSeEntiende = () =>
    fail(400, `No se entiende cada cuánto toca («${[c, u].filter(Boolean).join(' ')}»): escribe, por ejemplo, 3 meses`);
  const m = /^(?:cada )?(?:(\d{1,6}) ?)?([a-z]*)\.?$/.exec(c) ?? noSeEntiende();
  const palabra = m[2] ?? '';
  if (palabra && u && palabra !== u) noSeEntiende();
  const nombre = palabra || u;
  if (!nombre) fail(400, `Falta la unidad de «${c}»: días, semanas, meses, años u horas`);
  const dicha = YA_DICHAS.get(nombre);
  if (dicha && m[1] !== undefined && m[1] !== '1') noSeEntiende();
  const [frecuencia_tipo, veces] = dicha ?? UNIDADES.get(nombre) ?? noSeEntiende();
  return { frecuencia_tipo, frecuencia_valor: Number(m[1] ?? 1) * veces };
}
