import { fail } from '../../../shared/errors.ts';
import { optionalInteger, text } from '../../../shared/http.ts';

/**
 * Análisis de modos de fallo y sus efectos (AMFE), sin base de datos. Sigue la UNE-EN IEC 60812:2018: cada fallo se
 * puntúa por lo grave que es, lo a menudo que pasa y lo difícil que es verlo venir, y se multiplica (NPR, su anexo B).
 *
 * El NPR es un orden, no una medida: 100 no es el doble de malo que 50, y un fallo muy grave que casi nunca pasa da un
 * número bajo. Por eso la gravedad tiene además su propio límite, que no se compensa con nada.
 */
export const EJES = ['gravedad', 'frecuencia', 'deteccion'] as const;
export type Eje = (typeof EJES)[number];
export type Puntos = Record<Eje, number>;
export interface Escala extends Record<Eje, { valor: number; texto: string }[]> {
  limite_npr: number;
  limite_gravedad: number;
}

/** La que trae el programa. La norma no fija los textos ni los límites: son un punto de partida. */
export const DE_ENTRADA: Escala = {
  gravedad: [
    { valor: 1, texto: 'Casi no se nota' },
    { valor: 3, texto: 'Molesta, pero se sigue trabajando' },
    { valor: 5, texto: 'Se para un rato' },
    { valor: 8, texto: 'Se para la producción o se estropean piezas' },
    { valor: 10, texto: 'Puede hacer daño a alguien o incumplir la ley' },
  ],
  frecuencia: [
    { valor: 1, texto: 'Casi nunca: menos de una vez cada 5 años' },
    { valor: 3, texto: 'Una vez cada varios años' },
    { valor: 5, texto: 'Alguna vez al año' },
    { valor: 8, texto: 'Todos los meses' },
    { valor: 10, texto: 'Todas las semanas' },
  ],
  deteccion: [
    { valor: 1, texto: 'Se ve venir siempre' },
    { valor: 3, texto: 'Casi siempre se ve en una revisión' },
    { valor: 5, texto: 'A veces se ve' },
    { valor: 8, texto: 'Casi nunca se ve antes' },
    { valor: 10, texto: 'No hay forma de verlo venir' },
  ],
  limite_npr: 100,
  limite_gravedad: 9,
};

export const npr = (p: Puntos): number => p.gravedad * p.frecuencia * p.deteccion;
/** ¿Hay que hacer algo, o decir por qué no? */
export const pasa = (p: Puntos, e: Escala): boolean => npr(p) >= e.limite_npr || p.gravedad >= e.limite_gravedad;

export type Situacion = 'bien' | 'sin_decidir' | 'con_accion' | 'por_revalorar' | 'aceptada';
export interface FilaPara extends Puntos {
  aceptado: string;
  /** Cuándo se puntuó por última vez. */
  valorada: string;
  acciones: readonly { estado: string; hecha: string | null }[];
}
/** Cómo está un fallo. Una acción hecha no baja la nota sola: hay que volver a mirarlo. */
export function situacion(f: FilaPara, e: Escala): Situacion {
  if (f.acciones.some((a) => a.estado === 'hecha' && a.hecha !== null && a.hecha >= f.valorada)) return 'por_revalorar';
  if (!pasa(f, e)) return 'bien';
  if (f.acciones.some((a) => a.estado === 'pendiente' || a.estado === 'en_curso')) return 'con_accion';
  return f.aceptado ? 'aceptada' : 'sin_decidir';
}

/** Lo que falta para aprobarlo, en palabras. */
export function falta(situaciones: readonly Situacion[]): string[] {
  const cuantos = (s: Situacion) => situaciones.filter((x) => x === s).length;
  const n = cuantos('sin_decidir');
  const r = cuantos('por_revalorar');
  return [
    !situaciones.length && 'apuntar algún fallo',
    n > 0 && `decidir qué se hace con ${n} ${n === 1 ? 'fallo' : 'fallos'}`,
    r > 0 && `volver a puntuar ${r} ${r === 1 ? 'fallo' : 'fallos'}, con la acción ya hecha`,
  ].filter((x) => x !== false);
}

export function leerPuntos(b: Partial<Record<Eje, unknown>>, e: Escala): Puntos {
  const uno = (k: Eje, nombre: string) => {
    const v = b[k];
    return e[k].some((n) => n.valor === v) ? (v as number) : fail(400, `Elige ${nombre} de la lista`);
  };
  return {
    gravedad: uno('gravedad', 'cómo de grave es'),
    frecuencia: uno('frecuencia', 'cada cuánto pasa'),
    deteccion: uno('deteccion', 'si se ve venir'),
  };
}

export function leerEscala(b: Record<string, unknown>): Escala {
  const eje = (k: Eje) => {
    const l = Array.isArray(b[k]) ? (b[k] as Record<string, unknown>[]) : [];
    if (l.length < 2 || l.length > 10) fail(400, 'Cada lista lleva de 2 a 10 niveles');
    const niveles = l.map((x) => ({
      valor: optionalInteger(x?.valor, 'Puntos', 1, 10) ?? fail(400, 'Faltan los puntos de un nivel'),
      texto: text(x.texto, 'qué significa cada nivel', 200),
    }));
    if (niveles.some((x, i) => i > 0 && x.valor <= niveles[i - 1]!.valor))
      fail(400, 'Los puntos tienen que ir de menos a más, sin repetirse');
    return niveles;
  };
  return {
    ...{ gravedad: eje('gravedad'), frecuencia: eje('frecuencia'), deteccion: eje('deteccion') },
    limite_npr: optionalInteger(b.limite_npr, 'Límite', 1, 1000) ?? fail(400, 'Falta el límite'),
    limite_gravedad:
      optionalInteger(b.limite_gravedad, 'Límite de gravedad', 1, 10) ?? fail(400, 'Falta el límite de gravedad'),
  };
}
