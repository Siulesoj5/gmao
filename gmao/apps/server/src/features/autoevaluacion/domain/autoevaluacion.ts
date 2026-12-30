import { fail } from '../../../shared/errors.ts';
import { oneOf, optionalInteger, optionalText, text } from '../../../shared/http.ts';

/**
 * Autoevaluación con un modelo de excelencia. La lógica es la REDER (en inglés, RADAR) de la EFQM: en lo que se hace se
 * mira si está pensado, si se hace de verdad y si se revisa; en lo que se consigue, si se mide lo que importa y si va
 * bien. Los criterios y sus pesos los pone cada organización: el modelo EFQM tiene derechos y no se copia aquí.
 */
export interface Criterio {
  codigo: string;
  nombre: string;
  guia: string;
  peso: number;
  /** Lo que se hace, o lo que se consigue: cada uno tiene sus preguntas. */
  tipo: 'como' | 'resultados';
}
export interface Modelo {
  /** Preguntas para lo que se hace, y para lo que se consigue. Cada una se puntúa de 0 a 100. */
  como: string[];
  resultados: string[];
  criterios: Criterio[];
}

const c = (codigo: string, nombre: string, guia: string, peso: number): Criterio => ({
  ...{ codigo, nombre, guia, peso, tipo: codigo === 'R' ? 'resultados' : 'como' },
});
/** El de entrada sigue los capítulos 4 a 10 de la ISO 9001:2015. Los pesos son un criterio propio. */
export const DE_ENTRADA: Modelo = {
  como: ['Está pensado y escrito', 'Se hace así en todas partes', 'Se mira si funciona y se corrige'],
  resultados: ['Se mide lo que importa', 'Va a mejor y llega a lo que se quería'],
  criterios: [
    c('4', 'Contexto', 'Se sabe qué necesitan los clientes y qué puede afectar al taller.', 100),
    c('5', 'Liderazgo', 'Quien manda se implica, y cada uno sabe de qué responde.', 100),
    c('6', 'Planificación', 'Hay objetivos y se piensa en lo que puede salir mal.', 100),
    c('7', 'Apoyo', 'Hay gente formada, herramientas, aparatos calibrados y documentos al día.', 100),
    c('8', 'Trabajo de cada día', 'Los trabajos, las compras y lo que se entrega están controlados.', 200),
    c('9', 'Seguimiento', 'Se mide, se audita y se revisa cómo va.', 100),
    c('10', 'Mejora', 'Lo que sale mal se corrige para que no se repita.', 100),
    c('R', 'Resultados', 'Averías, disponibilidad, costes, seguridad y clientes.', 200),
  ],
};

const redondear = (n: number) => Math.round(n * 10) / 10 + 0;

/** La nota de un criterio: la media de sus preguntas, de 0 a 100. */
export const nota = (puntos: readonly number[]): number => redondear(puntos.reduce((s, n) => s + n, 0) / puntos.length);

export const maximo = (m: Modelo): number => m.criterios.reduce((s, x) => s + x.peso, 0);

/** Los puntos de toda la autoevaluación, o null si falta algún criterio: con huecos no se puede comparar. */
export function total(m: Modelo, notas: ReadonlyMap<string, readonly number[]>): number | null {
  let s = 0;
  for (const x of m.criterios) {
    const p = notas.get(x.codigo);
    if (!p) return null;
    s += (x.peso * p.reduce((a, n) => a + n, 0)) / p.length / 100;
  }
  return redondear(s);
}

export const preguntas = (m: Modelo, x: Criterio): string[] => (x.tipo === 'como' ? m.como : m.resultados);

export function leerPuntos(v: unknown, cuantas: number): number[] {
  const l = Array.isArray(v) ? (v as unknown[]) : [];
  if (l.length !== cuantas) fail(400, 'Contesta a todas las preguntas');
  return l.map((n) => {
    const p = optionalInteger(n, 'Puntos', 0, 100) ?? fail(400, 'Contesta a todas las preguntas');
    return p % 5 ? fail(400, 'Los puntos van de 5 en 5') : p;
  });
}

export function leerModelo(b: Record<string, unknown>): Modelo {
  const lista = (v: unknown) => {
    const l = Array.isArray(v) ? (v as unknown[]) : [];
    if (l.length < 1 || l.length > 6) fail(400, 'Hacen falta de 1 a 6 preguntas en cada lista');
    return l.map((x) => text(x, 'la pregunta', 160));
  };
  const l = Array.isArray(b.criterios) ? (b.criterios as Record<string, unknown>[]) : [];
  if (l.length < 1 || l.length > 40) fail(400, 'Hacen falta de 1 a 40 criterios');
  const criterios = l.map((x) => ({
    codigo: text(x?.codigo, 'el código', 10),
    nombre: text(x.nombre, 'el nombre del criterio', 160),
    guia: optionalText(x.guia, 500),
    peso: optionalInteger(x.peso, 'Peso', 1, 1000) ?? fail(400, 'Falta el peso de un criterio'),
    tipo: oneOf(x.tipo, ['como', 'resultados'] as const, 'De qué va el criterio'),
  }));
  if (new Set(criterios.map((x) => x.codigo)).size < criterios.length)
    fail(400, 'Hay dos criterios con el mismo código');
  return { como: lista(b.como), resultados: lista(b.resultados), criterios };
}
