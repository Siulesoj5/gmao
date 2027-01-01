import { fail } from '../../../shared/errors.ts';
import { CIFRAS, type ClaveCifra, cifra, type Valores } from './cifras.ts';

/**
 * La cuenta de un indicador propio: cifras, números, + - * /, paréntesis y unas pocas funciones. Se lee a un árbol y se
 * calcula recorriéndolo: nunca se ejecuta como código ni llega a la base de datos.
 *
 * Los argumentos se separan con «;», como en una hoja de cálculo en español: así la coma es la de los decimales.
 */
export type Nodo =
  | { t: 'numero'; v: number }
  | { t: 'cifra'; c: ClaveCifra }
  | { t: 'op'; o: '+' | '-' | '*' | '/' | Comparacion; a: Nodo; b: Nodo }
  | { t: 'fn'; f: Funcion; args: Nodo[] };
type Comparacion = '<' | '<=' | '>' | '>=' | '=' | '<>';
type Funcion = 'si' | 'min' | 'max' | 'abs';
const FUNCIONES: Record<Funcion, [number, number]> = { si: [3, 3], min: [2, 10], max: [2, 10], abs: [1, 1] };
const LARGO = 500;
const HONDO = 30;

const PIEZA = /\s*(?:(\d+(?:[.,]\d+)?)|([a-záéíóúñ_][a-z0-9áéíóúñ_]*)|(<=|>=|<>|[-+*/()<>=;]))/iy;
function trocear(texto: string): string[] {
  const piezas: string[] = [];
  PIEZA.lastIndex = 0;
  const fin = texto.trimEnd().length;
  while (PIEZA.lastIndex < fin) {
    const desde = PIEZA.lastIndex;
    const m = PIEZA.exec(texto);
    if (!m) return fail(400, `No entiendo «${texto.slice(desde).trim().slice(0, 15)}»`);
    piezas.push(m[0].trim().toLowerCase());
  }
  return piezas;
}

/** Lee la cuenta. Si algo no se entiende, dice qué. */
export function leerFormula(texto: string): Nodo {
  if (!texto.trim()) fail(400, 'Escribe la cuenta');
  if (texto.length > LARGO) fail(400, 'La cuenta es demasiado larga');
  const p = trocear(texto);
  let i = 0;
  let hondo = 0;
  const pedir = (x: string) => {
    if (p[i] !== x) fail(400, p[i] === undefined ? `Falta «${x}» al final` : `Se esperaba «${x}» antes de «${p[i]!}»`);
    i++;
  };
  const baja = <T>(hacer: () => T): T => {
    if (++hondo > HONDO) fail(400, 'La cuenta tiene demasiados paréntesis');
    const r = hacer();
    hondo--;
    return r;
  };
  const serie = (ops: readonly string[], dentro: () => Nodo): Nodo => {
    let a = dentro();
    while (ops.includes(p[i] ?? '')) a = { t: 'op', o: p[i++] as '+', a, b: dentro() };
    return a;
  };
  const suma = (): Nodo => serie(['+', '-'], () => serie(['*', '/'], uno));
  const comparacion = (): Nodo => {
    const a = suma();
    return ['<', '<=', '>', '>=', '=', '<>'].includes(p[i] ?? '')
      ? { t: 'op', o: p[i++] as Comparacion, a, b: suma() }
      : a;
  };
  function uno(): Nodo {
    const x = p[i++];
    if (x === undefined) return fail(400, 'La cuenta está a medias');
    if (/^\d/.test(x)) return { t: 'numero', v: Number(x.replace(',', '.')) };
    if (x === '-') return baja(() => ({ t: 'op', o: '-', a: { t: 'numero', v: 0 }, b: uno() }));
    if (x === '(')
      return baja(() => {
        const r = suma();
        pedir(')');
        return r;
      });
    if (Object.hasOwn(FUNCIONES, x)) {
      const f = x as Funcion;
      const [min, max] = FUNCIONES[f];
      pedir('(');
      const args = baja(() => {
        const l = [f === 'si' ? comparacion() : suma()];
        while (p[i] === ';') {
          i++;
          l.push(suma());
        }
        pedir(')');
        return l;
      });
      if (args.length < min || args.length > max)
        fail(
          400,
          f === 'si'
            ? '«si» lleva tres partes: si(condición; si se cumple; si no)'
            : `A «${f}» le sobran o le faltan partes`,
        );
      return { t: 'fn', f, args };
    }
    if (Object.hasOwn(CIFRAS, x)) return { t: 'cifra', c: x as ClaveCifra };
    return fail(400, /^[a-záéíóúñ_]/.test(x) ? `No hay ninguna cifra que se llame «${x}»` : `Sobra «${x}»`);
  }
  const r = suma();
  if (i < p.length) fail(400, `Sobra «${p[i]!}»`);
  return r;
}

/** Las cifras que usa, sin repetir. */
export function cifrasDe(n: Nodo): ClaveCifra[] {
  const l = new Set<ClaveCifra>();
  const ver = (x: Nodo): void => {
    if (x.t === 'cifra') l.add(x.c);
    else if (x.t === 'op') [x.a, x.b].forEach(ver);
    else if (x.t === 'fn') x.args.forEach(ver);
  };
  ver(n);
  return [...l];
}

/** En qué se mide: a qué potencia van las horas y los euros. `suelto`: un número escrito, que vale para lo que sea. */
interface Medida {
  h: number;
  e: number;
  suelto: boolean;
}
const nombreMedida = (m: Medida): string => {
  const parte = (signo: number) =>
    (
      [
        ['€', m.e],
        ['h', m.h],
      ] as const
    )
      .filter(([, n]) => n * signo > 0)
      .map(([u, n]) => u + ({ 1: '', 2: '²', 3: '³' }[Math.abs(n)] ?? `^${String(Math.abs(n))}`))
      .join('·');
  const [arriba, abajo] = [parte(1), parte(-1)];
  return abajo ? `${arriba || '1'}/${abajo}` : arriba;
};

/** Comprueba que no se mezclan horas con euros y dice en qué sale el resultado. */
export function unidadDe(n: Nodo): string {
  const igual = (l: Medida[], que: string): Medida => {
    const de = l.filter((m) => !m.suelto);
    const a = de[0] ?? l[0]!;
    const otra = de.find((m) => m.h !== a.h || m.e !== a.e);
    const dicho = (m: Medida) => nombreMedida(m) || 'un recuento';
    if (otra) fail(400, `No se puede ${que} ${dicho(a)} con ${dicho(otra)}`);
    return a;
  };
  const ver = (x: Nodo): Medida => {
    if (x.t === 'numero') return { h: 0, e: 0, suelto: true };
    if (x.t === 'cifra') {
      const { en } = cifra(x.c);
      return { h: en === 'h' ? 1 : 0, e: en === '€' ? 1 : 0, suelto: false };
    }
    if (x.t === 'fn') {
      const l = x.args.map(ver);
      return igual(x.f === 'si' ? l.slice(1) : l, 'comparar');
    }
    const [a, b] = [ver(x.a), ver(x.b)];
    if (x.o === '*' || x.o === '/') {
      const s = x.o === '*' ? 1 : -1;
      return { h: a.h + s * b.h, e: a.e + s * b.e, suelto: a.suelto && b.suelto };
    }
    return igual([a, b], x.o === '+' ? 'sumar' : x.o === '-' ? 'restar' : 'comparar');
  };
  if (!cifrasDe(n).length) fail(400, 'La cuenta tiene que usar alguna cifra');
  return nombreMedida(ver(n));
}

/** Lo que sale. null: se divide entre cero o falta un dato. */
export function calcular(n: Nodo, v: Valores): number | null {
  const ver = (x: Nodo): number | null => {
    if (x.t === 'numero') return x.v;
    if (x.t === 'cifra') {
      const c = v[x.c];
      return c.cobertura && c.cobertura.de > 0 && c.cobertura.con === 0 ? null : c.valor;
    }
    if (x.t === 'fn') {
      if (x.f === 'si') {
        const si = ver(x.args[0]!);
        return si === null ? null : ver(x.args[si ? 1 : 2]!);
      }
      const l: number[] = [];
      for (const y of x.args) {
        const r = ver(y);
        if (r === null) return null;
        l.push(r);
      }
      return x.f === 'abs' ? Math.abs(l[0]!) : Math[x.f](...l);
    }
    const [a, b] = [ver(x.a), ver(x.b)];
    if (a === null || b === null || (x.o === '/' && b === 0)) return null;
    switch (x.o) {
      case '+':
        return a + b;
      case '-':
        return a - b;
      case '*':
        return a * b;
      case '/':
        return a / b;
      case '<':
        return Number(a < b);
      case '<=':
        return Number(a <= b);
      case '>':
        return Number(a > b);
      case '>=':
        return Number(a >= b);
      case '=':
        return Number(a === b);
      case '<>':
        return Number(a !== b);
    }
  };
  const r = ver(n);
  return r !== null && Number.isFinite(r) ? r : null;
}

/** La cuenta con los nombres de las cifras, para leerla. */
export const legible = (formula: string, porcentaje: boolean): string =>
  formula
    .replace(/[a-z_]+/gi, (x) => {
      const k = x.toLowerCase();
      return Object.hasOwn(CIFRAS, k) ? CIFRAS[k as ClaveCifra].nombre : k;
    })
    .replaceAll('*', '×')
    .replaceAll('/', '÷') + (porcentaje ? ', en tanto por ciento' : '');
