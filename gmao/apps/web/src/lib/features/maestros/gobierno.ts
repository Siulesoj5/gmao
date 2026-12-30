/**
 * Los estados de un código de una tabla maestra y a cuáles se pasa desde cada uno, como en el servidor
 * (`features/maestros/domain/gobierno.ts`). Solo «activo» se ofrece para usarlo.
 */
import type { NombreIcono } from '#lib/features/marco/iconos.ts';
import type { FilaMaestra } from './listas.ts';

export type EstadoMaestro = FilaMaestra['estado'];

export const ESTADO_MAESTRO: Record<EstadoMaestro, { texto: string; tono: string }> = {
  borrador: { texto: 'Borrador', tono: 'gris' },
  pendiente: { texto: 'Pendiente de validar', tono: 'aviso' },
  activo: { texto: 'En uso', tono: 'bien' },
  suspendido: { texto: 'Suspendido', tono: 'gris' },
  obsoleto: { texto: 'Obsoleto', tono: 'alerta' },
  archivado: { texto: 'Archivado', tono: 'gris' },
};

interface Paso {
  estado: EstadoMaestro;
  texto: string;
  icono: NombreIcono;
  /** Pide motivo, que queda en la auditoría. */
  motivo: boolean;
}

/** Lo que se ofrece en el menú de cada fila. Dar de baja y volver a poner en uso van aparte (suspendido ↔ activo). */
const PASOS: Record<EstadoMaestro, readonly Paso[]> = {
  borrador: [
    { estado: 'pendiente', texto: 'Proponer', icono: 'arrow-up-right', motivo: false },
    { estado: 'archivado', texto: 'Archivar', icono: 'archive', motivo: true },
  ],
  pendiente: [
    { estado: 'activo', texto: 'Validar', icono: 'badge-check', motivo: false },
    { estado: 'borrador', texto: 'Devolver a borrador', icono: 'undo-2', motivo: true },
    { estado: 'archivado', texto: 'Rechazar', icono: 'octagon-x', motivo: true },
  ],
  activo: [{ estado: 'obsoleto', texto: 'Dejar obsoleto', icono: 'clock', motivo: true }],
  suspendido: [{ estado: 'obsoleto', texto: 'Dejar obsoleto', icono: 'clock', motivo: true }],
  obsoleto: [
    { estado: 'activo', texto: 'Volver a poner en uso', icono: 'eye', motivo: false },
    { estado: 'archivado', texto: 'Archivar', icono: 'archive', motivo: true },
  ],
  archivado: [],
};

export const pasosDe = (e: EstadoMaestro) => PASOS[e];

/** Las magnitudes de las unidades y su unidad base (SI, BIPM 9.ª ed., 2019), como en el servidor. */
export const DIMENSIONES: Record<string, { nombre: string; base: string | null }> = {
  cantidad: { nombre: 'Cantidad', base: null },
  longitud: { nombre: 'Longitud', base: 'm' },
  masa: { nombre: 'Masa', base: 'kg' },
  volumen: { nombre: 'Volumen', base: 'm³' },
  presion: { nombre: 'Presión', base: 'Pa' },
  temperatura: { nombre: 'Temperatura', base: 'K' },
  velocidad: { nombre: 'Velocidad', base: 'm/s' },
  corriente: { nombre: 'Corriente eléctrica', base: 'A' },
  tension: { nombre: 'Tensión eléctrica', base: 'V' },
  resistencia: { nombre: 'Resistencia eléctrica', base: 'Ω' },
  par: { nombre: 'Par', base: 'N·m' },
  giro: { nombre: 'Velocidad de giro', base: 'rpm' },
  proporcion: { nombre: 'Proporción', base: '1' },
};
