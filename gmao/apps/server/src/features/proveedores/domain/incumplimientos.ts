import { medidas, type Tiempos } from '../../servicios/domain/tiempos.ts';

/**
 * Lo que un proveedor no ha cumplido, sacado de lo que ya se apunta. Un plazo que no se cumple y un trabajo mal hecho son
 * cosas distintas: lo primero se reclama con el contrato y lo segundo hay que repetirlo. Sin base de datos.
 */
export interface Falta {
  clase: 'plazo' | 'defecto';
  que: string;
  /** Lo que se había acordado. */
  acordado: string;
  /** AAAA-MM-DD */
  fecha: string;
}

const horas = (n: number) => `${String(Math.round(n * 10) / 10).replace('.', ',')} h`;
const dia = (s: string) => s.slice(0, 10);
const esp = (s: string) => dia(s).split('-').reverse().join('/');

export function faltasDeTiempo(t: Tiempos, ahora: string): Falta[] {
  const m = medidas(t, ahora);
  const una = (x: (typeof m)['llegada'], hecho: string | null, si: string, no: string, acordado: string): Falta[] =>
    x.estado === 'tarde'
      ? [
          {
            clase: 'plazo',
            que: `${hecho ? si : no} ${horas(x.cuentan)}`,
            acordado: `${acordado} en ${horas(x.pactadas!)}`,
            fecha: dia(hecho ?? ahora),
          },
        ]
      : [];
  return [
    ...una(m.llegada, t.llega, 'Tardó en llegar', 'Todavía no ha llegado y han pasado', 'Llegar'),
    ...una(m.solucion, t.resuelve, 'Tardó en resolverlo', 'Sigue sin resolverlo y han pasado', 'Resolverlo'),
  ];
}

export interface Recibido {
  resultado: 'todo' | 'parte' | 'rechazado';
  falta: string;
  criterios: string;
  creado: string;
}
export const faltasDeRecepcion = (r: Recibido): Falta[] =>
  r.resultado === 'todo'
    ? []
    : [
        {
          clase: 'defecto',
          que: `${r.resultado === 'rechazado' ? 'Trabajo rechazado' : 'Trabajo aceptado en parte'}${r.falta ? `: ${r.falta}` : ''}`,
          acordado: r.criterios,
          fecha: dia(r.creado),
        },
      ];

export interface Pedido {
  fecha_pedido: string | null;
  fecha_prevista: string | null;
  fecha_recepcion: string | null;
  incidencia: string;
}
export function faltasDePedido(p: Pedido, hoy: string): Falta[] {
  const hecho = p.fecha_recepcion && dia(p.fecha_recepcion);
  const r: Falta[] = [];
  if (p.fecha_prevista && (hecho ?? hoy) > dia(p.fecha_prevista))
    r.push({
      clase: 'plazo',
      que: hecho ? `El material llegó el ${esp(hecho)}` : 'El material no ha llegado',
      acordado: `Entregarlo el ${esp(p.fecha_prevista)}`,
      fecha: hecho ?? hoy,
    });
  if (p.incidencia.trim())
    r.push({
      clase: 'defecto',
      que: `Problema con el material: ${p.incidencia.trim()}`,
      acordado: '',
      fecha: hecho ?? dia(p.fecha_pedido ?? hoy),
    });
  return r;
}
