import type { paths } from '@gmao/contracts';
import type { Respuesta } from '#lib/api/client.ts';
import { numero } from '#lib/ui/formato.ts';

export type Control = Respuesta<'/api/controles'>[number];
export type FichaControl = Respuesta<'/api/controles/{id}'>;
export type PlanControl = Respuesta<'/api/controles/planes'>[number];
export type VersionControl = PlanControl['versiones'][number];
export type Caracteristica = VersionControl['caracteristicas'][number];
export type MedidaControl = FichaControl['medidas'][number];

export const ESTADOS_CONTROL = {
  abierto: { nombre: 'Midiendo', tono: '' },
  por_decidir: { nombre: 'Por decidir', tono: 'violeta' },
  decidido: { nombre: 'Decidido', tono: 'bien' },
  anulado: { nombre: 'Anulado', tono: 'gris' },
} as const;
export const RESULTADOS_CONTROL = {
  conforme: { nombre: 'Bien', tono: 'bien' },
  no_conforme: { nombre: 'Mal', tono: 'alerta' },
  indeterminado: { nombre: 'No está claro', tono: 'aviso' },
} as const;
export const DECISIONES_CONTROL = {
  aceptado: { nombre: 'Se acepta', tono: 'bien' },
  parcial: { nombre: 'Se acepta una parte', tono: 'aviso' },
  concesion: { nombre: 'Se acepta así', tono: 'aviso' },
  rechazado: { nombre: 'No se acepta', tono: 'alerta' },
} as const;
export const TIPOS_CARACTERISTICA: Record<Caracteristica['tipo'], string> = {
  numero: 'Una medida',
  si_no: 'Sí o no',
  lista: 'Una respuesta de una lista',
  texto: 'Un texto',
};
export const TIPOS_ORDEN = { correctiva: 'Averías', preventiva: 'Preventivo', mejora: 'Mejoras' } as const;

/** Cómo va un control, en una chapa: si ya está decidido, lo que se decidió. */
export const comoVa = (x: Pick<Control, 'estado' | 'decision'>): { nombre: string; tono: string } =>
  x.estado === 'decidido' && x.decision ? DECISIONES_CONTROL[x.decision] : ESTADOS_CONTROL[x.estado];

/** Lo que se pide: «de 39,984 a 40 mm», «más de 5 bar», «Sí». */
export function loQueSePide(
  c: Pick<Caracteristica, 'tipo' | 'min' | 'max' | 'min_incluido' | 'max_incluido' | 'unidad' | 'buenas'>,
): string {
  if (c.tipo === 'si_no') return 'Sí';
  if (c.tipo === 'texto') return '';
  if (c.tipo === 'lista') return c.buenas.join(' o ');
  const u = c.unidad ? ` ${c.unidad}` : '';
  // Los límites salen con todas sus cifras: redondearlos cambiaría lo que se pide.
  const n = (x: number) => x.toLocaleString('es-ES', { maximumFractionDigits: 12 });
  if (c.min !== null && c.max !== null)
    return `${c.min_incluido ? 'de' : 'más de'} ${n(c.min)} ${c.max_incluido ? 'a' : 'a menos de'} ${n(c.max)}${u}`;
  if (c.min !== null) return `${c.min_incluido ? 'desde' : 'más de'} ${n(c.min)}${u}`;
  return `${c.max_incluido ? 'hasta' : 'menos de'} ${n(c.max!)}${u}`;
}

/** Lo medido, como se lee. */
export function loMedido(
  c: Pick<Caracteristica, 'tipo' | 'unidad'>,
  m: Pick<MedidaControl, 'valor' | 'texto' | 'incertidumbre'>,
): string {
  if (m.valor === null) return c.tipo === 'lista' || c.tipo === 'texto' ? m.texto : `Sin medir: ${m.texto}`;
  if (c.tipo === 'si_no') return m.valor === 1 ? 'Sí' : 'No';
  const n = (x: number) => x.toLocaleString('es-ES', { maximumFractionDigits: 12 });
  return `${n(m.valor)}${m.incertidumbre === null ? '' : ` ± ${n(m.incertidumbre)}`}${c.unidad ? ` ${c.unidad}` : ''}`;
}

/** Cuántas se miran, en una frase. */
export function cuantasSeMiran(m: VersionControl['muestreo']): string {
  if (m.modo === 'todo') return 'Se miran todas';
  const que = m.cuenta === 'fallos' ? 'fallos' : 'mal';
  const una = (f: (typeof m.filas)[number]) =>
    `${f.n}` +
    (f.mas.length
      ? `: ${f.ac ? `hasta ${f.ac} ${que}` : `sin ${m.cuenta === 'fallos' ? 'fallos' : 'ninguna mal'}`} se acepta y con ${f.re} o más, no. Si no, ` +
        f.mas
          .map((e, i) =>
            i < f.mas.length - 1
              ? `otras ${e.n}, hasta ${e.ac} o desde ${e.re} en total; si no, `
              : `otras ${e.n}, y se admiten ${e.ac} en total`,
          )
          .join('')
      : f.ac
        ? ` y se admiten ${f.ac} ${que}`
        : m.cuenta === 'fallos'
          ? ' y no se admite ningún fallo'
          : ' y no se admite ninguna mal');
  if (m.modo === 'fija') return `Se miran ${una(m.filas[0]!)}`;
  return m.filas
    .map((f, i) => {
      const cuando = f.hasta === null ? (i ? 'si hay más' : 'siempre') : `si hay hasta ${numero(f.hasta)}`;
      return `${i ? cuando : cuando[0]!.toUpperCase() + cuando.slice(1)} se miran ${una(f)}`;
    })
    .join('; ');
}

/** De qué norma salen los números, si salen de una. */
export const segunNorma = (n: VersionControl['muestreo']['norma']): string =>
  n
    ? [n.nombre, n.nivel && `nivel ${n.nivel}`, n.severidad, n.aql !== null && `AQL ${numero(n.aql)}`]
        .filter(Boolean)
        .join(', ')
    : '';

/** A qué se aplica un plan de control. */
export function paraQue(p: PlanControl): string {
  if (p.para === 'recepcion') return p.repuesto ? `Lo que llega de ${p.repuesto}` : 'Todo lo que llega por revisar';
  const donde = p.activo ?? p.clase ?? 'todas las máquinas';
  return `${p.tipo_orden ? TIPOS_ORDEN[p.tipo_orden] : 'Trabajos'} en ${donde}`;
}

// El formulario del plan.

type Nueva =
  paths['/api/controles/planes']['post']['requestBody']['content']['application/json']['caracteristicas'][number];
/** Una fila del formulario: las respuestas de una lista se escriben separadas por comas. */
export interface FilaCaracteristica {
  nombre: string;
  tipo: Caracteristica['tipo'];
  critica: boolean;
  metodo: string;
  magnitud: string;
  unidad: string;
  min: number | null;
  max: number | null;
  min_incluido: boolean;
  max_incluido: boolean;
  regla: Caracteristica['regla'];
  exige_aparato: boolean;
  opciones: string;
  buenas: string;
}
export const filaVacia = (): FilaCaracteristica => ({
  ...{ nombre: '', tipo: 'numero', critica: false, metodo: '', magnitud: '', unidad: '', min: null, max: null },
  ...{ min_incluido: true, max_incluido: true, regla: 'simple', exige_aparato: false, opciones: '', buenas: '' },
});
export const aFila = (c: Caracteristica): FilaCaracteristica => ({
  ...{ nombre: c.nombre, tipo: c.tipo, critica: c.critica, metodo: c.metodo, magnitud: c.magnitud ?? '' },
  ...{ unidad: c.unidad, min: c.min, max: c.max, min_incluido: c.min_incluido, max_incluido: c.max_incluido },
  ...{ regla: c.regla, exige_aparato: c.exige_aparato, opciones: c.opciones.join(', '), buenas: c.buenas.join(', ') },
});
const separar = (t: string) =>
  t
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
export const deFila = (f: FilaCaracteristica): Nueva => ({
  ...f,
  magnitud: f.magnitud || null,
  opciones: separar(f.opciones),
  buenas: separar(f.buenas),
});
