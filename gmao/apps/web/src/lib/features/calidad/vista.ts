import type { Respuesta } from '#lib/api/client.ts';
import { fecha } from '#lib/ui/formato.ts';

export type NoConformidad = Respuesta<'/api/no-conformidades'>[number];
export type Ficha = Respuesta<'/api/no-conformidades/{id}'>;
export type Accion = Ficha['acciones'][number];

export const ORIGENES: Record<NoConformidad['origen'], string> = {
  trabajo: 'Un trabajo',
  recepcion: 'Material recibido',
  proveedor: 'Un proveedor',
  medicion: 'Una medida',
  auditoria: 'Una auditoría',
  cliente: 'Un cliente',
  otro: 'Otra cosa',
};
export const GRAVEDADES = {
  menor: { nombre: 'Menor', tono: 'gris' },
  mayor: { nombre: 'Mayor', tono: 'aviso' },
  critica: { nombre: 'Crítica', tono: 'alerta' },
} as const;
/** De dónde sale la fecha para cerrarla. */
export const FECHAS = { casa: 'De la casa', contrato: 'De un contrato', ley: 'De una ley' } as const;
export type Tipo = Respuesta<'/api/tipos-no-conformidad'>[number];
/** Los tipos que se pueden poner hoy, con las reglas que valen hoy. */
export const tiposDeHoy = (l: readonly Tipo[]) =>
  l.flatMap((t) => {
    const v = t.activo && t.versiones.find((x) => x.numero === t.vigente);
    return v ? [{ ...v, id: t.id }] : [];
  });
/** Los datos que cada organización añade a sus no conformidades. */
export type Campo = Respuesta<'/api/campos-calidad'>[number];
export const camposDelTipo = (l: readonly Campo[], tipo: number): Campo[] =>
  l.filter((k) => !k.retirado && (k.tipo_id === null || k.tipo_id === tipo));
/** Lo rellenado, como se lee. */
export const valorVisible = ({ clase, valor }: Ficha['datos'][number]): string => {
  if (!valor) return '';
  if (clase === 'si_no') return valor === 'si' ? 'Sí' : 'No';
  return clase === 'fecha' ? fecha(valor) : valor;
};
/** «Menor 30 días · Crítica 2 días», o nada si no lleva plazos. */
export const plazosDe = (v: Record<`dias_${keyof typeof GRAVEDADES}`, number | null>): string =>
  (Object.keys(GRAVEDADES) as (keyof typeof GRAVEDADES)[])
    .flatMap((g) => {
      const d = v[`dias_${g}`];
      return d === null ? [] : `${GRAVEDADES[g].nombre}, ${d} ${d === 1 ? 'día' : 'días'}`;
    })
    .join(' · ');
export const ESTADOS = {
  abierta: { nombre: 'Abierta', tono: '' },
  cerrada: { nombre: 'Cerrada', tono: 'bien' },
  duplicada: { nombre: 'Repetida', tono: 'gris' },
} as const;
export const DISPOSICIONES = {
  correccion: 'Se corrige',
  retrabajo: 'Se vuelve a hacer',
  devolucion: 'Se devuelve',
  desecho: 'Se tira',
  concesion: 'Se acepta así',
} as const;
export const IMPACTOS = {
  seguridad: 'Seguridad',
  ambiente: 'Ambiente',
  produccion: 'Producción',
  coste: 'Coste',
  calidad: 'Calidad',
} as const;
export const CUANTO = { no: 'No', poco: 'Poco', mucho: 'Mucho' } as const;
/** «Seguridad: mucho · Coste: poco», y lo que nadie ha valorado, aparte. */
export function perjuicio(x: Pick<Ficha, `impacto_${keyof typeof IMPACTOS}`>): string | null {
  const todos = Object.entries(IMPACTOS).map(([k, n]) => [n, x[`impacto_${k as keyof typeof IMPACTOS}`]] as const);
  const dichos = todos.flatMap(([n, v]) => (v ? `${n}: ${CUANTO[v].toLowerCase()}` : []));
  const faltan = todos.flatMap(([n, v]) => (v ? [] : n.toLowerCase()));
  if (!dichos.length) return null;
  return [...dichos, ...(faltan.length ? [`sin valorar: ${faltan.join(', ')}`] : [])].join(' · ');
}
export const TIPOS_ALCANCE = {
  maquina: 'Una máquina',
  orden: 'Una orden',
  aparato: 'Un aparato de medida',
  lote: 'Un lote u otra cosa',
  relacionada: 'Otra no conformidad',
} as const;
export const RELACIONES = { repetida: 'Repetida de esta', relacionada: 'Enlazada', parecida: 'Parecida' } as const;
export const QUE: Record<Ficha['cambios'][number]['que'], string> = {
  creada: 'Apuntada',
  cambiada: 'Cambiada',
  cerrada: 'Cerrada',
  reabierta: 'Abierta otra vez',
  duplicada: 'Marcada como repetida',
};

/** ¿Tenía que estar cerrada ya? */
export const tarde = (x: Pick<NoConformidad, 'estado' | 'fecha_objetivo'>, hoy: string): boolean =>
  x.estado === 'abierta' && x.fecha_objetivo !== null && x.fecha_objetivo < hoy;
export type Peticion = Ficha['peticiones'][number];
/** Lo que se puede pedir, a quién le llega y qué escribir. */
export const PETICIONES: Record<Peticion['clase'], { nombre: string; quien: string; ejemplo: string }> = {
  parar: { nombre: 'Parar la máquina', quien: 'quien lleva las máquinas', ejemplo: 'No usarla hasta medir el husillo' },
  apartar: { nombre: 'Apartar el material', quien: 'quien lleva el almacén', ejemplo: 'Lote 2407, los 12 que quedan' },
  orden: { nombre: 'Hacer una orden de trabajo', quien: 'quien planifica', ejemplo: 'Ajustar el husillo' },
  procedimiento: {
    ...{ nombre: 'Revisar un procedimiento', quien: 'quien lleva los documentos' },
    ejemplo: 'Añadir la comprobación de la medida al final',
  },
  formacion: { nombre: 'Dar una formación', quien: 'quien planifica', ejemplo: 'Uso del micrómetro, turno de noche' },
  compra: { nombre: 'Comprar algo', quien: 'quien lleva el almacén', ejemplo: 'Un micrómetro de 25 a 50 mm' },
  plan: {
    nombre: 'Revisar un plan de mantenimiento',
    quien: 'quien lleva el preventivo',
    ejemplo: 'Engrasar cada mes',
  },
};
export const ESTADOS_PETICION: Record<Peticion['estado'], { nombre: string; tono: string }> = {
  pendiente: { nombre: 'Sin contestar', tono: 'aviso' },
  hecha: { nombre: 'Hecho', tono: 'bien' },
  rechazada: { nombre: 'No se hace', tono: 'alerta' },
  retirada: { nombre: 'Ya no se pide', tono: 'gris' },
};
export type Reclamacion = Ficha['reclamaciones'][number];
export const ESTADOS_RECLAMACION: Record<Reclamacion['estado'], { nombre: string; tono: string }> = {
  pendiente: { nombre: 'Sin contestar', tono: 'aviso' },
  aceptada: { nombre: 'Aceptada', tono: 'bien' },
  parcial: { nombre: 'Aceptada en parte', tono: 'bien' },
  rechazada: { nombre: 'Rechazada', tono: 'alerta' },
  retirada: { nombre: 'Retirada', tono: 'gris' },
};
