import type { Respuesta } from '#lib/api/client.ts';
import { GRAVEDADES, ORIGENES } from './vista.ts';

export type Pendiente = Respuesta<'/api/calidad'>['pendientes'][number];
export type Dimension = keyof Respuesta<'/api/calidad'>['pareto'];

export const TIPOS: Record<Pendiente['tipo'], { uno: string; varios: string }> = {
  no_conformidad: { uno: 'No conformidad', varios: 'No conformidades' },
  accion: { uno: 'Acción', varios: 'Acciones' },
  proyecto: { uno: 'Proyecto', varios: 'Proyectos' },
  auditoria: { uno: 'Auditoría', varios: 'Auditorías' },
  control: { uno: 'Control', varios: 'Controles' },
  aparato: { uno: 'Aparato de medida', varios: 'Aparatos de medida' },
  proveedor: { uno: 'Proveedor', varios: 'Proveedores' },
  amfe: { uno: 'AMFE', varios: 'AMFE' },
  autoevaluacion: { uno: 'Autoevaluación', varios: 'Autoevaluaciones' },
  riesgo: { uno: 'Riesgo', varios: 'Riesgos' },
  requisito: { uno: 'Requisito', varios: 'Requisitos' },
  certificado: { uno: 'Certificado', varios: 'Certificados' },
  objetivo: { uno: 'Objetivo', varios: 'Objetivos' },
  revision: { uno: 'Revisión por la dirección', varios: 'Revisiones por la dirección' },
};
export const DIMENSIONES: Record<Dimension, string> = {
  origen: 'De dónde salen',
  gravedad: 'Cómo de graves son',
  maquina: 'En qué máquina',
  proveedor: 'De qué proveedor',
  area: 'En qué área',
};

const VACIAS: Record<Dimension, string> = {
  ...{ origen: '', gravedad: 'Sin valorar', maquina: 'Sin máquina', proveedor: 'Sin proveedor', area: 'Sin área' },
};
/** Las barras con su nombre, y lo que no lo dice, dicho así. */
export const conNombre = <T extends { clave: string }>(barras: readonly T[], de: Dimension): T[] =>
  barras.map((b) => ({
    ...b,
    clave:
      (de === 'origen'
        ? ORIGENES[b.clave as keyof typeof ORIGENES]
        : de === 'gravedad' && b.clave
          ? GRAVEDADES[b.clave as keyof typeof GRAVEDADES].nombre
          : b.clave) || VACIAS[de],
  }));

export interface Filtro {
  tipo: Pendiente['tipo'] | '';
  mio: boolean;
  prisa: boolean;
}
export const filtrar = (l: readonly Pendiente[], f: Filtro, yo: number): Pendiente[] =>
  l.filter((x) => (!f.tipo || x.tipo === f.tipo) && (!f.mio || x.responsable_id === yo) && (!f.prisa || x.prisa));
