import type { Respuesta } from '#lib/api/client.ts';
import { fecha, numero } from '#lib/ui/formato.ts';

/** Herramientas, EPI y aparatos que tiene cada persona. */
export type Ficha = Respuesta<'/api/entregas/mias'>;
export type Entrega = Ficha['entregas'][number];
export type Que = Entrega['sucesos'][number]['que'];
export type Persona = Respuesta<'/api/entregas'>[number];
export type Dotacion = Respuesta<'/api/entregas/dotaciones'>[number];

export const MODOS = {
  suyo: { nombre: 'Es para que lo tenga', corto: 'Lo tiene' },
  prestamo: { nombre: 'Prestado, tiene que volver', corto: 'Prestado' },
  gasto: { nombre: 'Se gasta, no vuelve', corto: 'Para gastar' },
} as const;

/** Lo que se puede apuntar de algo que alguien tiene, y cómo se cuenta después. */
export const SUCESOS: Record<Que, { accion: string; hecho: string }> = {
  devuelve: { accion: 'Lo devuelve bien', hecho: 'Devuelto' },
  danado: { accion: 'Lo devuelve estropeado', hecho: 'Devuelto estropeado' },
  perdido: { accion: 'Lo ha perdido', hecho: 'Perdido' },
  desechado: { accion: 'Se tira, ya no vale', hecho: 'Desechado' },
  pasa: { accion: 'Se lo pasa a otra persona', hecho: 'Pasado a otra persona' },
  amplia: { accion: 'Se lo queda más días', hecho: 'Se alargó el préstamo' },
  comprueba: { accion: 'Lo sigue teniendo', hecho: 'Comprobado que lo tiene' },
};

/** «2 pares · talla 42 · serie 123». */
export const detalle = (e: Pick<Entrega, 'cantidad' | 'unidad' | 'talla' | 'lote' | 'codigo'>): string =>
  [
    e.codigo,
    e.cantidad === 1 && e.unidad === 'ud' ? '' : `${numero(e.cantidad)} ${e.unidad}`,
    e.talla && `talla ${e.talla}`,
    e.lote,
  ]
    .filter(Boolean)
    .join(' · ');

export interface Chapa {
  texto: string;
  tono: 'bien' | 'aviso' | 'alerta' | '';
}

/** Lo que hay que saber de algo que tiene, lo más urgente primero. */
export function avisosDe(e: Entrega, hoy: string): Chapa[] {
  const xs: Chapa[] = [];
  if (e.quedan > 0) {
    if (e.vuelve !== null)
      xs.push(
        e.vuelve < hoy
          ? { texto: `Tenía que volver el ${fecha(e.vuelve)}`, tono: 'alerta' }
          : { texto: `Vuelve el ${fecha(e.vuelve)}`, tono: '' },
      );
    if (e.cambiar !== null)
      xs.push(
        e.cambiar < hoy
          ? { texto: `Hay que cambiarlo desde el ${fecha(e.cambiar)}`, tono: 'alerta' }
          : { texto: `Vale hasta el ${fecha(e.cambiar)}`, tono: '' },
      );
  }
  if (e.respuesta === 'no_conforme') xs.push({ texto: `No está bien: ${e.respuesta_nota}`, tono: 'alerta' });
  else if (e.respuesta === null) xs.push({ texto: 'Falta que diga que lo ha recibido', tono: 'aviso' });
  else xs.push({ texto: `Recibido el ${fecha(e.respondido)}`, tono: 'bien' });
  return xs;
}

/** Lo que hay pendiente con una persona, en pocas palabras. */
export function pendientesDe(p: Persona): Chapa[] {
  const n = (c: number, uno: string, varios: string, tono: Chapa['tono']): Chapa[] =>
    c ? [{ texto: `${c} ${c === 1 ? uno : varios}`, tono }] : [];
  return [
    ...(!p.sigue && p.tiene ? [{ texto: 'Ya no está: tiene que devolverlo', tono: 'alerta' as const }] : []),
    ...n(p.no_vueltas, 'préstamo que no ha vuelto', 'préstamos que no han vuelto', 'alerta'),
    ...n(p.por_cambiar, 'cosa que cambiar', 'cosas que cambiar', 'alerta'),
    ...n(p.no_conformes, 'cosa que no está bien', 'cosas que no están bien', 'alerta'),
    ...(p.faltan.length ? [{ texto: `Le falta: ${p.faltan.join(', ')}`, tono: 'aviso' as const }] : []),
    ...n(p.sin_responder, 'sin decir si lo ha recibido', 'sin decir si los ha recibido', 'aviso'),
    ...n(p.sin_comprobar, 'sin comprobar desde hace un año', 'sin comprobar desde hace un año', 'aviso'),
  ];
}

/** «Casco, talla M, serie 12». */
export const deQue = (l: { nombre: string; talla: string; lote: string | null }): string =>
  [l.nombre, l.talla && `talla ${l.talla}`, l.lote].filter(Boolean).join(', ');

/** Cómo va un recuento. */
export function vaRecuento(k: Pick<Respuesta<'/api/entregas/recuentos'>[number], 'cerrado' | 'resumen'>): Chapa {
  const r = k.resumen;
  if (k.cerrado) return { texto: 'Cerrado', tono: '' };
  if (r.no_cuadran) return { texto: `${r.no_cuadran} sin cuadrar`, tono: 'alerta' };
  if (r.faltan) return { texto: `Faltan ${r.faltan} de ${r.total}`, tono: 'aviso' };
  return { texto: 'Todo contado', tono: 'bien' };
}
