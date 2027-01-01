import type { Respuesta } from '#lib/api/client.ts';
import { numero } from '#lib/ui/formato.ts';

export type Servicios = Respuesta<'/api/ordenes/{id}/servicios'>;
export type Oferta = NonNullable<Servicios['ofertas']>[number];
export type Reclamacion = Servicios['reclamaciones'][number];
export type Visita = Servicios['visitas'][number];
type Medida = NonNullable<Servicios['tiempos']>['llegada'];

export const ESTADOS_OFERTA: Record<Oferta['estado'], { nombre: string; tono: string }> = {
  pedida: { nombre: 'Esperando', tono: 'gris' },
  recibida: { nombre: 'Recibida', tono: '' },
  elegida: { nombre: 'Elegida', tono: 'bien' },
  sustituida: { nombre: 'Sustituida', tono: 'gris' },
  no_recibida: { nombre: 'No llegó', tono: 'gris' },
};

export const PIDE = { reparacion: 'Que lo reparen', sustitucion: 'Que lo cambien', abono: 'Que devuelvan dinero' };

export const ESTADOS_RECLAMACION: Record<Reclamacion['estado'], { nombre: string; tono: string }> = {
  enviada: { nombre: 'Sin contestar', tono: 'aviso' },
  aceptada: { nombre: 'Aceptada', tono: 'bien' },
  parcial: { nombre: 'Aceptada en parte', tono: 'aviso' },
  rechazada: { nombre: 'Rechazada', tono: 'alerta' },
  resuelta: { nombre: 'Resuelta', tono: 'bien' },
  retirada: { nombre: 'Retirada', tono: 'gris' },
};

/** «3,5 h de 8 h pactadas», o «3,5 h» si no hay nada pactado. */
export const cuanto = (m: Medida): string =>
  `${numero(m.cuentan, 1)} h${m.pactadas === null ? '' : ` de ${numero(m.pactadas, 1)} h pactadas`}`;

/** Lo mismo que hace falta en el servidor: elegir pide explicarlo si no salta a la vista. */
export const pideMotivo = (x: Oferta, todas: readonly Oferta[]): boolean => {
  const recibidas = todas.filter((o) => o.estado === 'recibida' || o.estado === 'elegida');
  return recibidas.length < 2 || x.excluye !== '' || recibidas.some((o) => (o.importe ?? 0) < (x.importe ?? 0));
};

/** Día y hora de aquí («2026-12-30», «14:05») a un momento en UTC. Null si falta el día o la hora. */
export const aMomento = (dia: string, hora: string): string | null =>
  dia && hora ? new Date(`${dia}T${hora}`).toISOString() : null;

/** Un momento guardado en UTC, como día y hora de aquí. */
export function deMomento(s: string | null): { dia: string; hora: string } {
  if (!s) return { dia: '', hora: '' };
  const d = new Date(`${s.replace(' ', 'T')}Z`);
  const p = (n: number) => String(n).padStart(2, '0');
  return {
    dia: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`,
    hora: `${p(d.getHours())}:${p(d.getMinutes())}`,
  };
}

export const ESTADOS_VISITA: Record<Visita['estado'], { nombre: string; tono: string }> = {
  propuesta: { nombre: 'Sin confirmar', tono: 'aviso' },
  confirmada: { nombre: 'Confirmada', tono: 'bien' },
  hecha: { nombre: 'Vino', tono: 'gris' },
  no_vino: { nombre: 'No vino', tono: 'alerta' },
  anulada: { nombre: 'Anulada', tono: 'gris' },
};

export const AVISOS_VISITA: Record<Visita['avisos'][number], string> = {
  homologacion: 'Ese día el proveedor ya no estará homologado',
  ausente: 'Quien le recibe no está ese día',
  papeles: 'Ese día al proveedor le falta algún papel obligatorio',
  personas: 'Alguien de los que vienen no está en regla',
};

export const RESULTADOS: Record<Servicios['recepciones'][number]['resultado'], { nombre: string; tono: string }> = {
  todo: { nombre: 'Aceptado', tono: 'bien' },
  parte: { nombre: 'Aceptado en parte', tono: 'aviso' },
  rechazado: { nombre: 'Rechazado', tono: 'alerta' },
};

export type MaterialProveedor = Servicios['materiales'][number];
type Que = MaterialProveedor['que'];
type Motivo = 'incluido' | 'aparte' | 'reparar' | 'garantia' | 'prestado' | 'residuo' | 'devolucion';
/** Qué pasa con lo que trae o se lleva, y por qué puede ser. Lo mismo que admite el servidor. */
export const QUE_PASA: Record<Que, { nombre: string; motivos: Motivo[]; vuelve: boolean }> = {
  pone: { nombre: 'Lo pone y se queda', motivos: ['incluido', 'aparte'], vuelve: false },
  se_lleva: { nombre: 'Se lleva algo nuestro', motivos: ['reparar', 'garantia', 'prestado'], vuelve: true },
  deja: { nombre: 'Deja aquí algo suyo', motivos: ['prestado'], vuelve: true },
  retira: { nombre: 'Lo retira y no vuelve', motivos: ['residuo', 'devolucion'], vuelve: false },
};
export const MOTIVOS: Record<Motivo, string> = {
  incluido: 'Incluido en el trabajo',
  aparte: 'Se paga aparte',
  reparar: 'Para repararlo',
  garantia: 'Por garantía',
  prestado: 'Prestado',
  residuo: 'Como residuo',
  devolucion: 'Porque es suyo o se le devuelve',
};

type Pendiente = Respuesta<'/api/externos/pendientes'>[number];
export const PENDIENTES: Record<Pendiente['clase'], string> = {
  visita: 'Viene',
  visita_sin: 'Viene y no lo ha confirmado',
  visita_pasada: 'Falta decir si vino',
  por_aceptar: 'Falta aceptar su trabajo',
  por_arreglar: 'Tiene algo por arreglar',
  por_recoger: 'Tiene que recoger lo suyo',
  por_volver: 'Tiene que devolver lo nuestro',
  reclamacion: 'No ha contestado la reclamación',
  oferta: 'No ha mandado la oferta',
  papel: 'Le caduca un papel',
  contrato: 'Se acaba el contrato o la garantía',
};
