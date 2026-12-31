import { fail } from '../../../shared/errors.ts';
import { type TipoCambio } from './version.ts';

/**
 * Actualizaciones anunciadas (ADR 0069): ventanas de cada organización dentro del límite de la central, y reglas para
 * anunciar. Sin base de datos. Las horas de las ventanas son las del reloj de la instalación; los momentos, en UTC.
 */
export interface Ventana {
  /** 1 lunes … 7 domingo. */
  dias: number[];
  desde: string;
  hasta: string;
}

const HORA = /^([01]\d|2[0-3]):(00|15|30|45)$/;
const SEMANA = 7 * 1440;
const minutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));

/** Comprueba y ordena una ventana: días del 1 al 7 sin repetir, horas en cuartos de hora y que no dure cero. */
export function ventana(dias: unknown, desde: unknown, hasta: unknown): Ventana {
  if (!Array.isArray(dias) || !dias.length || dias.some((d) => !Number.isInteger(d) || d < 1 || d > 7))
    fail(400, 'Elige los días de la semana (del 1, lunes, al 7, domingo)');
  if (typeof desde !== 'string' || typeof hasta !== 'string' || !HORA.test(desde) || !HORA.test(hasta))
    fail(400, 'Las horas van en cuartos de hora: 22:00, 22:15, 22:30…');
  if (desde === hasta) fail(400, 'La ventana no puede durar cero minutos');
  return { dias: [...new Set(dias as number[])].sort(), desde, hasta };
}

/** Los cuartos de hora de la semana (0 = lunes 00:00) que cubre una ventana. Pasada la medianoche, sigue el día siguiente. */
export function cuartos(v: Ventana): Set<number> {
  const ini = minutos(v.desde);
  const dura = (minutos(v.hasta) - ini + 1440) % 1440;
  const s = new Set<number>();
  for (const d of v.dias) for (let m = 0; m < dura; m += 15) s.add((((d - 1) * 1440 + ini + m) % SEMANA) / 15);
  return s;
}

/** ¿Cabe la ventana de una organización en el límite de la central? */
export const cabe = (v: Ventana, limite: Ventana | null): boolean =>
  !limite || [...cuartos(v)].every((q) => cuartos(limite).has(q));

/** Día de la semana (1 lunes … 7 domingo) y minuto del día de un momento UTC en la hora de una zona. */
export function relojDe(zona: string, utc: Date): { dia: number; minuto: number; texto: string } {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: zona,
      weekday: 'short',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(utc)
      .map((x) => [x.type, x.value]),
  );
  const dia = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday!) + 1;
  return {
    dia,
    minuto: Number(p.hour) * 60 + Number(p.minute),
    texto: `${p.day}/${p.month}/${p.year} a las ${p.hour}:${p.minute}`,
  };
}

/** ¿Cae un momento UTC dentro de la ventana? */
export function dentro(v: Ventana, zona: string, utc: Date): boolean {
  const r = relojDe(zona, utc);
  const q = Math.floor((((r.dia - 1) * 1440 + r.minuto) % SEMANA) / 15);
  return cuartos(v).has(q);
}

/**
 * Pasa una fecha y hora del reloj de la zona («2027-01-05 23:30») a UTC. Se corrige dos veces por si cae junto a un
 * cambio de hora.
 */
export function localAUtc(zona: string, local: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/.exec(local);
  if (!m) fail(400, 'La fecha va como AAAA-MM-DD HH:MM');
  const pared = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  if (Number.isNaN(pared) || new Date(pared).getUTCDate() !== Number(m[3])) fail(400, 'Esa fecha no existe');
  const desfase = (ms: number) => {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat('en-US', {
        timeZone: zona,
        hourCycle: 'h23',
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
      })
        .formatToParts(ms)
        .map((x) => [x.type, Number(x.value)]),
    );
    return Date.UTC(p.year!, p.month! - 1, p.day, p.hour, p.minute) - Math.floor(ms / 60_000) * 60_000;
  };
  return new Date(pared - desfase(pared - desfase(pared)));
}

/** Con cuánto tiempo, como poco, se anuncia una actualización que no es de emergencia. */
export const HORAS_DE_AVISO = 24;

/**
 * Reglas para anunciar. Una de emergencia (seguridad o urgente) va cuando haga falta, con su motivo; las demás, con
 * aviso, dentro del límite de la central y con lo que se ha comprobado antes.
 */
export function comprobarAnuncio(a: {
  tipo: TipoCambio;
  emergencia: boolean;
  motivo_emergencia: string;
  prevalidacion: string;
  previsto: Date;
  ahora: Date;
  limite: Ventana | null;
  zona: string;
}): void {
  if (a.emergencia) {
    if (a.tipo !== 'seguridad' && a.tipo !== 'emergencia')
      fail(400, 'Solo una corrección de seguridad o urgente se salta el procedimiento normal');
    if (!a.motivo_emergencia) fail(400, 'Una actualización de emergencia necesita su motivo');
    return;
  }
  if (!a.prevalidacion)
    fail(400, 'Di con qué se ha comprobado antes (el ensayo de las migraciones, la instalación de pruebas…)');
  if (a.previsto.getTime() - a.ahora.getTime() < HORAS_DE_AVISO * 3_600_000)
    fail(400, `Se anuncia con ${HORAS_DE_AVISO} horas de antelación como poco`);
  if (a.limite && !dentro(a.limite, a.zona, a.previsto))
    fail(400, 'Ese momento cae fuera de la ventana de actualización de la instalación');
}
