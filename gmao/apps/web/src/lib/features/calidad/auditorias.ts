import type { Respuesta } from '#lib/api/client.ts';

export type Auditoria = Respuesta<'/api/auditorias-calidad'>[number];
export type FichaAuditoria = Respuesta<'/api/auditorias-calidad/{id}'>;
export type PuntoAuditoria = FichaAuditoria['puntos'][number];
export type ListaAuditoria = Respuesta<'/api/auditorias-calidad/listas'>[number];

export const TIPOS: Record<Auditoria['tipo'], string> = {
  interna: 'Interna, de la propia casa',
  proveedor: 'A un proveedor',
  externa: 'Hecha por alguien de fuera',
};
export const RIESGOS: Record<Auditoria['riesgo'], string> = { bajo: 'Bajo', medio: 'Medio', alto: 'Alto' };
export const ESTADOS_AUDITORIA = {
  planificada: { nombre: 'Prevista', tono: '' },
  en_curso: { nombre: 'Haciéndose', tono: 'aviso' },
  informe: { nombre: 'Informe por aprobar', tono: 'violeta' },
  seguimiento: { nombre: 'Resolviendo lo que salió', tono: 'aviso' },
  cerrada: { nombre: 'Cerrada', tono: 'bien' },
  cancelada: { nombre: 'Cancelada', tono: 'gris' },
} as const;
export const RESULTADOS = {
  conforme: { nombre: 'Está bien', tono: 'bien' },
  no_conformidad: { nombre: 'No conformidad', tono: 'alerta' },
  observacion: { nombre: 'Observación', tono: 'aviso' },
  mejora: { nombre: 'Se puede mejorar', tono: 'violeta' },
  no_aplica: { nombre: 'No aplica', tono: 'gris' },
} as const;
export const PASOS: Record<FichaAuditoria['cambios'][number]['que'], string> = {
  creada: 'Preparada',
  cambiada: 'Cambiada',
  empezada: 'Empezada',
  informe: 'Informe mandado',
  devuelta: 'Informe devuelto',
  aprobada: 'Informe aprobado',
  cerrada: 'Cerrada',
  cancelada: 'Cancelada',
};

/** ¿Tenía que haber empezado ya? */
export const sinEmpezar = (x: Pick<Auditoria, 'estado' | 'fecha'>, hoy: string): boolean =>
  x.estado === 'planificada' && x.fecha < hoy;

/** El programa del año: las de ese año y, si se mira el año en curso, también las de antes que siguen abiertas. */
export const delAnio = <T extends Pick<Auditoria, 'estado' | 'fecha'>>(
  lista: readonly T[],
  anio: string,
  hoy: string,
) =>
  lista.filter(
    (x) =>
      x.fecha.startsWith(anio) ||
      (anio === hoy.slice(0, 4) && x.fecha < anio && x.estado !== 'cerrada' && x.estado !== 'cancelada'),
  );
