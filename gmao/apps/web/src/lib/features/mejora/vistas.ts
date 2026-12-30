/**
 * Gestión de calidad: nombres, grupos y cuentas de los análisis de causa raíz, las acciones de mejora y el buzón de
 * sugerencias, y la geometría del diagrama de causa y efecto (Ishikawa).
 */
import { diaMes } from '#lib/features/almacen/vistas.ts';
import type { NombreIcono } from '#lib/features/marco/iconos.ts';
import type { Categoria, EstadoSugerencia } from '#lib/features/sugerencias/etiquetas.ts';

/** Las 6 M del diagrama de Ishikawa (K. Ishikawa, «Guide to Quality Control», 1968): arriba tres y abajo tres. */
export const SEIS_M = {
  mano_obra: 'Mano de obra',
  metodo: 'Método',
  maquina: 'Máquina',
  material: 'Material',
  medicion: 'Medición',
  medio_ambiente: 'Medio ambiente',
} as const;
export type M = keyof typeof SEIS_M;

export const ESTADOS_ACCION = {
  pendiente: 'Pendiente',
  en_curso: 'En curso',
  hecha: 'Hecha',
  descartada: 'Descartada',
} as const;
export type EstadoAccion = keyof typeof ESTADOS_ACCION;

export const TONO_ACCION: Record<EstadoAccion, string> = {
  pendiente: 'gris',
  en_curso: 'aviso',
  hecha: 'bien',
  descartada: 'gris',
};

/** Las pestañas de la sección, con su página. */
export const PESTANAS_CALIDAD = [
  { valor: 'panel', nombre: 'Pendiente', icono: 'list-checks' },
  { valor: 'no_conformidades', nombre: 'No conformidades', icono: 'circle-alert' },
  { valor: 'controles', nombre: 'Controles', icono: 'ruler' },
  { valor: 'auditorias', nombre: 'Auditorías', icono: 'shield-check' },
  { valor: 'instrumentos', nombre: 'Aparatos de medida', icono: 'gauge' },
  { valor: 'amfe', nombre: 'Qué puede fallar', icono: 'octagon-x' },
  { valor: 'causa', nombre: 'Causa raíz y mejora', icono: 'search-check' },
  { valor: 'proyectos', nombre: 'Proyectos', icono: 'target' },
  { valor: 'acciones', nombre: 'Acciones', icono: 'list-checks' },
  { valor: 'sistema', nombre: 'Procesos y riesgos', icono: 'network' },
  { valor: 'autoevaluacion', nombre: 'Autoevaluación', icono: 'award' },
  { valor: 'sugerencias', nombre: 'Buzón de sugerencias', icono: 'lightbulb' },
] as const satisfies readonly { valor: string; nombre: string; icono: NombreIcono }[];
export type PestanaCalidad = (typeof PESTANAS_CALIDAD)[number]['valor'];

// Acciones.

interface AccionParaGrupo {
  estado: EstadoAccion;
  eficacia: '' | 'eficaz' | 'no_eficaz';
  fecha_limite: string | null;
}

export const GRUPOS_ACCION = [
  { clave: 'vencida', nombre: 'Vencidas', tono: 'alerta' },
  { clave: 'abierta', nombre: 'Pendientes y en curso', tono: '' },
  { clave: 'por_valorar', nombre: 'Hechas, falta saber si funcionan', tono: 'violeta' },
  { clave: 'valorada', nombre: 'Valoradas', tono: 'bien' },
  { clave: 'descartada', nombre: 'Descartadas', tono: 'gris' },
] as const;
export type GrupoAccion = (typeof GRUPOS_ACCION)[number]['clave'];

/** Vencida si sigue abierta y pasó la fecha límite (el mismo día aún no); hecha y sin valorar, por valorar. */
export function grupoAccion(a: AccionParaGrupo, hoy: string): GrupoAccion {
  if (a.estado === 'descartada') return 'descartada';
  if (a.estado === 'hecha') return a.eficacia ? 'valorada' : 'por_valorar';
  return a.fecha_limite !== null && a.fecha_limite < hoy ? 'vencida' : 'abierta';
}

/** Las acciones en sus grupos, cada uno ordenado por fecha límite (las que no tienen, al final). */
export function porGrupoAccion<T extends AccionParaGrupo>(lista: readonly T[], hoy: string) {
  const fecha = (a: T) => a.fecha_limite ?? '9999';
  return GRUPOS_ACCION.map((g) => ({
    ...g,
    elementos: lista.filter((a) => grupoAccion(a, hoy) === g.clave).sort((a, b) => fecha(a).localeCompare(fecha(b))),
  }));
}

/** De las hechas este año y ya valoradas, cuántas han evitado que se repita la avería. */
export function eficaciaDelAnio(lista: readonly (AccionParaGrupo & { hecha: string | null })[], anio: number) {
  const valoradas = lista.filter((a) => a.estado === 'hecha' && a.eficacia && a.hecha?.startsWith(String(anio)));
  return { eficaces: valoradas.filter((a) => a.eficacia === 'eficaz').length, valoradas: valoradas.length };
}

// Análisis.

/** Cuántas acciones del análisis están cerradas (hechas o descartadas) de todas las que tiene. */
export function progresoAnalisis(a: { acciones: number; acciones_abiertas: number }) {
  const cerradas = a.acciones - a.acciones_abiertas;
  return { cerradas, total: a.acciones, fraccion: a.acciones ? cerradas / a.acciones : 0 };
}

export const NOMBRE_METODO = { '5porques': '5 porqués', ishikawa: 'Causa y efecto' } as const;

// Sugerencias.

/** Las columnas del Kanban; las rechazadas no tienen columna y se enseñan solo si se piden. */
export const COLUMNAS_SUGERENCIA = [
  { clave: 'nueva', nombre: 'Nueva', tono: 'gris' },
  { clave: 'en_estudio', nombre: 'En estudio', tono: 'aviso' },
  { clave: 'aceptada', nombre: 'Aceptada', tono: '' },
  { clave: 'hecha', nombre: 'Hecha', tono: 'bien' },
  { clave: 'rechazada', nombre: 'Rechazada', tono: 'alerta' },
] as const satisfies readonly { clave: EstadoSugerencia; nombre: string; tono: string }[];

export const TONO_CATEGORIA: Record<Categoria, string> = {
  seguridad: 'alerta',
  mejora: '',
  calidad: 'violeta',
  medio_ambiente: 'bien',
  otra: 'gris',
};

// Diagrama de causa y efecto.

/** Medidas del dibujo (en unidades del viewBox) y cuántas causas caben en cada espina. */
export const ISHIKAWA = {
  ancho: 1000,
  alto: 500,
  espina: 250,
  arriba: 50,
  abajo: 450,
  inclinacion: 100,
  primera: 180,
  separacion: 230,
  causasPorEspina: 4,
  letras: 34,
} as const;

export interface EspinaIshikawa {
  m: M;
  nombre: string;
  arriba: boolean;
  /** Dónde está el nombre (el extremo libre de la espina). */
  x: number;
  y: number;
  /** Dónde se junta con la espina central. */
  xUnion: number;
  causas: { texto: string; completo: string; x: number; y: number }[];
  /** Las que no caben. */
  mas: number;
}

/** Recorta un texto largo por la última palabra que cabe y le pone puntos suspensivos. */
export function recortar(texto: string, letras: number): string {
  if (texto.length <= letras) return texto;
  const corte = texto.slice(0, letras - 1);
  const espacio = corte.lastIndexOf(' ');
  return `${(espacio > letras / 2 ? corte.slice(0, espacio) : corte).trimEnd()}…`;
}

/**
 * Las seis espinas: las tres primeras M arriba y las otras tres abajo, en columnas separadas lo mismo, inclinadas
 * hacia la cabeza (el efecto, a la derecha). Las causas se reparten a lo largo de la espina a partes iguales: la k-ésima
 * de n, a (k + 1)/(n + 1) del camino entre el nombre y la unión.
 */
export function espinasIshikawa(causas: Record<M, readonly string[]>): EspinaIshikawa[] {
  const g = ISHIKAWA;
  return (Object.keys(SEIS_M) as M[]).map((m, i) => {
    const arriba = i < 3;
    const x = g.primera + (i % 3) * g.separacion;
    const y = arriba ? g.arriba : g.abajo;
    const todas = causas[m] ?? [];
    const vistas = todas.slice(0, g.causasPorEspina);
    return {
      m,
      nombre: SEIS_M[m],
      arriba,
      x,
      y,
      xUnion: x + g.inclinacion,
      causas: vistas.map((c, k) => {
        const t = (k + 1) / (vistas.length + 1);
        return { texto: recortar(c, g.letras), completo: c, x: x + t * g.inclinacion, y: y + t * (g.espina - y) };
      }),
      mas: todas.length - vistas.length,
    };
  });
}

/** Hace cuánto, en días: hoy, ayer, hace N días hasta un mes y, desde ahí, la fecha («12 nov»). */
export function haceCuanto(f: string, hoy: string): string {
  const dias = Math.round((Date.parse(`${hoy}T12:00:00Z`) - Date.parse(`${f.slice(0, 10)}T12:00:00Z`)) / 86_400_000);
  if (dias <= 0) return 'hoy';
  if (dias === 1) return 'ayer';
  if (dias < 31) return `hace ${dias} días`;
  return diaMes(f);
}

/** Las máquinas que salen en algún análisis o avería repetida, por su nombre, para el filtro de máquina. */
export function maquinasDe(
  analisis: readonly { activo_id: number | null; activo_codigo: string | null; activo_nombre: string | null }[],
  candidatos: readonly { activo_id: number; activo_codigo: string; activo_nombre: string }[],
): [number, string][] {
  const m = new Map<number, string>();
  for (const a of analisis) if (a.activo_id) m.set(a.activo_id, `${a.activo_codigo} · ${a.activo_nombre}`);
  for (const c of candidatos) m.set(c.activo_id, `${c.activo_codigo} · ${c.activo_nombre}`);
  return [...m].sort((a, b) => a[1].localeCompare(b[1]));
}

/** ¿La acción es de un análisis de esa máquina? Las sueltas no son de ninguna. */
export function accionDeMaquina(
  analisis_id: number | null,
  analisis: readonly { id: number; activo_id: number | null }[],
  maquina: number,
): boolean {
  return analisis_id !== null && analisis.some((a) => a.id === analisis_id && a.activo_id === maquina);
}

/** «Subunidad › Elemento» del servidor: el elemento, que es lo que se lee primero, y dónde está. */
export function partesElemento(e: string): { nombre: string; donde: string } {
  const partes = e.split(' › ');
  return { nombre: partes.at(-1) ?? e, donde: partes.slice(0, -1).join(' › ') };
}
